import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Duo, type Seat } from '../helpers/duo.ts';

test('flaps run at once for the pilot, everybody else sees them, and too much speed takes them off for all', async () => {
  const duo = await Duo.open(150), [a, b] = duo.seats as [Seat, Seat];
  duo.jitterMs = 20;
  try {
    for (const s of [a, b]) { const p = duo.sim.world.players.get(s.id)!; p.sp = 1e6; p.respawnAt = 0; }
    duo.run(400);
    assert.equal(a.session.spawn('p51d', { point: 'air' }), null);
    assert.equal(b.session.spawn('m18', { point: 1 }), null);
    duo.run(1500);
    a.input.throttle = 0.6;
    a.input.aim.set(0, 0.05, 1).applyQuaternion(a.me.quat).setY(0.05).normalize();
    a.session.act({ type: 'flaps' });
    duo.run(20);
    assert.equal(a.me.flapsSet, 1, 'the pilot waits for the server');
    duo.run(4000);
    const seen = b.sees(a)!, truth = duo.truth(a);
    for (const [who, v] of [['pilot', a.me], ['server', truth], ['other player', seen]] as const) assert.ok(v.flapsSet === 1 && Math.abs(v.flaps! - 0.2) < 0.02, `${who}: ${v.flapsSet}, ${v.flaps}`);
    a.input.brake = true;
    a.input.throttle = 0;
    for (let i = 0; i < 40 && a.me.vel.length() > 110; i++) duo.run(500);
    a.session.act({ type: 'flaps' });
    duo.run(5000);
    assert.ok(Math.abs(truth.flaps! - 0.4) < 0.02 && Math.abs(b.sees(a)!.flaps! - 0.4) < 0.02, `${truth.flaps} ${b.sees(a)!.flaps}`);
    a.input.brake = false;
    a.input.throttle = 1.1;
    a.input.aim.setY(-0.6).normalize();
    a.events.length = 0;
    for (let i = 0; i < 30 && a.me.flaps !== undefined; i++) duo.run(500);
    a.input.aim.setY(0.3).normalize();
    duo.run(700);
    assert.deepEqual([a.me.flaps, truth.flaps, b.sees(a)!.flaps], [undefined, undefined, undefined]);
    assert.equal(a.events.filter((e) => e.t === 'notice' && /torn off/.test(e.text)).length, 1);
    a.session.act({ type: 'flaps' });
    duo.run(400);
    assert.ok(a.events.some((e) => e.t === 'notice' && /flaps are gone/.test(e.text)) && a.me.flaps === undefined && a.me.alive);
    assert.equal(a.session.corrections, 0);
  } finally { duo.close(); }
});
