import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAPS } from '../../src/world/maps/list.ts';
import { plantSquare } from '../../src/view/env/plants/undergrowth.ts';
import { createMap } from '../helpers/maps.ts';

for (const { id } of MAPS) test(`${id}: no crops, grass or wild plants on any road or track`, async () => {
  const m = await createMap(id, 7), H = m.groundHalf - 10, R = Math.floor(H / 16), squares = new Set<string>();
  let road = 0, sown = 0, green = 0, wild = 0;
  for (let x = -H; x < H; x += 1.5) for (let z = -H; z < H; z += 1.5) {
    if (!m.road(x, z)) continue;
    road++;
    if (m.crop(x, z) > 0) sown++;
    if (m.grass(x, z) > 0) green++;
    const i = Math.floor(x / 16), j = Math.floor(z / 16);
    if (Math.abs(i) < R && Math.abs(j) < R && (i + 2 * j) % 5 === 0) squares.add(`${i},${j}`);
  }
  for (const s of squares) {
    const [i, j] = s.split(',').map(Number) as [number, number];
    for (const [kind, d] of plantSquare(m, 'meadow', true, 1, i, j)) if (kind !== 'litter') for (let o = 0; o < d.length; o += 8) if (m.road(d[o], d[o + 1])) wild++;
  }
  assert.ok(road > 10000, `${road} road points`);
  assert.deepEqual({ sown, green, wild }, { sown: 0, green: 0, wild: 0 });
});
