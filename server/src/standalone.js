import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { loadConfig } from './config.js';
import { createDb, createStorage } from './adapters/index.js';
import { createApp } from './core/app.js';
import { hashKey } from './core/auth.js';
import { seedDemo } from './seed.js';

// Local / internal server. Also serves the web dashboard (./public) and the demo page.
const config = loadConfig();
const db = createDb(config);
const storage = createStorage(config);
const app = createApp({ db, storage, config });

const DEMO = process.env.URD_DEMO === '1';
const DEMO_KEY = 'urd_demo_key';

// Demo mode (npm run demo): fixed key and sample history, only when the database is empty.
// URD_DEV_KEY does the same key creation without sample data.
const bootKey = process.env.URD_DEV_KEY || (DEMO ? DEMO_KEY : '');
if (bootKey) {
  const project = await db.createProject(DEMO ? 'demo' : 'dev');
  await db.createKey({ projectId: project.id, name: DEMO ? 'demo-key' : 'dev-key', hash: hashKey(bootKey), scopes: ['read', 'write'] });
  if (DEMO && (await db.listPages(project.id)).length === 0) {
    console.log('Creating demo history...');
    const r = await seedDemo({ handle: app.handle, key: bootKey, log: (l) => console.log(l) });
    console.log(`  ${r.snapshots} snapshots created.`);
  }
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(HERE, '../public');
const DEMO_DIR = path.resolve(HERE, '../../demo');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

async function serveStatic(urlPath, res) {
  let dir = PUBLIC_DIR;
  let rel = urlPath === '/' ? '/index.html' : urlPath;
  // /demo/sample-app.html: the demo page is served over http, so the extension can
  // capture it without "Allow access to file URLs".
  if (rel.startsWith('/demo/')) {
    dir = DEMO_DIR;
    rel = rel.slice('/demo'.length);
  }
  let full;
  try {
    full = path.resolve(dir, '.' + decodeURIComponent(rel));
  } catch {
    return false;
  }
  if (!full.startsWith(dir + path.sep)) return false;
  try {
    const data = await readFile(full);
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(full)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache'
    });
    res.end(data);
    return true;
  } catch {
    return false;
  }
}

function toRequest(req) {
  const proto = req.headers['x-forwarded-proto'] || 'http';
  const url = `${proto}://${req.headers.host || 'localhost'}${req.url}`;
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  return new Request(url, {
    method: req.method,
    headers: req.headers,
    body: hasBody ? Readable.toWeb(req) : undefined,
    duplex: 'half'
  });
}

const server = createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && !pathname.startsWith('/v1/') && (await serveStatic(pathname, res))) return;

    const response = await app.handle(toRequest(req));
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (e) {
    console.error('[hub] server error:', e);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Internal error' }));
  }
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`Port ${config.port} is already in use. Stop the other hub, or set PORT=<other port>.`);
  } else {
    console.error('[hub] cannot start:', e.message);
  }
  process.exit(1);
});

server.listen(config.port, () => {
  const base = `http://localhost:${config.port}`;
  console.log(`\nUI Regression Hub: ${base}`);
  console.log(`  database: ${db.kind}${db.file ? ` (${db.file})` : ''}   storage: ${storage.kind}`);
  if (bootKey) {
    console.log(`  API key: ${bootKey}`);
    console.log(`  demo page: ${base}/demo/sample-app.html`);
  }
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => {
    server.close();
    await db.close();
    process.exit(0);
  });
}
