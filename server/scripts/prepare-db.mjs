/**
 * Runs before the server starts (npm start → prestart), so an update needs no extra steps:
 *  1. applies any new database changes from the update (prisma migrate deploy), and
 *  2. rebuilds the database client when the data model changed (prisma generate).
 * Both are safe to run every time: they do nothing when nothing is new, and no data is removed.
 * If a step fails, the reason is printed and the server still starts, so the app can show it.
 */
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const run = (cmd) => execSync(cmd, { cwd: root, stdio: 'inherit', shell: true, env: process.env });

try {
  run('npx --no-install prisma migrate deploy');
} catch {
  console.error('\n  The database update could not be applied. Check that PostgreSQL / Docker Desktop is running,');
  console.error('  then run "npm --prefix server run db:deploy" in the project folder.\n');
}

const schema = path.join(root, 'prisma', 'schema.prisma');
const generated = path.join(root, 'node_modules', '.prisma', 'client', 'schema.prisma');
const strip = (s) => s.replace(/\r\n/g, '\n').trim();
let stale = true;
try {
  stale = !existsSync(generated) || strip(readFileSync(generated, 'utf8')) !== strip(readFileSync(schema, 'utf8'));
} catch {
  stale = true;
}
if (stale) {
  console.log('  The data model changed in this update: rebuilding the database client…');
  // On Windows the engine file can be locked for a moment by a server that is just closing
  // (EPERM), so try a few times before giving up.
  let ok = false;
  for (let i = 0; i < 3 && !ok; i++) {
    try {
      if (i > 0) execSync(process.platform === 'win32' ? 'ping -n 4 127.0.0.1 >NUL' : 'sleep 3', { shell: true });
      run('npx --no-install prisma generate');
      ok = true;
    } catch {
      /* try again */
    }
  }
  if (!ok) {
    console.error('\n  Could not rebuild the database client: another copy of the server is still running.');
    console.error('  Close the app and any terminal running it (or restart the computer), then run');
    console.error('  "npm --prefix server run db:generate" in the project folder.\n');
  }
}
