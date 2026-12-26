import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Vector3 } from 'three';
import type { GroundDef } from '../../src/core/types/vehicles.ts';
import type { VehicleId } from '../../src/core/types/ids.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { getDef } from '../../src/content/index.ts';
import { groundSpec } from '../../src/battle/ground/spec.ts';
import { neutralInput } from '../../src/battle/match/index.ts';
import { Duo, plan, strip, type Seat } from '../helpers/duo.ts';

const mass = (id: VehicleId) => (getDef(id) as GroundDef).massT;
const inside = (a: VehicleState, b: VehicleState) => {
  const s = groundSpec(getDef(a.defId) as GroundDef), o = groundSpec(getDef(b.defId) as GroundDef), back = b.quat.clone().invert(), p = a.pos.clone();
  let worst = 0;
  for (const end of [-1, 1]) for (const x of [-0.8, 0, 0.8]) {
    p.set(x * s.halfW, 1, end * s.halfL).applyQuaternion(a.quat).add(a.pos).sub(b.pos).applyQuaternion(back);
    worst = Math.max(worst, Math.min(o.halfW - Math.abs(p.x), o.halfL - Math.abs(p.z)));
  }
  return worst;
};
type How = 'head-on' | 'side' | 'behind';
interface Case { a: VehicleId; b: VehicleId; how: How; off?: number; }
const CASES: Case[] = [
  { a: 't34_85', b: 't34_85', how: 'head-on' }, { a: 'tiger1', b: 'm18', how: 'head-on' }, { a: 't34_85', b: 'tiger1', how: 'head-on', off: 1.6 },
  { a: 'tiger1', b: 't34_85', how: 'side' }, { a: 'm18', b: 'tiger1', how: 'side' }, { a: 't34_85', b: 'm18', how: 'behind' },
];

for (const [ping, jitter] of [[30, 6], [80, 12], [150, 25]] as const) {
  test(`with ${ping} ms two drivers who ram each other feel one blow, shared by mass, and see the same`, async () => {
    const duo = await Duo.open(ping), [a, b] = duo.seats as [Seat, Seat], at = strip(duo.map), s = Math.sin(at.yaw), c = Math.cos(at.yaw), along = (v: Vector3) => v.x * s + v.z * c;
    duo.jitterMs = jitter;
    try {
      for (const { a: da, b: db, how, off = 0 } of CASES) {
        duo.team(a, 'blue');
        duo.team(b, 'blue');
        const still = how !== 'head-on', far = still ? 0 : 34;
        duo.spawn(a, da, at.x - s * 34, at.z - c * 34, at.yaw);
        duo.spawn(b, db, at.x + s * far + c * off, at.z + c * far - s * off, how === 'side' ? at.yaw + Math.PI / 2 : how === 'behind' ? at.yaw : at.yaw + Math.PI);
        a.input.throttle = 1;
        b.input.throttle = still ? 0 : 1;
        const who = `${ping} ms, ${da} into ${db} ${how}`, was = [a, b].map((x) => ({ own: x.me.pos.clone(), other: x.sees(x === a ? b : a)!.pos.clone() }));
        let before: [number, number] = [0, 0], hit = -1, after = null as [number, number] | null, back = 0, apart = 0, later = 0, deep = 0, jump = 0, frame = duo.now, high = 0;
        duo.run(9000, () => {
          if (duo.now - frame < 1000 / 60 - 0.01) return;
          const dt = (duo.now - frame) / 1000, A = a.me, B = b.me, gap = Math.hypot(A.pos.x - B.pos.x, A.pos.z - B.pos.z), v: [number, number] = [along(A.vel), along(B.vel)];
          frame = duo.now;
          if (hit < 0 && gap < 12 && Math.max(Math.abs(v[0] - before[0]), Math.abs(v[1] - before[1])) > 0.7) hit = duo.now;
          if (hit < 0) before = v;
          for (const [i, x] of [a, b].entries()) {
            const o = x.sees(x === a ? b : a)!, w = was[i];
            jump = Math.max(jump, x.me.pos.distanceTo(w.own) - x.me.vel.length() * dt, o.pos.distanceTo(w.other) - Math.max(o.vel.length(), 1) * dt);
            w.own.copy(x.me.pos);
            w.other.copy(o.pos);
            if (hit < 0) continue;
            deep = Math.max(deep, inside(x.me, o), inside(o, x.me));
            const off = o.pos.distanceTo((x === a ? B : A).pos);
            apart = Math.max(apart, off);
            if (duo.now - hit > 600) later = Math.max(later, off);
          }
          if (hit < 0) return;
          high = Math.max(high, A.vel.y, B.vel.y);
          if (!after && duo.now - hit > 180) after = v;
          if (duo.now - hit < 1200) back = Math.max(back, -v[0], still ? -v[1] : 0);
          if (duo.now - hit > 2500) a.input.throttle = b.input.throttle = 0;
        });
        a.input.throttle = b.input.throttle = 0;
        assert.ok(after, `${who}: they never met`);
        const shared = (mass(da) * before[0] + mass(db) * before[1]) / (mass(da) + mass(db));
        const told = `${who}: ${before.map((x) => x.toFixed(1))} to ${after.map((x) => x.toFixed(1))} m/s, by mass ${shared.toFixed(1)}; back ${back.toFixed(1)}, apart ${apart.toFixed(2)}, later ${later.toFixed(2)}, inside ${deep.toFixed(2)}, jump ${jump.toFixed(2)}, up ${high.toFixed(1)}`;
        if (process.env.TELL) console.log(told);
        assert.ok(hit > 0 && Math.max(...before.map(Math.abs)) > 4, `no blow, ${told}`);
        if (!off) for (const v of after) assert.ok(Math.abs(v - shared) < 1.3, told);
        assert.ok(back < Math.max(0.9, 0.9 - shared), `thrown back, ${told}`);
        assert.ok(apart < 0.4 && later < 0.3 && deep < 0.2 && jump < 0.2 && high < 1.5, told);
        duo.clear();
      }
    } finally { duo.close(); }
  });
}

