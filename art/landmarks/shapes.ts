// node art/landmarks/shapes.ts <map> <folder> <shape name>...   Writes what Blender needs of each building: <name>.json (walls, roof planes, cells, colours) and <name>.bin (the shape as the game draws it).
import { mkdirSync, writeFileSync } from 'node:fs';
import type { MapId } from '../../src/core/types/ids.ts';
import { drawShape } from '../../src/view/env/houses/draw.ts';
import { LAYER_NAMES, LAYER_SIZES, SLOTS } from '../../src/view/env/houses/surfaces.ts';
import { createMap } from '../../src/world/map.ts';

const [id, folder, ...names] = process.argv.slice(2), map = await createMap(id as MapId, 7);
mkdirSync(folder!, { recursive: true });
for (const name of names) {
  const b = map.buildings!.find((x) => x.shape.name === name);
  if (!b) throw new Error(`no ${name} on ${id}: ${[...new Set(map.buildings!.map((x) => x.shape.name))].join(' ')}`);
  const s = b.shape, { walls, planes, cells, lost, half, style } = s, p = drawShape(s, 'whole').pack(), verts = p.position.length / 3;
  const skin = { wall: b.skin?.wall ?? style.wall, roof: b.skin?.roof ?? style.roof, trim: b.skin?.trim ?? style.trim, paint: b.skin?.paint ?? style.paint };
  writeFileSync(`${folder}/${name}.json`, JSON.stringify({ name, half, style, skin, walls, planes, cells, lost, layers: LAYER_NAMES, sizes: LAYER_SIZES, slots: SLOTS, verts, index: p.index.length }));
  writeFileSync(`${folder}/${name}.bin`, Buffer.concat([p.position, p.uv, p.index, p.aDat, p.aTint].map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength))));
  console.log(name, cells.length, 'cells', verts, 'vertices', half.map((v) => v * 2).join(' x '));
}
