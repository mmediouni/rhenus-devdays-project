import { rmSync } from 'node:fs';
import path from 'node:path';
import { loadConfig } from '../src/config.js';

// npm run demo:reset: deletes the local data folder (database file and images).
const config = loadConfig();
const dir = path.resolve(config.dataDir);
if (path.basename(dir) !== 'data') {
  console.error(`Refusing to delete "${dir}": URD_DATA_DIR must end with a folder named "data".`);
  process.exit(1);
}
rmSync(dir, { recursive: true, force: true });
console.log(`Deleted ${dir}. The next "npm run demo" recreates the sample history.`);
