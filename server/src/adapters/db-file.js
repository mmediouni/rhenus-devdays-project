import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createMemoryDb } from './db-memory.js';

/**
 * File-backed database: a single JSON file (default ./data/db.json), written
 * atomically after every change. No server needed: ideal for a laptop, a demo
 * or a small internal setup. For several users or large volumes use PostgreSQL.
 */
export function createFileDb(config) {
  const file = path.resolve(config.dataDir, 'db.json');
  mkdirSync(path.dirname(file), { recursive: true });

  let initial;
  if (existsSync(file)) {
    try {
      initial = JSON.parse(readFileSync(file, 'utf8'));
    } catch (e) {
      throw new Error(`Cannot read ${file} (${e.message}). Fix or delete the file.`);
    }
  }

  // Coalesce bursts of writes: the state is small, but a seed can write hundreds of times.
  let timer = null;
  let pending = null;
  const flush = () => {
    if (!pending) return;
    const tmp = file + '.tmp';
    writeFileSync(tmp, JSON.stringify(pending));
    renameSync(tmp, file);
    pending = null;
  };

  const db = createMemoryDb({
    initial,
    persist(state) {
      pending = state;
      if (!timer) {
        timer = setTimeout(() => {
          timer = null;
          flush();
        }, 50);
      }
    }
  });

  return {
    ...db,
    kind: 'file',
    file,
    async close() {
      if (timer) clearTimeout(timer);
      timer = null;
      flush();
    }
  };
}
