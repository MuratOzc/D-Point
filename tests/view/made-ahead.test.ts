import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Mesh } from 'three';
import { getDef } from '../../src/content/index.ts';
import '../../src/view/vehicles/made/make.ts';
import { cut } from '../../src/view/env/houses/cut.ts';
import { TerrainLight, loadLight } from '../../src/view/env/terrain/light.ts';
import { workshop } from '../../src/view/env/workshop.ts';
import { shade } from '../../src/view/env/terrain/shade.ts';
import { machinesOf } from '../../src/view/xray/furnish.ts';
import { hush } from '../../src/view/xray/gpu.ts';
import { prepareSubject, subject } from '../../src/view/xray/subject.ts';
import { openMap } from '../../server/maps.ts';
import { finished } from '../helpers/maps.ts';

finished();

test('a house drawn from a copy of its shape, as a worker gets it, is the same house', async () => {
  const { buildings } = await openMap('city'), shapes = [...new Set(buildings!.map((b) => b.shape))];
  assert.ok(shapes.length > 20);
  for (const shape of shapes.filter((_, i) => i % 6 === 0)) for (const low of [true, false]) {
    const cuts = cut(shape, low);
    assert.equal(cuts.length, low ? 1 : 2);
    assert.deepEqual(cut(structuredClone(shape), low), cuts, shape.name);
    for (const c of cuts) assert.ok(c.veil <= c.bulk && c.bulk <= c.all.index.length && c.distant <= c.clean.index.length);
  }
});

test('the light of the ground from a worker is that of the page, and is used up by one view', async () => {
  const map = await openMap('valley'), here = new TerrainLight(map), had = workshop.light;
  let asked = 0;
  workshop.light = (core, coarse) => { asked++; const c = structuredClone({ core, coarse }); return Promise.resolve(shade(c.core, c.coarse)); };
  try {
    await Promise.all([loadLight(map), loadLight(map)]);
    const there = new TerrainLight(map);
    assert.deepEqual(there.core, here.core);
    assert.deepEqual(there.coarse, here.coarse);
    there.normals(300, 300, 340, 340);
    assert.deepEqual(there.core, here.core);
    assert.notEqual(new TerrainLight(map).core, there.core);
    await loadLight(map);
    assert.equal(asked, 2);
  } finally { workshop.light = had; }
});

test('an X-ray drawing asked for while it is being prepared is whole at once, and stays the same afterwards', async () => {
  hush(false);
  const late = prepareSubject('p51d'), s = subject('p51d'), shapes = () => { const out: unknown[] = []; s.inner.traverse((o) => { if (o instanceof Mesh) out.push(o.geometry); }); return out; }, had = shapes();
  assert.ok(had.length > 0 && s.furnished);
  await late;
  assert.equal(subject('p51d'), s);
  assert.deepEqual(shapes(), had);
  hush(true);
});

test('the machines of a tank come out the same twice, one mesh for each part that turns', () => {
  const def = getDef('tiger1'), a = machinesOf(def, null);
  assert.deepEqual(Object.keys(a), ['hull', 'turret', 'gun']);
  assert.deepEqual(machinesOf(def, null), a);
});
