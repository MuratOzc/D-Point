import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MapId } from '../../src/core/types/ids.ts';
import type { WorldState, ZoneState } from '../../src/core/types/state.ts';
import { getDef } from '../../src/content/index.ts';
import { MAPS } from '../../src/world/maps/list.ts';
import { SiteBorder, siteLook } from '../../src/view/fx/border.ts';
import { makeUniforms } from '../../src/view/fx/common.ts';
import type { Core, VehRt } from '../../src/battle/match/core.ts';
import { stepZones } from '../../src/battle/match/rules.ts';
import { makeVehicle } from '../helpers/dynamics.ts';
import { createMap } from '../helpers/maps.ts';

const N = 256;
const zone = (o: Partial<ZoneState> = {}): ZoneState => ({ id: 'A', x: 0, z: 0, radius: 50, control: 0, owner: null, blueIn: 0, redIn: 0, ...o });
const site = (b: SiteBorder, i: number): [number, number, number] => { const s = (b.mesh.material.uniforms.uSite.value as { x: number; y: number; z: number }[])[i]; return [s.x, s.y, s.z]; };
const place = (b: SiteBorder, i: number): [number, number] => { const [x, z, r] = site(b, Math.floor(i / N)), a = ((i % N) / N) * Math.PI * 2; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; };

test('a site shows no more than its letter or the line on the screen tells', () => {
  assert.deepEqual(siteLook(zone(), true, false), { owner: null, taking: null, torn: false });
  assert.equal(siteLook(zone({ blueIn: 1 }), true, false).taking, 'blue');
  assert.equal(siteLook(zone({ blueIn: 1 }), false, false).taking, null, 'nothing is taken before the battle');
  assert.equal(siteLook(zone({ owner: 'red', control: -1, redIn: 2 }), true, false).taking, null, 'their own site is not being taken');
  const both = { blueIn: 1, redIn: 1 };
  assert.equal(siteLook(zone({ ...both, owner: 'blue', control: 1 }), true, false).torn, false, 'a hidden enemy in a quiet site stays hidden');
  assert.equal(siteLook(zone({ ...both }), true, false).torn, false);
  assert.equal(siteLook(zone({ ...both, owner: 'blue', control: 1 }), true, true).torn, true, 'who stands inside reads it on the screen anyway');
  assert.equal(siteLook(zone({ ...both, control: 0.4 }), true, false).torn, true, 'the letter stands still half full');
});

for (const { id } of MAPS as readonly { id: MapId }[]) test(`${id}: the drawn edge is the edge that counts and lies where a tank drives`, async () => {
  const map = await createMap(id, 7), b = new SiteBorder(map, makeUniforms()), v = makeVehicle(getDef('tiger1')), zones = map.zones.map((z) => zone({ ...z }));
  const core = { world: { zones, phase: 'warmup' }, vehs: new Map([[1, { v, def: { kind: 'ground' }, dead: false } as unknown as VehRt]]) } as unknown as Core;
  zones.forEach((z, k) => {
    const [x, y, r] = site(b, k);
    for (const [by, counts] of [[-0.01, 1], [0.01, 0]] as const) {
      v.pos.set(x + (r + by) * 0.6, 0, y + (r + by) * 0.8);
      stepZones(core, 0.1);
      assert.equal(z.blueIn + z.redIn, counts, `site ${z.id}, ${by} m from the drawn edge`);
    }
  });
  for (let i = 0; i < zones.length * N; i++) {
    const [x, z] = place(b, i), low = Math.max(map.height(x, z, -1e3), map.waterLevel), h = b.lie[i * 2];
    assert.ok(h >= low - 0.02 && h < low + 3.6, `at ${x.toFixed(0)}, ${z.toFixed(0)}: ${h.toFixed(1)} over ground at ${low.toFixed(1)}`);
  }
});

test('the ring sinks into a crater within two seconds and takes the colour of the owner', async () => {
  const map = await createMap('snow', 7), b = new SiteBorder(map, makeUniforms()), zones = map.zones.map((z) => zone({ ...z })), world = { zones, phase: 'battle' } as unknown as WorldState;
  const run = (s: number) => { for (let t = 0; t < s; t += 1 / 60) b.update(1 / 60, world, null, 0); };
  run(0.1);
  const tint = (b.mesh.material.uniforms.uTint.value as { x: number; z: number }[])[0], white = tint.x / tint.z, before = b.lie[0], [x, z] = place(b, 0);
  map.applyCrater({ id: 1, x, z, radius: 4, depth: 1.6 } as unknown as Parameters<typeof map.applyCrater>[0]);
  Object.assign(zones[0], { owner: 'red', control: -1 });
  run(2.2);
  assert.ok(before - b.lie[0] > 1, `sank ${(before - b.lie[0]).toFixed(2)} m`);
  assert.ok(Math.abs(b.lie[0] - map.height(x, z)) < 0.02);
  assert.ok(white < 1.6 && tint.x / tint.z > 5, `red over blue ${white.toFixed(2)} > ${(tint.x / tint.z).toFixed(1)}`);
});
