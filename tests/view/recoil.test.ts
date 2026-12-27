import assert from 'node:assert/strict';
import { test } from 'node:test';
import type * as THREE from 'three';
import { getDef } from '../../src/content/index.ts';
import { GROUND_TRAITS } from '../../src/content/traits.ts';
import type { GroundId } from '../../src/core/types/ids.ts';
import '../../src/view/vehicles/made/make.ts';
import { getModel } from '../../src/view/vehicles/index.ts';
import { stand } from '../../src/view/vehicles/stand.ts';
import { Stroke } from '../../src/view/vehicles/stroke.ts';

const TICK = 1 / 240, gunOf = (id: GroundId) => getDef(id).weapons.find((w) => w.mount === 'gun')!;
const ARMED = (Object.keys(GROUND_TRAITS) as GroundId[]).filter((id) => /cannon/.test(gunOf(id).kind));

for (const id of ARMED) test(`${id}: the barrel goes back its whole stroke, returns slower and is home before the next shot`, () => {
  const w = gunOf(id), length = GROUND_TRAITS[id].recoilM, s = new Stroke(length), next = w.kind === 'cannon' ? 0.79 : (60 / w.rpm!) * w.muzzles.length;
  assert.ok(length > 0);
  s.fire(w);
  let most = 0, mostAt = 0, homeAt = 0;
  for (let t = TICK; t < 1; t += TICK) { s.step(TICK); if (s.back > most) { most = s.back; mostAt = t; } if (!homeAt && t > mostAt && s.back === 0) homeAt = t; }
  assert.ok(most > length * 0.9 && most <= length, `${most}`);
  assert.ok(homeAt > 0 && homeAt <= next + TICK, `${homeAt}`);
  assert.ok(homeAt - mostAt > mostAt);
});

test('a missile or a machine gun does not move the barrel', () => {
  const s = new Stroke(0.3);
  for (const w of getDef('m2a3').weapons.filter((x) => x.kind !== 'autocannon')) { s.fire(w); s.step(0.05); assert.equal(s.back, 0); }
});

test('far away the barrel is a part of its own and reaches as far as near by', () => {
  for (const id of ARMED) {
    const model = getModel(id), far = stand(getDef(id), model).far.get('barrel')!, end = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!.max.z; };
    const near = Math.max(...[...model.groups.get('barrel')!.values()].map(end));
    for (const step of [0, 1] as const) assert.ok(Math.abs(Math.max(...far.map((x) => end(x.geo[step]))) - near) < 0.15, `${id} ${step}`);
  }
});
