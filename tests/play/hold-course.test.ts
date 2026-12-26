import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Quaternion, Vector3 } from 'three';
import type { AirDef } from '../../src/core/types/vehicles.ts';
import { AIR_IDS, getDef } from '../../src/content/index.ts';
import { holdCourse } from '../../src/play/input/holdCourse.ts';
import { stepAir } from '../../src/battle/air/index.ts';
import { neutralInput } from '../../src/battle/match/index.ts';
import { FIT, makeVehicle, noseOf, testMap } from '../helpers/dynamics.ts';
import { NONE, DT } from '../helpers/gunner.ts';

test('an aircraft left alone levels out, clears the hills ahead and stays inside the battle', () => {
  const hills = testMap({ height: (x, z) => 180 * (1 + Math.sin(x / 700) * Math.cos(z / 900)) });
  const map = { ...hills, airHalf: 6000 };
  for (const id of [...AIR_IDS.ww2, ...AIR_IDS.modern]) {
    const def = getDef(id) as AirDef, v = makeVehicle(def, { y: 1100, speed: def.cornerMs, yaw: 0.7 }), input = neutralInput();
    v.grounded = false;
    v.vel.y = -def.cornerMs * 0.25;
    v.quat.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.9));
    let low = Infinity;
    for (let t = 0; t < 90; t += DT) {
      holdCourse(v, def, map, 0.6, input);
      const s = stepAir(v, def, input, FIT, map, DT, NONE);
      assert.ok(!s.crashed && !s.breakup, `${id} was lost after ${t.toFixed(0)} s`);
      low = Math.min(low, v.pos.y - map.height(v.pos.x, v.pos.z));
      if (t > 25 && Math.max(Math.abs(v.pos.x), Math.abs(v.pos.z)) < 3000) assert.ok(Math.abs(noseOf(v).y) < 0.45, `${id} nose at ${noseOf(v).y.toFixed(2)}`);
    }
    assert.ok(low > 45, `${id} came down to ${low.toFixed(0)} m`);
    assert.ok(Math.max(Math.abs(v.pos.x), Math.abs(v.pos.z)) < 6000, `${id} left the battle`);
  }
});
