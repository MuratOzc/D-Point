import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clamp, wrapPi } from '../../src/core/math.ts';
import { getGround } from '../../src/content/index.ts';
import { stepGround } from '../../src/battle/ground/index.ts';
import { neutralInput } from '../../src/battle/match/index.ts';
import { openMap } from '../../server/maps.ts';
import { FIT, headingOf, makeVehicle } from '../helpers/dynamics.ts';
import { proveFile } from '../helpers/made.ts';
import { finished } from '../helpers/maps.ts';

proveFile('valley', 1900);

test('bots are led through both fords of the valley, and what they drive gets across', async () => {
  finished();
  const map = await openMap('valley'), gone = new Set<number>(), fords = map.roads.filter((r) => r.ford !== undefined);
  assert.equal(fords.length, 2);
  for (const { pts } of fords) for (const id of ['tiger1', 'm18'] as const) for (const way of [1, -1]) {
    const at = pts.reduce((a, b) => (map.shore(a.x, a.z) < map.shore(b.x, b.z) ? a : b)), d = getGround(id), to = { x: at.x + way * 45, z: at.z }, x = at.x - way * 45;
    const v = makeVehicle(d, { x, z: at.z, y: map.height(x, at.z), yaw: way * Math.PI / 2 }), path = [...map.findPath(x, at.z, to.x, to.z)], i = neutralInput();
    let wet = 0, t = 0;
    for (; t < 40 && Math.hypot(to.x - v.pos.x, to.z - v.pos.z) > 10; t += 1 / 30) {
      while (path.length > 1 && Math.hypot(path[0].x - v.pos.x, path[0].z - v.pos.z) < 9) path.shift();
      const go = path[0] ?? to, err = wrapPi(Math.atan2(go.x - v.pos.x, go.z - v.pos.z) - headingOf(v));
      Object.assign(i, { steer: clamp(err * 2.5, -1, 1), throttle: Math.abs(err) > 0.7 ? 0.35 : 1 });
      const r = stepGround(v, d, i, FIT, map, gone, [], 0, 1 / 30);
      for (const k of r.crushed) gone.add(k);
      assert.ok(!r.drowned, id);
      if (map.surface(v.pos.x, v.pos.z) === 'water') { wet++; assert.ok(map.waterLevel - map.height(v.pos.x, v.pos.z) < 0.6, `${id} is off the ford`); }
    }
    assert.ok(t < 40, `${id} is stuck at ${v.pos.x.toFixed(0)}, ${v.pos.z.toFixed(0)}`);
    assert.ok(wet > 10, `${id} went another way`);
  }
});
