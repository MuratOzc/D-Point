import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const HOME = join(tmpdir(), 'dpoint-saved'), at = (home, name) => { if (!/^[\w-]+$/.test(name ?? '')) throw new Error('save|load <name>, letters and digits'); return join(HOME, home, `${name}.json`); };
/** A saved situation is the orders that made it: the same orders make the same battle, on the present code. */
export function keep(home, name, orders) {
  const file = at(home, name);
  if (name === 'last') throw new Error('last is the name of a scene that was lost: take another');
  if (!orders.length) throw new Error('nothing to save yet: map first');
  mkdirSync(join(HOME, home), { recursive: true });
  writeFileSync(file, JSON.stringify(orders));
}
export function kept(home, name) {
  const file = at(home, name);
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { throw new Error(`nothing is saved as ${name}; there is ${((() => { try { return readdirSync(join(HOME, home)).map((f) => f.slice(0, -5)).join(' '); } catch { return ''; } })()) || 'nothing yet'}`); }
}
