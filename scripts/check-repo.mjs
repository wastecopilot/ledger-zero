// Repository hygiene check. Prints only counts, file names (for e) and PASS/FAIL. Never prints values.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { readEnvLocal } from './env-local.mjs';

const git = (...args) => {
  const r = spawnSync('git', args, { encoding: 'utf-8', maxBuffer: 256 * 1024 * 1024 });
  return r.stdout ?? '';
};
const lines = (s) => s.split(/\r?\n/).filter(Boolean);
const everPaths = [...new Set(lines(git('log', '--all', '--name-only', '--pretty=format:')))];
const tracked = lines(git('ls-files'));
let fail = false;
const report = (label, n, ok) => { console.log(`${label}: ${n} -> ${ok ? 'PASS' : 'FAIL'}`); if (!ok) fail = true; };

// (a) nothing under private/ in any commit on any branch
const a = everPaths.filter((p) => /^private\//i.test(p)).length;
report('(a) paths under private/ in history', a, a === 0);

// (b) no .env* except .env.example ever committed
const b = everPaths.filter((p) => /(^|\/)\.env/i.test(p) && !/(^|\/)\.env\.example$/i.test(p)).length;
report('(b) committed .env files (other than .env.example)', b, b === 0);

// (c) secret values from .env.local are not in tracked files or history.
// Project-id-derived values (project id, auth domain, storage bucket) are public identifiers used in the live URL.
const env = readEnvLocal();
const PUBLIC = new Set(['VITE_FIREBASE_PROJECT_ID', 'VITE_FIREBASE_AUTH_DOMAIN', 'VITE_FIREBASE_STORAGE_BUCKET', 'VITE_REPO_URL', 'VITE_RECAPTCHA_PROVIDER']);
const secrets = Object.entries(env).filter(([k, v]) => !PUBLIC.has(k) && v && v.length >= 6).map(([, v]) => v);
let inTracked = 0, inHistory = 0;
for (const v of secrets) {
  inTracked += lines(git('grep', '-F', '-l', '-e', v)).length;
  inHistory += lines(git('log', '--all', '--format=%H', '-S', v)).length;
}
report(`(c) .env.local values checked: ${secrets.length}; tracked files containing one`, inTracked, inTracked === 0);
report('(c) commits containing one', inHistory, inHistory === 0);

// (d) no statements, spreadsheets or images outside fixtures/public/assets/docs
const d = tracked.filter((p) => /\.(pdf|csv|xlsx?|png|jpe?g|gif|webp|svg|ico|bmp)$/i.test(p) && !/^(test-fixtures|public|src\/assets|docs)\//.test(p)).length;
report('(d) data/image files outside allowed folders', d, d === 0);

// (e) informational: files whose text mentions a real bank or another company's finance product
const BRANDS = /\b(SBI|State Bank|HDFC|ICICI|Axis Bank|Kotak|Chase|Bank of America|BofA|Capital One|Wells Fargo|Citibank|Barclays|HSBC|Yes Bank|Canara|Bank of Baroda|PhonePe|Paytm|Google Pay|GPay|BHIM|Amazon Pay|YNAB|Rocket Money|Monarch Money|Copilot Money|Quicken|Mint app)\b/;
const e = tracked.filter((p) => !/\.(pdf|xlsx|png|jpe?g|gif|webp|ico)$/i.test(p) && p !== 'package-lock.json' && (() => { try { return BRANDS.test(readFileSync(p, 'utf-8')); } catch { return false; } })());
console.log(`(e) files mentioning a real bank or finance product (names only, informational): ${e.length}`);
for (const p of e) console.log(`    ${p}`);

console.log(fail ? 'FAIL' : 'PASS');
process.exit(fail ? 1 : 0);
