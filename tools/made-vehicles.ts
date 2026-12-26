import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { availableParallelism, freemem } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { VehicleId } from '../src/core/types/ids.ts';
import { once, put, text } from './made.ts';
import { SRC, mapFiles } from './map-files.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), SELF = fileURLToPath(import.meta.url), KID_BYTES = 1e9, KIDS = 6;
export const BUILT = join(ROOT, 'built', 'vehicles');
type Names = Record<VehicleId, string>;
interface Listed { key: string; names: Names; }

export const sourcesOf = (src = SRC): string[] => [SELF, ...mapFiles('', ['view/vehicles/made/make.ts'], src)];
export function keyOf(src = SRC): string {
  const h = createHash('sha256').update(process.version);
  for (const f of sourcesOf(src)) h.update('\0').update(readFileSync(f));
  return h.digest('hex');
}
export const listed = (to = BUILT): Listed | null => JSON.parse(text(join(to, 'vehicles.json')) || 'null') as Listed | null;

export function madeVehicles(src = SRC, to = BUILT): Names {
  once(to, () => { const l = listed(to); return !!l && Object.values(l.names).every((f) => existsSync(join(to, f))) && l.key === keyOf(src); }, () => {
    const { status, stderr } = spawnSync(process.execPath, [SELF, 'all', src, to], { cwd: ROOT, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    if (status) throw new Error(`the vehicles could not be made: ${stderr}`);
  });
  return listed(to)!.names;
}

async function make(src: string, to: string, part: number, parts: number, only?: string[]) {
  registerHooks({ resolve: (name, from, next) => next(name, /^[.\w]*:|^\.|^\//.test(name) ? from : { ...from, parentURL: import.meta.url }) });
  const { VEHICLES, packVehicle } = await import(pathToFileURL(join(src, 'view/vehicles/made/make.ts')).href) as typeof import('../src/view/vehicles/made/make.ts');
  const names = VEHICLES.filter((id, i) => (only ? only.includes(id) : i % parts === part)).map((id) => {
    const file = packVehicle(id), name = `${id}-${createHash('sha256').update(file).digest('hex').slice(0, 12)}.bin`;
    put(join(to, name), file);
    return [id, name];
  });
  process.stdout.write(JSON.stringify(names));
}
async function makeAll(src: string, to: string) {
  const key = keyOf(src), parts = Math.max(1, Math.min(KIDS, availableParallelism(), Math.floor(freemem() / KID_BYTES)));
  const lists = await Promise.all(Array.from({ length: parts }, async (_, part) => {
    const kid = spawn(process.execPath, [SELF, 'part', src, to, String(part), String(parts)], { cwd: ROOT, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] });
    let names = '';
    kid.stdout.on('data', (d) => { names += String(d); });
    if (await new Promise((r) => { kid.on('close', r); })) throw new Error(`part ${part} failed`);
    return JSON.parse(names) as [string, string][];
  }));
  const names = Object.fromEntries(lists.flat().sort()), kept = new Set(Object.values(names));
  put(join(to, 'vehicles.json'), JSON.stringify({ key, names }));
  for (const f of readdirSync(to)) if (f.endsWith('.bin') && !kept.has(f)) try { rmSync(join(to, f)); } catch { }
}
if (process.argv[1] === SELF) {
  const [how, src, to, part, parts] = process.argv.slice(2);
  if (how === 'part') await make(src, to, Number(part), Number(parts)); else if (how === 'only') await make(src, to, 0, 1, part.split(',')); else await makeAll(src, to);
}
