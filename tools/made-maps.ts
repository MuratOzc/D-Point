import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { availableParallelism, freemem } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { MapId } from '../src/core/types/ids.ts';
import { MAPS } from '../src/world/maps/list.ts';
import { SRC, mapFiles } from './map-files.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), SELF = fileURLToPath(import.meta.url), WAIT_MS = 180_000, MAP_BYTES = 1.2e9;
export const BUILT = join(ROOT, 'built', 'maps');
type Names = Record<MapId, string>;

const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; } };
const nap = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const text = (file: string) => { try { return readFileSync(file, 'utf8'); } catch { return ''; } };
const put = (file: string, data: string | Uint8Array) => { writeFileSync(`${file}.new`, data); renameSync(`${file}.new`, file); };
const listed = (to: string) => JSON.parse(text(join(to, 'maps.json')) || '{}') as Partial<Names>;
export const sourcesOf = (id: MapId, src = SRC): string[] => [SELF, ...mapFiles(id, ['world/make.ts', 'world/made/pack.ts'], src)];
function keyOf(id: MapId, src: string) {
  const h = createHash('sha256').update(process.version);
  for (const f of sourcesOf(id, src)) h.update('\0').update(readFileSync(f));
  return h.digest('hex');
}
function stale(ids: readonly MapId[], src: string, to: string) {
  const names = listed(to);
  return ids.filter((id) => !names[id] || !existsSync(join(to, names[id])) || text(join(to, `${id}.key`)) !== keyOf(id, src));
}

export function madeMaps(ids: readonly MapId[] = MAPS.map((m) => m.id), src = SRC, to = BUILT): Names {
  const lock = join(to, 'lock');
  for (const end = Date.now() + WAIT_MS; Date.now() < end; nap(100)) {
    if (!stale(ids, src, to).length) return listed(to) as Names;
    mkdirSync(to, { recursive: true });
    try { writeFileSync(lock, String(process.pid), { flag: 'wx' }); } catch {
      const pid = Number(text(lock));
      if (pid && !alive(pid)) rmSync(lock, { force: true });
      continue;
    }
    try {
      const { status, stderr } = spawnSync(process.execPath, [SELF, 'all', src, to, ...ids], { cwd: ROOT, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
      if (status) throw new Error(`the maps could not be made: ${stderr}`);
    } finally { rmSync(lock, { force: true }); }
  }
  throw new Error('waited too long for the maps to be made');
}

async function make(id: MapId, src: string, to: string) {
  registerHooks({ resolve: (name, from, next) => next(name, /^[.\w]*:|^\.|^\//.test(name) ? from : { ...from, parentURL: import.meta.url }) });
  const part = <T>(file: string) => import(pathToFileURL(join(src, 'world', file)).href) as Promise<T>;
  const [{ partsOf }, { loadRecipe }, { packMap }, { Unpacker }] = await Promise.all([part<typeof import('../src/world/make.ts')>('make.ts'), part<typeof import('../src/world/maps/index.ts')>('maps/index.ts'), part<typeof import('../src/world/made/pack.ts')>('made/pack.ts'), part<typeof import('../src/world/made/sheets.ts')>('made/sheets.ts')]);
  const key = keyOf(id, src), file = packMap(await partsOf(id, await loadRecipe(id))), read = new Unpacker();
  read.push(file);
  const name = `${id}-${read.done().print}.bin`;
  put(join(to, name), file);
  put(join(to, `${id}.key`), key);
  for (const f of readdirSync(to)) if (f.startsWith(`${id}-`) && f !== name) try { rmSync(join(to, f)); } catch { }
  process.stdout.write(name);
}
async function makeAll(ids: MapId[], src: string, to: string) {
  const work = async () => {
    for (let id = ids.shift(); id; id = ids.shift()) {
      const kid = spawn(process.execPath, [SELF, 'one', src, to, id], { cwd: ROOT, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] });
      let name = '';
      kid.stdout.on('data', (d) => { name += String(d); });
      if (await new Promise((r) => { kid.on('close', r); })) throw new Error(`${id} failed`);
      put(join(to, 'maps.json'), JSON.stringify({ ...listed(to), [id]: name }));
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(ids.length, availableParallelism(), Math.floor(freemem() / MAP_BYTES))) }, work));
}
if (process.argv[1] === SELF) {
  const [how, src, to, ...ids] = process.argv.slice(2);
  if (how === 'one') await make(ids[0] as MapId, src, to); else await makeAll(stale(ids as MapId[], src, to), src, to);
}
