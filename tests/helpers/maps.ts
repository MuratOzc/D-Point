import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, fstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, renameSync, rmSync, statSync, utimesSync, writeFileSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as nap } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import type { MapId } from '../../src/core/types/ids.ts';
import { createMap as build } from '../../src/world/make.ts';
import type { GameMap } from '../../src/world/map.ts';
import { shelve, type Numbers } from '../../src/dev/mapStore.ts';
import { BUILT, madeMaps } from '../../tools/made-maps.ts';
import { mapFiles } from '../../tools/map-files.ts';

export type { GameMap };

export const createMap = (id: MapId, onProgress?: (label: string, f: number) => void): Promise<GameMap> => on.run(true, () => build(id, onProgress));
export const storeEverywhere = (): void => { everywhere = true; finished(); };
export const printOf = (id: MapId): string => /-(\w+)\.bin$/.exec(madeMaps()[id])![1];
export const finished = (): void => { madeMaps(); process.env.MAPS_FOLDER = BUILT; };

interface Entry { fd: number; path: string; index: Record<string, [at: number, bytes: number]>; writing: boolean; at: number; id: MapId; key: string; }

const DIR = join(tmpdir(), 'dpoint-maps'), CAP_BYTES = 3e9, WAIT_MS = 120_000;
const on = new AsyncLocalStorage<boolean>();
let everywhere = false;
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; } };

const known = new Map<MapId, { files: string[]; key: string }>();
function keyOf(id: MapId) {
  let k = known.get(id);
  if (!k) {
    const files = [fileURLToPath(import.meta.url), ...mapFiles(id)], h = createHash('sha256').update(process.version);
    for (const f of files) h.update(`\0${f}\0`).update(readFileSync(f));
    known.set(id, (k = { files, key: h.digest('hex').slice(0, 20) }));
  }
  return k.files.every((f) => { const s = statSync(f); return Math.max(s.mtimeMs, s.ctimeMs) < performance.timeOrigin; }) ? k.key : null;
}

function read(path: string, id: MapId, key: string): Entry | null {
  let fd: number;
  try { fd = openSync(path, 'r'); } catch { return null; }
  const size = fstatSync(fd).size, tail = Buffer.alloc(4);
  readSync(fd, tail, 0, 4, size - 4);
  const text = Buffer.alloc(tail.readUInt32LE());
  readSync(fd, text, 0, text.length, size - 4 - text.length);
  try { utimesSync(path, new Date(), new Date()); } catch { }
  return { fd, path, index: JSON.parse(text.toString('utf8')) as Entry['index'], writing: false, at: 0, id, key };
}
async function open(id: MapId): Promise<Entry | null> {
  const key = keyOf(id);
  if (!key) return null;
  const path = join(DIR, `${id}-${key}.bin`), lock = `${path}.lock`;
  mkdirSync(DIR, { recursive: true });
  for (const end = Date.now() + WAIT_MS; Date.now() < end; await nap(60)) {
    const old = read(path, id, key);
    if (old) return old;
    try { writeFileSync(lock, String(process.pid), { flag: 'wx' }); } catch {
      let pid = NaN;
      try { pid = Number(readFileSync(lock, 'utf8')); } catch { continue; }
      if (pid && !alive(pid)) rmSync(lock, { force: true });
      continue;
    }
    if (existsSync(path)) { rmSync(lock, { force: true }); continue; }
    return { fd: openSync(`${path}.${process.pid}`, 'w'), path, index: {}, writing: true, at: 0, id, key };
  }
  return null;
}
function close(e: Entry) {
  closeSync(e.fd);
  if (!e.writing) return;
  const own = `${e.path}.${process.pid}`;
  if (keyOf(e.id) === e.key) renameSync(own, e.path); else rmSync(own, { force: true });
  rmSync(`${e.path}.lock`, { force: true });
  const files = readdirSync(DIR);
  for (const f of files) try { const pid = Number(f.endsWith('.lock') ? readFileSync(join(DIR, f), 'utf8') : /\.bin\.(\d+)$/.exec(f)?.[1] ?? 0); if (pid && !alive(pid)) rmSync(join(DIR, f), { force: true }); } catch { }
  const all = files.filter((f) => f.endsWith('.bin')).flatMap((f) => { try { const s = statSync(join(DIR, f)); return [{ f, at: s.mtimeMs, bytes: s.size }]; } catch { return []; } }).sort((a, b) => b.at - a.at);
  let sum = 0;
  for (const x of all) if ((sum += x.bytes) > CAP_BYTES) try { rmSync(join(DIR, x.f), { force: true }); } catch { }
}
const bytes = (a: Numbers) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
function save(e: Entry, name: string, list: readonly Numbers[]) {
  list.forEach((a, i) => { const b = bytes(a); let done = 0; while (done < b.length) done += writeSync(e.fd, b, done, b.length - done, e.at + done); e.index[`${name}${i}`] = [e.at, b.length]; e.at += b.length; });
}
function load(e: Entry, name: string, list: readonly Numbers[]) {
  list.forEach((a, i) => { const b = bytes(a), [at, size] = e.index[`${name}${i}`]; assert.equal(size, b.length, `${e.path}: ${name}${i}`); let done = 0; while (done < b.length) done += readSync(e.fd, b, done, b.length - done, at + done); });
}
function finish(e: Entry) {
  if (e.writing) { const text = Buffer.from(JSON.stringify(e.index)), size = Buffer.alloc(4); size.writeUInt32LE(text.length); writeSync(e.fd, Buffer.concat([text, size]), 0, text.length + 4, e.at); }
  close(e);
}

await shelve(async (id) => {
  const e = everywhere || on.getStore() ? await open(id) : null;
  return e && { writing: e.writing, save: (name, list) => save(e, name, list), load: (name, list) => load(e, name, list), finish: () => finish(e) };
});
