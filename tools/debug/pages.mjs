import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, utimesSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as plain } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { put } from '../made.ts';
import { listening, pipe } from '../pipes.mjs';
import { folder } from '../slots.mjs';

export const HOME = join(tmpdir(), 'dpoint-pages');
const FIRST = 45000, BLOCKS = 400, OLD_MS = 2 * 3600_000, UNUSED_MS = 48 * 3600_000, DOOR = 7;
export const keyOf = (root, name = '') => createHash('sha1').update(`${root.toLowerCase()}\0${name}`).digest('hex').slice(0, 12);
export const labelOf = (root, name) => `${name ?? 'the caller without a name'} in ${folder(root)}`;
export const doorOf = (key) => pipe('page', key);

const shut = (s) => new Promise((r) => { s.close(r); });
const open = async (port) => { const s = plain(); if (!(await listening(s, port, 'localhost'))) return false; await shut(s); return true; };
/** Seven ports nobody else has, held by a listener on the eighth for as long as this process lives. */
export async function claimPorts(key, who, given) {
  const hold = async (port) => { const s = createServer((q, r) => { r.end(JSON.stringify({ root: who, who })); }); return (await listening(s, port + DOOR, '127.0.0.1')) ? s.unref() : null; };
  if (given) {
    if (await hold(given)) return given;
    const other = await fetch(`http://127.0.0.1:${given + DOOR}`).then((r) => r.json(), () => null);
    throw new Error(`port ${given + DOOR}, which --port ${given} needs, belongs to ${other?.who ?? 'another program'}: take another --port or none`);
  }
  for (let i = 0; i < BLOCKS; i++) {
    const port = FIRST + ((parseInt(key.slice(0, 6), 16) + i) % BLOCKS) * 10, s = await hold(port);
    if (!s) continue;
    let ok = true;
    for (let k = 0; ok && k < DOOR; k++) ok = await open(port + k);
    if (ok) return port;
    await shut(s);
  }
  throw new Error('no free ports for the page');
}

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const each = (dir, f) => { let all = []; try { all = readdirSync(dir); } catch { } for (const x of all) try { f(join(dir, x), x); } catch { } };
const gone = (path) => rmSync(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
/** A folder for all that ends with this page; what dead pages and long unused names left is removed. */
export function homeOf(key, root) {
  const now = Date.now();
  each(HOME, (path, f) => { const pid = /^\w+-(\d+)$/.exec(f)?.[1]; if (pid ? !alive(Number(pid)) : now - statSync(path).mtimeMs > OLD_MS) gone(path); });
  for (const dir of [join(root, 'node_modules', '.vite-debug'), join(root, 'built', 'old')]) each(dir, (path, f) => { if (f === key) utimesSync(path, new Date(), new Date()); else if (now - statSync(path).mtimeMs > UNUSED_MS) gone(path); });
  const home = join(HOME, `${key}-${process.pid}`);
  gone(home);
  mkdirSync(home, { recursive: true });
  return home;
}

/** What a caller had in its page, kept beyond the page, so that a new one can say what is gone. */
export class Memory {
  constructor(key, home = HOME) { this.home = home; this.file = join(home, `${key}.json`); }
  read(now = Date.now()) { try { const m = JSON.parse(readFileSync(this.file, 'utf8')); return now - m.at < OLD_MS ? m : null; } catch { return null; } }
  write(m) { mkdirSync(this.home, { recursive: true }); put(this.file, JSON.stringify({ ...m, at: Date.now() })); }
  forget() { rmSync(this.file, { force: true }); }
}
