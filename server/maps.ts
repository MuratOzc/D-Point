import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { MapId } from '../src/core/types/ids.ts';
import { mapFrom } from '../src/world/made/read.ts';
import { Unpacker } from '../src/world/made/sheets.ts';
import type { Battlefield } from '../src/world/maps/small.ts';
import type { GameMap } from '../src/world/map.ts';
import { plain } from './packed.ts';

const DIST = join(fileURLToPath(new URL('..', import.meta.url)), 'dist', 'maps');

export async function openMap(id: MapId, field?: Battlefield): Promise<GameMap> {
  const folder = process.env.MAPS_FOLDER ?? DIST, names = JSON.parse(await readFile(join(folder, 'maps.json'), 'utf8').catch(() => { throw new Error(`There are no maps in ${folder}. Run npm run build`); })) as Record<MapId, string>;
  const file = new Unpacker();
  for await (const piece of await plain(join(folder, names[id]))) file.push(piece as Uint8Array);
  return mapFrom({ head: file.done(), sheets: file.sheets }, field);
}
