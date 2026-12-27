import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import type { V3, VehicleId } from '../../../src/core/types/ids.ts';
import { getDef, roster } from '../../../src/content/index.ts';
import { launch } from '../../../src/battle/match/shells.ts';
import { blameOf } from '../../../src/battle/match/core.ts';
import { probeArmor } from '../../../src/battle/damage/index.ts';
import { polyNormal } from '../../../src/content/blueprint.ts';
import { TRIAL_M, Trial } from '../../../src/battle/match/trial.ts';
import { core, duel, field, of, run } from '../../helpers/match-range.ts';

const shellOf = (id: VehicleId, k = 0) => getDef(id).weapons[0].ammo[k].shell;
const CASES: [VehicleId, VehicleId, number, number, number][] = [['tiger1', 't34_85', 0, 0.3, 1.4], ['t34_85', 'tiger1', 90, 0, 1.2], ['tiger1', 't34_85', 25, -0.4, 1.5], ['panther_g', 'is1', 90, 0.5, 1.2]];

test('the hit test says what the same shell does in a battle', () => {
  for (const [target, by, az, side, high] of CASES) {
    const shell = shellOf(by), a = (az * Math.PI) / 180, aim = new Vector3(side * Math.cos(a), high, -side * Math.sin(a)), dir = new Vector3(-Math.sin(a), 0, -Math.cos(a)), from = aim.clone().addScaledVector(dir, -25);
    const said = new Trial(getDef(target), shell, 25, from.toArray() as V3, dir.toArray() as V3, 400).run().result!;
    let shots = 0, through = 0, lost = 0;
    for (let i = 0; i < 160; i++) {
      const { sim } = duel('ww2', { seed: 100 + i }), v = field(sim, 'r', target, 0, 0, 0), gun = field(sim, 'b', by, 300, 300, 0);
      v.invulnerableUntil = 0;
      v.turretYaw = v.gunPitch = 0;
      const pos = from.clone().applyQuaternion(v.quat).add(v.pos), vel = dir.clone().applyQuaternion(v.quat).multiplyScalar(shell.velocity);
      launch(core(sim), { shell, by: blameOf(gun, shell.name), pos, vel, advance: 0 });
      const hit = of(run(sim, 0.15), 'hit').find((e) => e.report.victimId === v.id)?.report;
      if (!hit) continue;
      shots++;
      if (hit.outcome === 'pen' || hit.outcome === 'kill') through++;
      if (hit.outcome === 'kill') lost++;
    }
    const name = `${by} at ${target}, ${az} degrees: said ${said.through.toFixed(2)} and ${said.lost.toFixed(2)}, was ${(through / shots).toFixed(2)} and ${(lost / shots).toFixed(2)} of ${shots}`;
    assert.ok(shots > 150 && Math.abs(said.through - through / shots) < 0.13 && Math.abs(said.lost - lost / shots) < 0.13, name);
  }
});

test('a shot past the vehicle has no result', () => {
  const t = new Trial(getDef('tiger1'), shellOf('t34_85'), 500, [0, 30, 40], [0, 0, -1]).run();
  assert.ok(t.done && t.result === null);
});

test('every hull plate that can be pointed at gets an answer', () => {
  for (const def of [...roster('ww2'), ...roster('modern')]) for (const p of def.plates) {
    if (p.group !== 'hull') continue;
    const n = polyNormal(p.verts), mid = p.verts.reduce((s, v) => s.add(new Vector3(...v)), new Vector3()).divideScalar(p.verts.length), from = mid.addScaledVector(new Vector3(...n), TRIAL_M).toArray() as V3, dir = n.map((x) => -x) as unknown as V3;
    if (probeArmor(def, 0, 0, from, dir, shellOf('tiger1'), 500)) assert.ok(new Trial(def, shellOf('tiger1'), 500, from, dir, 1).run().result, `${def.id} ${p.name}`);
  }
});