for (const ping of [30, 150]) test(`with ${ping} ms a bot answers a blow as another driver would`, async () => {
  const duo = await Duo.open(ping, ['Alpha']), [a] = duo.seats as [Seat], at = strip(duo.map), s = Math.sin(at.yaw), c = Math.cos(at.yaw), along = (v: Vector3) => v.x * s + v.z * c, w = duo.sim.world;
  duo.jitterMs = ping / 8;
  try {
    duo.team(a, 'blue');
    const p = duo.sim.addPlayer('bot', 'Bot', true, 'blue'), input = neutralInput();
    duo.sim.setInput('bot', input);
    for (const phase of [0, 11, 22]) for (const [da, db, oncoming] of [['t34_85', 't34_85', true], ['m18', 'tiger1', true], ['tiger1', 'm18', false]] as const) {
      duo.run(phase);
      duo.spawn(a, da, at.x - s * 34, at.z - c * 34, at.yaw);
      p.sp = 1e6;
      p.respawnAt = 0;
      assert.equal(duo.sim.spawn('bot', db, { point: 0 }), null);
      const bot = w.vehicles.get(p.vehicleId!)!, far = oncoming ? 34 : 0;
      bot.pos.set(at.x + s * far, duo.map.height(at.x + s * far, at.z + c * far), at.z + c * far);
      bot.quat.setFromAxisAngle(bot.pos.clone().set(0, 1, 0), at.yaw + (oncoming ? Math.PI : Math.PI / 2));
      bot.vel.set(0, 0, 0);
      duo.run(700);
      a.input.throttle = 1;
      input.throttle = oncoming ? 1 : 0;
      let before: [number, number] = [0, 0], hit = -1, after = null as [number, number] | null, apart = 0, later = 0, deep = 0;
      duo.run(11000, () => {
        const v: [number, number] = [along(a.me.vel), along(bot.vel)], near = Math.hypot(a.me.pos.x - bot.pos.x, a.me.pos.z - bot.pos.z) < 12;
        if (hit < 0 && near && Math.max(Math.abs(v[0] - before[0]), Math.abs(v[1] - before[1])) > 0.7) hit = duo.now;
        if (hit < 0) { before = v; return; }
        const seen = a.session.world.vehicles.get(bot.id)!, off = seen.pos.distanceTo(bot.pos);
        apart = Math.max(apart, off);
        deep = Math.max(deep, inside(a.me, seen));
        if (duo.now - hit > 600) later = Math.max(later, off);
        if (!after && duo.now - hit > 180) after = v;
        if (duo.now - hit > 2500) a.input.throttle = input.throttle = 0;
      });
      a.input.throttle = input.throttle = 0;
      assert.ok(after, 'they never met');
      const shared = (mass(da) * before[0] + mass(db) * before[1]) / (mass(da) + mass(db)), told = `${ping} ms, ${da} into bot ${db}: ${before.map((x) => x.toFixed(1))} to ${after.map((x) => x.toFixed(1))} m/s, by mass ${shared.toFixed(1)}; apart ${apart.toFixed(2)}, later ${later.toFixed(2)}, inside ${deep.toFixed(2)}`;
      if (process.env.TELL) console.log(told);
      for (const v of after) assert.ok(Math.abs(v - shared) < 1.3, told);
      assert.ok(apart < 1.2 && later < 0.5 && deep < 0.35, told);
      duo.clear();
    }
  } finally { duo.close(); }
});

