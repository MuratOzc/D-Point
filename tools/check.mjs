/** Type check of the whole project with the native TypeScript 7: the findings of `npx tsc --noEmit` in seconds. With paths only findings there count: npm run check -- src/world tests/world/map.test.ts */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), only = process.argv.slice(2).map((p) => p.replaceAll('\\', '/').replace(/^\.\//, ''));
const { stdout, status, error } = spawnSync(`${root}node_modules/@typescript/typescript-${process.platform}-${process.arch}/lib/tsc${process.platform === 'win32' ? '.exe' : ''}`, ['--noEmit', '--pretty', 'false', '-p', root], { cwd: root, encoding: 'utf8', maxBuffer: 1e9, stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
if (error) throw error;
const all = stdout.split(/\r?\n(?=\S)/).map((x) => x.trimEnd()).filter(Boolean),
  mine = only.length ? all.filter((x) => !/^\S.*\(\d+,\d+\): /.test(x) || only.some((p) => x.startsWith(p))) : all;
if (status && !all.length) throw new Error(`tsc ended with ${status}`);
for (const x of mine) console.log(x);
console.log(`${mine.length} errors${only.length ? `, ${all.length - mine.length} more in other files` : ''}`);
process.exitCode = mine.length ? 1 : 0;
