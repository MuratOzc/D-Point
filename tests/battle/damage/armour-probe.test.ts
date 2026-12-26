import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEG, Rng } from '../../../src/core/math.ts';
import type { V3 } from '../../../src/core/types/ids.ts';
import { probeArmor } from '../../../src/battle/damage/index.ts';
import { AP75, APHE88, HEAT105, ROD120, make, mbt, medium, shoot } from '../../helpers/damage-range.ts';

test('the probe predicts live fire', () => {
  const rng = new Rng(21);
  for (const [def, s] of [[medium, APHE88], [medium, AP75], [mbt, ROD120], [mbt, HEAT105]] as const) {
    let predicted = 0, live = 0;
    for (let i = 0; i < 1500; i++) {
      const az = rng.range(0, 360) * DEG, aim: V3 = [rng.range(-1, 1), rng.range(0.7, 2.3), rng.range(-1.8, 1.8)];
      const from: V3 = [aim[0] + Math.sin(az) * 15, aim[1] + 0.5, aim[2] + Math.cos(az) * 15], v = make(def);
      const p = probeArmor(def, 0, 0, from, [aim[0] - from[0], aim[1] - from[1], aim[2] - from[2]], s, 500);
      const r = shoot(v, def, s, from, aim, rng);
      assert.equal(!p, !r);
      if (!p || !r) continue;
      predicted += p.chance;
      if (r.outcome === 'pen' || r.outcome === 'kill') live++;
    }
    assert.ok(Math.abs(predicted - live) / 1500 < 0.06, `${def.id} ${s.type}: probe ${predicted.toFixed(0)}, live ${live}`);
  }
});

test('the probe is pure and quick enough for a heat map', () => {
  const p = probeArmor(medium, 0, 0, [0.7, 1.3, 20], [0, 0, -1], APHE88, 500)!;
  assert.equal(p.plate, 'Glacis');
  assert.ok(p.behind.includes('Driver') && p.normal[2] > 0 && Math.abs(p.point[1] - 1.3) < 1e-6);
  assert.equal(probeArmor(medium, 0, 0, [9, 9, 9], [0, 1, 0], APHE88, 500), null);
  const t0 = performance.now();
  for (let i = 0; i < 20000; i++) probeArmor(medium, 0, 0, [(i % 200) / 100 - 1, 0.5 + (i % 170) / 100, 20], [0, 0, -1], APHE88, 500);
  assert.ok(performance.now() - t0 < 600, `${(performance.now() - t0).toFixed(0)} ms for 20000 probes`);
});
