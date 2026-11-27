// FAIL if dist/ contains the App Check debug token from .env.local, any .env file, or a private folder.
// Prints only counts and PASS/FAIL. (Firebase web config values are public by design and may be in dist.)
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { readEnvLocal } from './env-local.mjs';

if (!existsSync('dist')) { console.log('dist/ not found (run npm run build). FAIL'); process.exit(1); }
const token = (readEnvLocal().VITE_APPCHECK_DEBUG_TOKEN ?? '').trim();
let files = 0, tokenHits = 0, envFiles = 0, privateDirs = 0;

(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (name.toLowerCase() === 'private') privateDirs++; walk(p); continue; }
    files++;
    if (/^\.env/i.test(name)) envFiles++;
    if (token.length >= 8 && readFileSync(p).toString('latin1').includes(token)) tokenHits++;
  }
})('dist');

console.log(`files scanned: ${files}`);
console.log(`debug token checked: ${token.length >= 8 ? 'yes' : 'no (none set)'}; files containing it: ${tokenHits}`);
console.log(`.env files: ${envFiles}; private folders: ${privateDirs}`);
const pass = tokenHits === 0 && envFiles === 0 && privateDirs === 0;
console.log(pass ? 'PASS' : 'FAIL');
process.exit(pass ? 0 : 1);
