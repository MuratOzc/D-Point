import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, fstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, renameSync, rmSync, statSync, utimesSync, writeFileSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as nap } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import type { MapId } from '../../src/core/types/ids.ts';
import { MAPS } from '../../src/world/maps/list.ts';
import { Ground } from '../../src/world/terrain/ground.ts';
import { createMap as build, type GameMap } from '../../src/world/map.ts';
import { loadRecipe } from '../../src/world/maps/index.ts';
import { Nav } from '../../src/world/nav.ts';
import type { MapDesign } from '../../src/world/design/recipe.ts';
import { Terrain } from '../../src/world/terrain/relief.ts';

export type { GameMap };

export const createMap = (id: MapId, seed: number, onProgress?: (label: string, f: number) => void): Promise<GameMap> => on.run(true, () => build(id, seed, onProgress));
export const storeEverywhere = (): void => { everywhere = true; };

type Numbers = Float32Array | Uint8Array | Uint32Array;
interface Entry { fd: number; path: string; index: Record<string, [at: number, bytes: number]>; writing: boolean; at: number; id: MapId; key: string; }

const DIR = join(tmpdir(), 'dpoint-maps'), CAP_BYTES = 3e9, WAIT_MS = 120_000, SRC = fileURLToPath(new URL('../../src/', import.meta.url));
const on = new AsyncLocalStorage<boolean>();
let everywhere = false;
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; } };

function filesOf(id: MapId) {
  const seen = new Set<string>([fileURLToPath(import.meta.url)]), index = join(SRC, 'world', 'maps', 'index.ts');
  const walk = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const m of readFileSync(file, 'utf8').matchAll(/(?:^|[;\n])\s*(?:import|export)\s+(type\s)?[^;'"]*?from\s*'([^']+)'|import\s*'([^']+)'|import\(\s*'([^']+)'\s*\)/g)) {
      const to = m[2] ?? m[3] ?? m[4];
      if (m[1] || (file === index && m[4] && !to.endsWith(`/${id}.ts`))) continue;
      if (to.startsWith('.')) walk(join(dirname(file), to)); else seen.add(join(SRC, '..', 'node_modules', to, 'package.json'));
    }
  };
  walk(join(SRC, 'world', 'map.ts'));
  return [...seen].sort();
}
const known = new Map<MapId, { files: string[]; key: string }>();
function keyOf(id: MapId) {
  let k = known.get(id);
  if (!k) {
    const files = filesOf(id), h = createHash('sha256').update(process.version);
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
async function open(id: MapId, seed: number): Promise<Entry | null> {
  const key = keyOf(id);
  if (!key) return null;
  const path = join(DIR, `${id}-${seed}-${key}.bin`), lock = `${path}.lock`;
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

const ids = new WeakMap<MapDesign, MapId>(), entries = new WeakMap<Float32Array, Entry>();
for (const { id } of MAPS) {
  const recipe = await loadRecipe(id), { design } = recipe;
  recipe.design = (plan) => { const D = design(plan); ids.set(D, id); return D; };
}
const T = Terrain.prototype, G = Ground.prototype, N = Nav.prototype;
const far = T['buildCoarse'], mid = T['buildMid'], core = T['buildCore'], carve = T['carve'], stamp = T['stampRoads'], cover = G.build, paint = N['paint'], link = N['link'];
const state = (t: Terrain): Uint32Array => new Uint32Array([t['rng']['s']]);
const resume = (t: Terrain, e: Entry, name: string) => { const s = new Uint32Array(1); load(e, `${name}-rng`, [s]); t['rng']['s'] = s[0]; };

T['buildCoarse'] = async function (this: Terrain, ...a) {
  const id = ids.get(this['D']), e = id && (everywhere || on.getStore()) ? await open(id, this.plan.seed) : null;
  if (!e) return far.apply(this, a);
  entries.set(this.core, e);
  if (e.writing) { await far.apply(this, a); save(e, 'far', [this.coarse]); save(e, 'far-rng', [state(this)]); } else { load(e, 'far', [this.coarse]); resume(this, e, 'far'); }
};
const stored = (at: Float32Array): Entry | null => { const e = entries.get(at); return e && !e.writing ? e : null; };
T['buildMid'] = function (this: Terrain, ...a) { return stored(this.core) ? { h: this.core, g: this.g } : mid.apply(this, a); };
T['buildCore'] = function (this: Terrain, ...a) {
  const e = entries.get(this.core);
  if (e && !e.writing) { load(e, 'core', [this.core]); resume(this, e, 'core'); return; }
  core.apply(this, a);
  if (e) { save(e, 'core', [this.core]); save(e, 'core-rng', [state(this)]); }
};
T['carve'] = function (this: Terrain, ...a) { if (!stored(this.core)) carve.apply(this, a); };
T['stampRoads'] = function (this: Terrain, ...a) {
  const e = entries.get(this.core);
  if (e && !e.writing) { load(e, 'roads', [this.core, this.roadMap]); return; }
  stamp.apply(this, a);
  if (e) save(e, 'roads', [this.core, this.roadMap]);
};
G.build = function (this: Ground, ...a) {
  const e = entries.get(this['T'].core);
  if (e && !e.writing) { load(e, 'cover', [this.splat.data]); return; }
  cover.apply(this, a);
  if (e) save(e, 'cover', [this.splat.data]);
};
N['paint'] = function (this: Nav, ...a) {
  const e = entries.get(this['q'].core);
  if (e && !e.writing) { load(e, 'cost', [this.cost]); return; }
  paint.apply(this, a);
  if (e) save(e, 'cost', [this.cost]);
};
N['link'] = function (this: Nav, ...a) {
  const { core } = this['q'], e = entries.get(core), graph = [this['rx'], this['rz'], this['edge']];
  if (e && !e.writing) load(e, 'graph', graph); else link.apply(this, a);
  if (!e) return;
  if (e.writing) save(e, 'graph', graph);
  entries.delete(core);
  finish(e);
};
