import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Quaternion, Vector3 } from 'three';
import { groupPose } from '../../../src/core/math.ts';
import type { Era, VehicleId } from '../../../src/core/types/ids.ts';
import type { GroundDef } from '../../../src/core/types/vehicles.ts';
import { getDef } from '../../../src/content/index.ts';
import { BotBrain } from '../../../src/battle/bots/index.ts';
import { solveAim } from '../../../src/battle/bots/solve.ts';
import { TICK, neutralInput } from '../../../src/battle/match/index.ts';
import { duel, field } from '../../helpers/match-range.ts';

const THINK = 3, UP = new Vector3(0, 1, 0);

function track(era: Era, shooter: VehicleId, target: VehicleId, range: number, speed: number, height = 0) {
  const { sim } = duel(era), a = field(sim, 'b', shooter, 0, 0, 0), b = field(sim, 'r', target, 0, range, Math.PI / 2, height), brain = new BotBrain('b', 'veteran', 1000), def = getDef(shooter) as GroundDef;
  const pose = { pos: new Vector3(), quat: new Quaternion() }, bore = new Vector3(), ideal = new Vector3(), reach = Math.sqrt(range ** 2 - height ** 2);
  let shots = 0, off = 0, looks = 0;
  for (let n = 0, turn = 0; n < 25 / TICK && b.alive; n++, turn += (speed / reach) * TICK) {
    b.pos.set(Math.sin(turn) * reach, height, Math.cos(turn) * reach);
    b.vel.set(Math.cos(turn) * speed, 0, -Math.sin(turn) * speed);
    b.quat.setFromAxisAngle(UP, turn + Math.PI / 2);
    for (const p of [...b.crew, ...b.modules]) p.hp = 1e7;
    if (n % THINK === 0) {
      const r = brain.think(sim, THINK * TICK);
      sim.setInput('b', { ...neutralInput(), aim: r.input.aim, fire: r.input.fire, brake: true });
      for (const q of r.actions) if (q.type !== 'artillery') sim.act('b', q);
    }
    groupPose(a, { turret: def.turret.pivot, gun: def.gun.pivot }, 'gun', pose);
    solveAim(pose.pos, a.vel, b.pos, b.vel, def.weapons[0]!.ammo[a.weapons[0]!.loaded]!.shell, 1, 1, ideal);
    bore.set(0, 0, 1).applyQuaternion(pose.quat);
    const past = Math.atan2(bore.x, bore.z) - Math.atan2(ideal.x, ideal.z), miss = Math.atan2(Math.sin(past), Math.cos(past)) * reach;
    if (n * TICK > 5) { off += miss; looks++; }
    sim.step(TICK);
    for (const e of sim.drainEvents()) if (e.t === 'shot' && e.vehicleId === a.id && e.weapon === 0) shots++;
  }
  return { shots, off: off / Math.max(1, looks) };
}

test('tank crews fire at a target that crosses in front of them', (t) => {
  for (const [era, shooter, target] of [['ww2', 't34_85', 'tiger1'], ['ww2', 'panther_g', 'sherman76'], ['modern', 'm1a2', 't90m']] as const) {
    const r = track(era, shooter, target, 300, 11);
    t.diagnostic(`${shooter}: ${r.shots} shots`);
    assert.ok(r.shots > 0, `${shooter} never fired`);
  }
});

test('flak guns do not trail behind an aircraft', (t) => {
  for (const [era, shooter, target, speed] of [['ww2', 'wirbelwind', 'bf109k', 110], ['modern', 'gepard', 'su27', 180]] as const) {
    const r = track(era, shooter, target, 800, speed, 400);
    t.diagnostic(`${shooter}: ${r.shots} rounds, gun ${r.off.toFixed(1)} m ahead`);
    assert.ok(r.shots > 50 && Math.abs(r.off) < 3, `${shooter}: ${r.shots} rounds, ${r.off.toFixed(1)} m`);
  }
});
