import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { getGround } from '../../src/content/index.ts';
import { DEG, groupPose, wrapPi } from '../../src/core/math.ts';
import { folded, groundMount } from '../../src/core/mount.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { fromSteps, toSteps } from '../../src/net/poses.ts';
import { newPose } from '../../src/net/protocol/pose.ts';
import { aimAt, duel, field, inputOf, of, run } from '../helpers/match-range.ts';

const def = getGround('m901'), target = new Vector3(0, 1.2, 900);
const down = (v: VehicleState) => folded(def, v.gunPitch);
const height = (v: VehicleState) => groupPose(v, groundMount(def), 'gun', { pos: new Vector3(), quat: v.quat.clone() }).pos.y - v.pos.y;
function drive() {
  const { sim } = duel('modern'), v = field(sim, 'b', 'm901', 0, 0, 0), foe = field(sim, 'r', 't90m', 0, 900, Math.PI / 2), input = inputOf(sim, 'b');
  run(sim, 2, () => { aimAt(sim, v, target); });
  assert.equal(down(v), 0);
  assert.ok(height(v) > 2.7);
  input.throttle = 1;
  run(sim, 14, () => { aimAt(sim, v, target); });
  return { sim, v, foe, input };
}

test('the launcher lies down over the rear while driving and does not fire from there', () => {
  const { sim, v, input } = drive();
  assert.equal(down(v), 1);
  assert.ok(Math.abs(wrapPi(v.turretYaw - Math.PI)) < 2 * DEG);
  assert.ok(height(v) < 2.45, `${height(v)}`);
  input.fire = input.fireSecondary = true;
  assert.deepEqual(of(run(sim, 0.5), 'shot'), []);
});

test('it comes up after a stop, turns to the target and hits it', () => {
  const { sim, v, foe, input } = drive();
  input.throttle = 0;
  input.brake = true;
  let ready = 0;
  run(sim, 20, (t) => { aimAt(sim, v, target); ready = t; return down(v) === 0 && Math.abs(wrapPi(v.turretYaw)) < 0.5 * DEG && Math.abs(v.gunPitch) < 1 * DEG; });
  assert.ok(ready > 3 && ready < 12, `${ready}`);
  const ev = run(sim, 8, (t) => { aimAt(sim, v, foe.pos.clone().setY(1.2)); input.fire = t > 1 && t < 1.2; });
  assert.equal(of(ev, 'shot').length, 1);
  assert.ok(of(ev, 'hit').some((e) => e.report.victimId === foe.id));
});

test('a broken launcher drive raises it far slower', () => {
  const { sim, v, input } = drive();
  v.modules[def.modules.findIndex((m) => m.type === 'elevation')].hp = 0;
  input.throttle = 0;
  input.brake = true;
  const was = down(v);
  run(sim, 6, () => { aimAt(sim, v, target); });
  assert.ok(was === 1 && down(v) > 0.5, `${down(v)}`);
});

test('the fold survives the trip over the network', () => {
  const p = newPose();
  p.gunPitch = def.gun.elevMax * DEG + 1;
  p.turretYaw = Math.PI;
  const got = newPose();
  fromSteps(toSteps(p, false), got);
  assert.ok(Math.abs(got.gunPitch - p.gunPitch) < 1e-3);
});
