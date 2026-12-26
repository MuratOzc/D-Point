import { test } from 'node:test';
import { meetsWall, standsStill } from '../helpers/ground-runs.ts';

for (const hz of [60, 30]) {
  test(`stands still for a minute on flat ground and slopes without creep or jitter, ${hz} Hz`, () => standsStill(hz, 60, [0, Math.PI / 2, 0.7]));
  test(`never passes through a wall, whatever the speed and angle, ${hz} Hz`, () => meetsWall(hz, [0, 0.35, 0.9, -0.6]));
}
