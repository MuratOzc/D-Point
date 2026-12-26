import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { VehicleId } from '../../src/core/types/ids.ts';
import { Duo, type Seat } from '../helpers/duo.ts';

const pilots: [VehicleId, number, number][] = [['ah64d', 0.9, -0.3], ['ka52', 0.03, -0.3]];
for (const [id, turn, down] of pilots) test(`${id}: another player sees where it is, how it leans, its rotor and where its gun points`, async (t) => {
  const duo = await Duo.open(120, ['Alpha', 'Bravo'], 'modern', {}), [a, b] = duo.seats as [Seat, Seat];
  duo.jitterMs = 15;
  try {
    for (const s of [a, b]) { const p = duo.sim.world.players.get(s.id)!; p.sp = 1e6; p.respawnAt = 0; }
    duo.team(a, 'blue'); duo.team(b, 'blue');
    duo.run(400);
    assert.equal(a.session.spawn(id, { point: 1 }), null);
    assert.equal(b.session.spawn('m1a2', { point: 1 }), null);
    duo.run(1200);
    const yaw = Math.atan2(2 * (a.me.quat.x * a.me.quat.z + a.me.quat.w * a.me.quat.y), 1 - 2 * (a.me.quat.x ** 2 + a.me.quat.y ** 2));
    a.input.throttle = 1;
    a.input.aim.set(Math.sin(yaw), 0, Math.cos(yaw));
    duo.run(14000);
    a.input.throttle = 0.5;
    a.input.brake = true;
    a.input.yaw = 1e-6;
    a.input.aim.set(Math.sin(yaw + turn) * Math.cos(down), Math.sin(down), Math.cos(yaw + turn) * Math.cos(down));
    duo.run(3500);
    const seen = b.sees(a)!, truth = duo.truth(a);
    t.diagnostic(`gun ${truth.turretYaw.toFixed(2)} ${truth.gunPitch.toFixed(2)}, own screen ${a.me.turretYaw.toFixed(2)} ${a.me.gunPitch.toFixed(2)}, second screen ${seen.turretYaw.toFixed(2)} ${seen.gunPitch.toFixed(2)}; ${a.session.corrections} corrections`);
    assert.ok(!truth.grounded && seen.pos.distanceTo(truth.pos) < 1.5, `${seen.pos.distanceTo(truth.pos).toFixed(1)} m apart`);
    assert.ok(Math.abs(truth.gunPitch) > 0.15 && Math.abs(seen.turretYaw - truth.turretYaw) < 0.03 && Math.abs(seen.gunPitch - truth.gunPitch) < 0.05);
    assert.ok(seen.rpm > 0.97 && Math.abs(seen.throttle - truth.throttle) < 0.06 && seen.quat.angleTo(truth.quat) < 0.05);
    assert.equal(a.session.corrections, 0);
    const gone = duo.sim.world.vehicles.get(a.me.id)!.modules;
    gone[0].hp = 0;
    duo.run(700);
    assert.equal(b.sees(a)?.modules[0]?.hp, 0, 'the second screen keeps a rotor that is gone');
  } finally { duo.close(); }
});
