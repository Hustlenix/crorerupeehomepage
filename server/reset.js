import { rmSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Only wipe when run directly — never when imported (e.g. by the test runner).
const isMain = !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (!isMain) process.exit(0);

const __dirname = dirname(fileURLToPath(import.meta.url));
const dbPath = join(__dirname, '..', 'data', 'crorerupee.db');
const uploadsDir = join(__dirname, 'uploads');

for (const suffix of ['', '-wal', '-shm']) {
  const p = dbPath + suffix;
  if (existsSync(p)) rmSync(p);
}
if (existsSync(uploadsDir)) rmSync(uploadsDir, { recursive: true, force: true });
mkdirSync(uploadsDir, { recursive: true });
console.log('Database + uploads wiped. Run `npm run seed` to create the genesis block and landmarks.');