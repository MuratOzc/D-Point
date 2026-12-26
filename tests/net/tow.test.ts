import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GroundDef } from '../../src/core/types/vehicles.ts';
import type { Tow, VehicleState } from '../../src/core/types/state.ts';
import type { VehicleId } from '../../src/core/types/ids.ts';
import { getDef } from '../../src/content/index.ts';
import { stretchOf, towedBy } from '../../src/battle/ground/tow.ts';
import { Duo, plan, strip, type Seat } from '../helpers/duo.ts';

const long = (id: VehicleId) => (getDef(id) as GroundDef).dims[2];
const yawOf = (v: VehicleState) => Math.atan2(2 * (v.quat.x * v.quat.z + v.quat.w * v.quat.y), 1 - 2 * (v.quat.x ** 2 + v.quat.y ** 2));
interface Case { a: VehicleId; b: VehicleId; turned: number; what: 'alive' | 'helps' | 'wreck'; }
const CASES: Case[] = [{ a: 't34_85', b: 't34_85', turned: 0, what: 'alive' }, { a: 't34_85', b: 'tiger1', turned: 0, what: 'helps' }, { a: 'tiger1', b: 'm18', turned: Math.PI / 2, what: 'alive' }, { a: 't34_85', b: 'tiger1', turned: 0, what: 'wreck' }];

for (const [ping, jitter] of [[30, 6], [80, 12], [150, 25]] as const) {
  test(`with ${ping} ms one player tows another without a jerk, and both see the same`, async () => {
    const duo = await Duo.open(ping), [a, b] = duo.seats as [Seat, Seat], at = strip(duo.map), s = Math.sin(at.yaw), c = Math.cos(at.yaw);
    duo.jitterMs = jitter;
    try {
      for (const { a: da, b: db, turned, what } of CASES) {
        duo.team(a, 'blue');
        duo.team(b, 'blue');
        const gap = (long(da) + long(db)) / 2 + 4;
        duo.spawn(a, da, at.x - s * 20, at.z - c * 20, at.yaw);
        duo.spawn(b, db, at.x - s * (20 + gap), at.z - c * (20 + gap), at.yaw + turned);
        if (what === 'wreck') { duo.sim.destroy(duo.truth(b).id, 'crew'); duo.run(400); }
        const other = what === 'wreck' ? [...duo.sim.world.vehicles.values()].find((v) => !v.alive)! : null, seen = (x: Seat) => (x === a ? a.session.world.vehicles.get(other?.id ?? b.me.id)! : b.session.world.vehicles.get(a.me.id)!);
        a.events.length = b.events.length = 0;
        a.session.act({ type: 'tow' });
        duo.run(400 + ping);
        const who = `${ping} ms, ${da} tows ${db} ${what}`, tow = a.me.tow as Tow | null;
        assert.ok(tow && duo.truth(a).tow, `${who}: not hooked on, ${a.events.map((e) => (e.t === 'notice' ? e.text : '')).join()}`);
        if (!other) {
          assert.equal(towedBy(b.session.world, b.me)?.id, a.me.id, `${who}: the pulled one does not know`);
          assert.ok(b.events.some((e) => e.t === 'notice' && e.text.includes('Alpha')), `${who}: nobody told him`);
        }
        const from = seen(a).pos.clone(), sides = other ? [a] : [a, b], was = sides.map((x) => ({ own: x.me.pos.clone(), other: seen(x).pos.clone(), mv: x.me.vel.clone(), t: 0 }));
        let apart = 0, jump = 0, jerk = 0, most = 0, high = 0, frame = duo.now, twist = 0;
        const start = duo.now;
        a.input.throttle = 1;
        if (what === 'helps') b.input.throttle = 1;
        duo.run(9000, () => {
          if (duo.now - frame < 1000 / 60 - 0.01) return;
          const dt = (duo.now - frame) / 1000;
          frame = duo.now;
          for (const [i, x] of sides.entries()) {
            const w = was[i], o = seen(x);
            jump = Math.max(jump, x.me.pos.distanceTo(w.own) - x.me.vel.length() * dt, o.pos.distanceTo(w.other) - o.vel.length() * dt);
            jerk = Math.max(jerk, w.mv.distanceTo(x.me.vel) / dt);
            w.own.copy(x.me.pos); w.other.copy(o.pos); w.mv.copy(x.me.vel);
            apart = Math.max(apart, o.pos.distanceTo(other ? other.pos : (x === a ? b : a).me.pos));
            if (duo.now - start > 1500) most = Math.max(most, x === a ? stretchOf(x.me, o, tow) : stretchOf(o, x.me, tow));
            high = Math.max(high, Math.abs(x.me.vel.y));
          }
          if (duo.now - start > 6500) { a.input.throttle = b.input.throttle = 0; a.input.brake = true; }
        });
        twist = Math.abs(yawOf(other ?? b.me) - at.yaw) % (2 * Math.PI);
        const went = from.distanceTo(seen(a).pos), told = `${who}: ${went.toFixed(1)} m, apart ${apart.toFixed(2)}, jump ${jump.toFixed(2)}, jerk ${jerk.toFixed(1)} m/s², stretch ${most.toFixed(2)}, up ${high.toFixed(1)}, turned ${twist.toFixed(1)}, fixes ${a.session.corrections}/${b.session.corrections}, end ${plan(a.me.vel).toFixed(2)}`;
        if (process.env.TELL) console.log(told);
        assert.ok(a.me.tow, `${told}: the cable is gone, ${a.events.map((e) => (e.t === 'notice' ? e.text : '')).join()}`);
        a.input.brake = false;
        assert.ok(went > 5, told);
        assert.ok(apart < 0.6 && jump < 0.15 && jerk < 14 && most < 1 && high < 1, told);
        (what === 'helps' ? b : a).session.act({ type: 'tow' });
        duo.run(400 + ping);
        assert.ok(!a.me.tow && !duo.truth(a).tow && (other || !towedBy(b.session.world, b.me)), `${who}: does not let go`);
        duo.clear();
      }
    } finally { duo.close(); }
  });
}
