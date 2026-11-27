// npm run deploy      -> typecheck, tests, build, check:dist, then Firebase Hosting deploy
// npm run deploy:dry  -> everything except the deploy command
import { spawnSync } from 'node:child_process';
import { readEnvLocal } from './env-local.mjs';

const dry = process.argv.includes('--dry');
const id = readEnvLocal().VITE_FIREBASE_PROJECT_ID;
if (!id) { console.log('VITE_FIREBASE_PROJECT_ID is missing in .env.local. FAIL'); process.exit(1); }

function run(cmd, args) {
  console.log(`\n> ${cmd} ${args.join(' ')}`);
  const r = spawnSync(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) { console.log(`FAIL: ${cmd} ${args.join(' ')}`); process.exit(1); }
}

run('npm', ['run', 'typecheck']);
run('npm', ['test']);
run('npm', ['run', 'build']);
run('npm', ['run', 'check:dist']);

if (dry) {
  console.log('\nDry run: typecheck, tests, build and check:dist passed. Skipped: firebase deploy. PASS');
  process.exit(0);
}
run('npx', ['firebase-tools', 'deploy', '--only', 'hosting', '--project', id]);
console.log(`\nLive at https://${id}.web.app`);
