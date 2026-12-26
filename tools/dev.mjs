import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { BUILT, madeMaps } from './made-maps.ts';
import { madeVehicles } from './made-vehicles.ts';

const cwd = fileURLToPath(new URL('..', import.meta.url)), win = process.platform === 'win32';
const run = (args) => spawn(process.execPath, args, { cwd, stdio: 'inherit', env: { ...process.env, PORT: process.env.PORT ?? '8788', MAPS_FOLDER: BUILT } });
madeMaps();
if (process.argv[2] !== 'server') madeVehicles();
const server = run(['--watch', '--watch-preserve-output', 'server/index.ts']), kids = process.argv[2] === 'server' ? [server] : [server, run(['node_modules/vite/bin/vite.js', ...process.argv.slice(2)])];

let stopping = false;
const stop = (code = 0) => {
  if (stopping) return;
  stopping = true;
  for (const k of kids) {
    if (k.exitCode !== null || !k.pid) continue;
    if (win) spawnSync('taskkill', ['/pid', String(k.pid), '/t', '/f'], { stdio: 'ignore' });
    else k.kill('SIGTERM');
  }
  process.exit(code);
};
for (const k of kids) k.on('exit', (code) => stop(code ?? 0));
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.on(s, () => stop());
process.on('exit', () => stop());
