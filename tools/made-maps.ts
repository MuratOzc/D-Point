import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { MapId } from '../src/core/types/ids.ts';
import { MADE } from '../src/world/made/list.ts';
import { mapFiles } from './map-files.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), SELF = fileURLToPath(new URL('made-maps.ts', import.meta.url)), WAIT_MS = 120_000;
export const BUILT = join(ROOT, 'built', 'maps');
const LIST = join(BUILT, 'maps.json'), LOCK = join(BUILT, 'lock');
type Names = Partial<Record<MapId, string>>;

const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; } };
const nap = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const json = <T>(file: string): T | null => { try { return JSON.parse(readFileSync(file, 'utf8')) as T; } catch { return null; } };
const put = (file: string, data: string | Uint8Array) => { writeFileSync(`${file}.new`, data); renameSync(`${file}.new`, file); };
const keyFile = (id: MapId) => join(BUILT, `${id}.key`);
export const sourcesOf = (id: MapId): string[] => [SELF, ...mapFiles(id, undefined, ['world/make.ts', 'world/made/pack.ts'])];
function keyOf(id: MapId) {
  const h = createHash('sha256').update(process.version);
  for (const f of sourcesOf(id)) h.update('\0').update(readFileSync(f));
  return h.digest('hex');
}
function fresh(): Names | null {
  const names = json<Names>(LIST);
  return names && MADE.every((id) => names[id] && existsSync(join(BUILT, names[id])) && existsSync(keyFile(id)) && readFileSync(keyFile(id), 'utf8') === keyOf(id)) ? names : null;
}

export function madeMaps(): Names {
  for (const end = Date.now() + WAIT_MS; Date.now() < end; nap(100)) {
    const names = fresh();
    if (names) return names;
    mkdirSync(BUILT, { recursive: true });
    try { writeFileSync(LOCK, String(process.pid), { flag: 'wx' }); } catch {
      const pid = Number(json<number>(LOCK));
      if (pid && !alive(pid)) rmSync(LOCK, { force: true });
      continue;
    }
    try {
      const { status, stderr } = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', SELF], { cwd: ROOT, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
      if (status) throw new Error(`the maps could not be made: ${stderr}`);
    } finally { rmSync(LOCK, { force: true }); }
  }
  throw new Error('waited too long for the maps to be made');
}

async function make(id: MapId) {
  const [{ partsOf }, { loadRecipe }, { packMap }, { Unpacker }] = await Promise.all([import('../src/world/make.ts'), import('../src/world/maps/index.ts'), import('../src/world/made/pack.ts'), import('../src/world/made/sheets.ts')]);
  const key = keyOf(id), file = packMap(await partsOf(id, await loadRecipe(id))), read = new Unpacker();
  read.push(file);
  const name = `${id}-${read.done().print}.bin`;
  put(join(BUILT, name), file);
  put(LIST, JSON.stringify({ ...json<Names>(LIST), [id]: name }));
  put(keyFile(id), key);
  for (const f of readdirSync(BUILT)) if (f.startsWith(`${id}-`) && f !== name) try { rmSync(join(BUILT, f)); } catch { }
}
if (process.argv[1] === SELF) {
  mkdirSync(BUILT, { recursive: true });
  for (const id of MADE) if (!existsSync(keyFile(id)) || readFileSync(keyFile(id), 'utf8') !== keyOf(id) || !json<Names>(LIST)?.[id]) await make(id);
}