test('neither a frozen picture nor a server that loses time lets two drivers hit thin air', async () => {
  const duo = await Duo.open(30), [a, b] = duo.seats as [Seat, Seat], at = strip(duo.map), s = Math.sin(at.yaw), c = Math.cos(at.yaw);
  duo.jitterMs = 6;
  const every = (step: number, from: number, to: number, t: number) => t >= from && t < to && (t - from) % step === 0;
  const stalls: [string, (t: number) => void][] = [
    ['one picture stands 300 ms again and again', (t) => { if (every(400, 0, 7600, t)) a.frozenUntil = duo.now + 300; }],
    ['one picture stands 900 ms', (t) => { if (t === 5000) a.frozenUntil = duo.now + 900; }],
    ['the server stands five times 700 ms', (t) => { if (every(750, 1000, 4600, t)) duo.starvedUntil = duo.now + 700; }],
  ];
  try {
    for (const [name, stall] of stalls) {
      duo.team(a, 'blue');
      duo.team(b, 'blue');
      duo.spawn(a, 't34_85', at.x - s * 34, at.z - c * 34, at.yaw);
      duo.spawn(b, 't34_85', at.x + s * 34, at.z + c * 34, at.yaw + Math.PI);
      a.input.throttle = b.input.throttle = 1;
      const long = 2 * groundSpec(getDef('t34_85') as GroundDef).halfL, was = [0, 0];
      let gap = 0, hit = -1, apart = 0, later = 0;
      for (let t = 0; t < 10_000; t += 50) {
        stall(t);
        duo.run(50, () => {
          if (duo.now < Math.max(a.frozenUntil, b.frozenUntil)) return;
          const now = a.me.pos.distanceTo(b.me.pos), v = [plan(a.me.vel), plan(b.me.vel)];
          if (hit < 0 && now < 14 && v.some((x, i) => was[i] - x > 0.7)) { hit = duo.now; gap = now - long; }
          if (hit < 0) { was[0] = v[0]; was[1] = v[1]; return; }
          const off = Math.max(a.sees(b)!.pos.distanceTo(b.me.pos), b.sees(a)!.pos.distanceTo(a.me.pos));
          apart = Math.max(apart, off);
          if (duo.now - hit > 600) later = Math.max(later, off);
        });
        if (hit > 0 && duo.now - hit > 2500) a.input.throttle = b.input.throttle = 0;
      }
      const told = `${name}: ${was.map((x) => x.toFixed(1))} m/s, ${gap.toFixed(2)} m between the hulls at the blow, screens ${apart.toFixed(2)} m apart, later ${later.toFixed(2)}`;
      if (process.env.TELL) console.log(told);
      assert.ok(hit > 0 && Math.min(...was) > 4, told);
      assert.ok(gap < 0.6 && apart < 0.5 && later < 0.3, told);
      a.input.throttle = b.input.throttle = 0;
      duo.clear();
      duo.run(4000);
    }
  } finally { duo.close(); }
});
