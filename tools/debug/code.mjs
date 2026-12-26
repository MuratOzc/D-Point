import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
export const slash = (p) => p.replaceAll('\\', '/');
const files = (dir) => { try { return readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name)); } catch { return []; } };
export const git = (...a) => spawnSync('git', ['-C', root, ...a], { encoding: 'utf8', windowsHide: true, maxBuffer: 1e9 }).stdout.trim();

/** What the game is made of, by time and size of every file. */
export function snapshot(base = root) {
  const out = new Map();
  for (const f of [...files(join(base, 'src')), ...files(join(base, 'public')), join(base, 'index.html'), join(base, 'vite.config.ts'), join(base, 'package-lock.json')]) try { const s = statSync(f); out.set(slash(f), `${s.mtimeMs} ${s.size}`); } catch { }
  return out;
}
export const changed = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter((f) => a.get(f) !== b.get(f));

const sums = new Map();
export function sumOf(seen, base = root) {
  const all = createHash('sha1');
  for (const [f, at] of [...seen].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const name = f.slice(slash(base).length + 1);
    if (name.startsWith('public/')) { all.update(`${name} ${at}\n`); continue; }
    let s = sums.get(f);
    if (s?.at !== at) try { sums.set(f, (s = { at, sum: createHash('sha1').update(readFileSync(f)).digest('hex') })); } catch { continue; }
    all.update(`${name} ${s.sum}\n`);
  }
  return all.digest('hex').slice(0, 7);
}
export const short = (list, n = 3) => { const l = list.map((f) => slash(f).replace(`${slash(root)}/`, '')); return `${l.slice(0, n).join(' ')}${l.length > n ? ` and ${l.length - n} more` : ''}`; };
export function versionOf(sum) {
  const own = git('status', '--porcelain', '--', 'src', 'public', 'index.html').split('\n').filter(Boolean).map((l) => l.trim().replace(/^\S+\s+/, ''));
  return `${sum} = commit ${git('rev-parse', '--short', 'HEAD')}${own.length ? ` with ${own.length} changed: ${short(own)}` : ''}`;
}
