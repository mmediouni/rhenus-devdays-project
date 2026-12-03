import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PNG } from 'pngjs';
import { loadConfig } from '../src/config.js';
import { createFileDb } from '../src/adapters/db-file.js';
import { createMemoryDb } from '../src/adapters/db-memory.js';
import { createMemoryStorage } from '../src/adapters/storage-local.js';
import { createApp } from '../src/core/app.js';
import { generateKey, hashKey } from '../src/core/auth.js';
import { seedDemo } from '../src/seed.js';

test('file database survives a restart', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'urd-'));
  try {
    const config = { dataDir: dir };
    const db1 = createFileDb(config);
    const project = await db1.createProject('p');
    const { hash } = generateKey();
    await db1.createKey({ projectId: project.id, name: 'k', hash, scopes: ['read'] });
    const snap = await db1.insertSnapshot({ projectId: project.id, pageKey: '/a', label: 'x', verdict: 'NEW' });
    await db1.setBaseline({ projectId: project.id, pageKey: '/a', label: 'x', snapshotId: snap.id });
    await db1.close();

    const db2 = createFileDb(config);
    const key = await db2.findKeyByHash(hash);
    assert.equal(key.projectId, project.id);
    assert.equal((await db2.timeline(project.id, '/a', 'x')).length, 1);
    assert.equal((await db2.getBaseline(project.id, '/a', 'x')).snapshotId, snap.id);
    await db2.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('file database refuses a corrupt file with a clear message', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'urd-'));
  try {
    await createFileDb({ dataDir: dir }).close();
    writeFileSync(path.join(dir, 'db.json'), '{ not json');
    assert.throws(() => createFileDb({ dataDir: dir }), /Cannot read/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

function makeApp() {
  const config = loadConfig({});
  const db = createMemoryDb();
  const storage = createMemoryStorage();
  return { app: createApp({ db, storage, config }), db };
}

test('capturedAt sets the snapshot time; invalid or future values are ignored', async () => {
  const { app, db } = makeApp();
  const project = await db.createProject('p');
  const key = 'urd_test_captured';
  await db.createKey({ projectId: project.id, name: 'k', hash: hashKey(key), scopes: ['read', 'write'] });
  const png = new PNG({ width: 4, height: 4 });
  const image = PNG.sync.write(png).toString('base64');
  const post = async (capturedAt) =>
    (await app.handle(new Request('http://x/v1/snapshots', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ step: 's', image, capturedAt })
    }))).json();

  const past = new Date(Date.now() - 3 * 86_400_000).toISOString();
  assert.equal((await post(past)).createdAt, past);
  const future = new Date(Date.now() + 5 * 86_400_000).toISOString();
  assert.notEqual((await post(future)).createdAt, future);
  const junk = await post('not a date');
  assert.ok(!Number.isNaN(Date.parse(junk.createdAt)));
});

test('demo seed produces the expected story of verdicts', async () => {
  const { app, db } = makeApp();
  const project = await db.createProject('demo');
  const key = 'urd_test_seed';
  await db.createKey({ projectId: project.id, name: 'k', hash: hashKey(key), scopes: ['read', 'write'] });

  const result = await seedDemo({ handle: app.handle, key });
  assert.equal(result.snapshots, 12); // 5 + 2 + 3 + 2

  const verdicts = async (pageKey, label) =>
    (await db.timeline(project.id, pageKey, label, 50)).reverse().map((s) => s.verdict);

  assert.deepEqual(await verdicts('/checkout', 'staging'), ['NEW', 'PASS', 'MINOR_DIFF', 'REGRESSION', 'PASS']);
  assert.deepEqual(await verdicts('/checkout', 'qa'), ['NEW', 'REGRESSION']);
  assert.deepEqual(await verdicts('/login', 'staging'), ['NEW', 'PASS', 'PASS']);
  assert.deepEqual(await verdicts('/dashboard', 'staging'), ['NEW', 'REGRESSION']);

  const pages = await db.listPages(project.id);
  assert.equal(pages.length, 4);

  // history is spread over several days, oldest first
  const tl = (await db.timeline(project.id, '/checkout', 'staging', 50)).reverse();
  assert.ok(Date.parse(tl[4].createdAt) > Date.parse(tl[0].createdAt));
  assert.ok(Date.now() - Date.parse(tl[0].createdAt) > 5 * 86_400_000);
});
