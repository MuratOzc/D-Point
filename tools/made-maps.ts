import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { availableParallelism, freemem } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { MapId } from '../src/core/types/ids.ts';
import { MAPS } from '../src/world/maps/list.ts';
import { once, put, text } from './made.ts';
import { SRC, mapFiles } from './map-files.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), SELF = fileURLToPath(import.meta.url), MAP_BYTES = 1.2e9;
export const BUILT = join(ROOT, 'built', 'maps');
type Names = Record<MapId, string>;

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
  once(to, () => !stale(ids, src, to).length, () => {
    const { status, stderr } = spawnSync(process.execPath, [SELF, 'all', src, to, ...ids], { cwd: ROOT, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    if (status) throw new Error(`the maps could not be made: ${stderr}`);
  });
  return listed(to) as Names;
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
