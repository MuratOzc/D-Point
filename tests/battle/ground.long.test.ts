import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stepGround } from '../../src/battle/ground/index.ts';
import { FIT, makeVehicle, testMap } from '../helpers/dynamics.ts';
import { DEFS, NONE, drive, meetsWall, standsStill } from '../helpers/ground-runs.ts';
import { kmh } from '../helpers/trials.ts';

for (const hz of [60, 30]) {
  test(`stands still for a minute on flat ground and slopes without creep or jitter, ${hz} Hz`, () => standsStill(hz, 60, [0, Math.PI / 2, 0.7]));
  test(`never passes through a wall, whatever the speed and angle, ${hz} Hz`, () => meetsWall(hz, [0, 0.35, 0.9, -0.6]));
}

test('finds the best gear on every hill, from a standstill as well as at speed', () => {
  for (const d of DEFS) if (!d.airscrew) for (const fit of [FIT, { ...FIT, drive: 0.5 }]) for (let slope = 6; slope <= (fit.drive < 1 ? 14 : 28); slope += 1) {
    const map = testMap({ surface: 'road', height: (_x, z) => (z * slope) / 100 });
    const climb = (speed: number) => {
      const v = makeVehicle(d, { speed }), i = drive(1);
      let shifts = 0, gear = 0, sum = 0, n = 0;
      for (let k = 0; k < 60 * 60; k++) {
        stepGround(v, d, i, fit, map, NONE, [], 0, 1 / 60);
        if (k < 40 * 60) continue;
        if (gear && v.gear !== gear) shifts++;
        gear = v.gear; sum += kmh(v); n++;
      }
      assert.ok(shifts <= 1, `${d.id} hunts between gears on ${slope} %: ${shifts} shifts in 20 s`);
      return sum / n;
    };
    const still = climb(0), rolling = climb(8);
    assert.ok(still > rolling * 0.8, `${d.id} is stuck in a low gear on ${slope} %: ${still.toFixed(1)} instead of ${rolling.toFixed(1)} km/h`);
  }
});
