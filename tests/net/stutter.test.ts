import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { Duo, strip } from '../helpers/duo.ts';

for (const ms of [150, 300]) test(`a pilot whose picture freezes for ${ms} ms flies on without a jump on the other screen`, async () => {
  const d = await Duo.open(60);
  try {
    const [a, b] = d.seats as [Duo['seats'][0], Duo['seats'][0]], w = d.sim.world, p = w.players.get(b.id)!;
    p.sp = 1e6;
    assert.equal(d.sim.spawn(b.id, 'p51d', { point: 'air' }), null);
    d.run(1500, () => { if (p.vehicleId !== null && b.session.world.vehicles.has(p.vehicleId)) { const { x, y, z } = b.me.vel; b.input.aim.set(x, y, z).normalize(); b.input.throttle = 0.8; } });
    const update = b.session.update.bind(b.session), from = d.now;
    let drawn = d.now;
    b.session.update = () => { if ((d.now - from) % 1500 < ms) return; update(Math.min(0.5, (d.now - drawn) / 1000)); drawn = d.now; };
    let last: { r: number; p: Vector3 } | null = null, at = -1, worst = 0, frames = 0;
    d.run(6000, () => {
      if (a.frameAt === at) return;
      at = a.frameAt;
      const v = a.sees(b)!, r = a.session.world.time;
      if (last) { worst = Math.max(worst, v.pos.clone().sub(last.p).addScaledVector(v.vel, last.r - r).length()); frames++; }
      last = { r, p: v.pos.clone() };
    });
    assert.ok(frames > 300 && w.vehicles.get(p.vehicleId!)!.vel.length() > 80);
    assert.equal(b.session.corrections, 0);
    assert.ok(worst < 2.5, `${worst.toFixed(2)} m off its own speed in one frame`);
  } finally { d.close(); }
});
test('an aircraft flies on without a jump while the server keeps losing a tenth of a second', async () => {
  const d = await Duo.open(60);
  try {
    const [a, b] = d.seats as [Duo['seats'][0], Duo['seats'][0]], w = d.sim.world, p = w.players.get(b.id)!, room = d.runner.room, tick = room.tick.bind(room);
    p.sp = 1e6;
    assert.equal(d.sim.spawn(b.id, 'p51d', { point: 'air' }), null);
    d.run(1500, () => { if (p.vehicleId !== null && b.session.world.vehicles.has(p.vehicleId)) { const { x, y, z } = b.me.vel; b.input.aim.set(x, y, z).normalize(); b.input.throttle = 0.8; } });
    let n = 0, last: { r: number; p: Vector3 } | null = null, at = -1, worst = 0;
    room.tick = (due) => { if (n++ % 160 >= 6) tick(due); };
    d.run(12_000, () => {
      if (a.frameAt === at) return;
      at = a.frameAt;
      const v = a.sees(b)!, r = a.session.clock.render;
      if (last) worst = Math.max(worst, v.pos.clone().sub(last.p).addScaledVector(v.vel, last.r - r).length());
      last = { r, p: v.pos.clone() };
    });
    assert.equal(b.session.corrections, 0);
    assert.ok(worst < 2.5, `${worst.toFixed(2)} m off its own speed in one frame`);
  } finally { d.close(); }
});
test('at 6 to 25 uneven pictures a second the own tank still moves by its speed, and the other screen sees nothing of it', async () => {
  const d = await Duo.open(20);
  try {
    const [a, b] = d.seats as [Duo['seats'][0], Duo['seats'][0]], at = strip(d.map);
    d.spawn(b, 'm18', at.x, at.z, at.yaw);
    b.input.throttle = 1;
    d.run(2500);
    const update = b.session.update.bind(b.session);
    let seed = 5, next = d.now, drawn = d.now, last: { t: number; p: Vector3; v: Vector3 } | null = null, seen: { r: number; p: Vector3 } | null = null, frame = -1, own = 0, other = 0, n = 0;
    b.session.update = () => {
      if (d.now < next) return;
      update((d.now - drawn) / 1000);
      drawn = d.now;
      seed = (seed * 48271) % 2147483647;
      next = d.now + 40 + 120 * (seed / 2147483647);
      const p = b.me.pos.clone(), v = b.me.vel.clone();
      if (last) { own = Math.max(own, p.clone().sub(last.p).addScaledVector(v.clone().add(last.v), (last.t - d.now) / 2000).length()); n++; }
      last = { t: d.now, p, v };
    };
    d.run(7000, () => {
      if (a.frameAt === frame) return;
      frame = a.frameAt;
      const v = a.sees(b)!, r = a.session.clock.render;
      if (seen) other = Math.max(other, v.pos.clone().sub(seen.p).addScaledVector(v.vel, seen.r - r).length());
      seen = { r, p: v.pos.clone() };
    });
    assert.ok(n > 40 && b.me.vel.length() > 5);
    assert.ok(own < 0.15, `${(own * 100).toFixed(0)} cm uneven on the own screen`);
    assert.ok(other < 0.1, `${(other * 100).toFixed(0)} cm on the other`);
  } finally { d.close(); }
});
test('with 80 ms and an uneven line the other tank is where it belongs and moves evenly', async () => {
  const d = await Duo.open(80);
  d.jitterMs = 20;
  try {
    const [a, b] = d.seats as [Duo['seats'][0], Duo['seats'][0]], at = strip(d.map), jerks: number[] = [], start = new Vector3();
    d.spawn(b, 't34_85', at.x, at.z, at.yaw);
    start.copy(b.me.pos);
    const put = b.session.corrections;
    b.input.throttle = 1;
    b.input.steer = 0.3;
    d.run(4000);
    assert.ok(b.me.pos.distanceTo(start) > 5, 'the local vehicle drives');
    let last: { t: number; p: Vector3; v: Vector3 } | null = null, frame = -1, off = 0;
    d.run(4000, () => {
      if (a.frameAt === frame) return;
      frame = a.frameAt;
      const v = a.sees(b)!, t = a.session.clock.render, h = last ? t - last.t : 0;
      off = Math.max(off, v.pos.distanceTo(b.me.pos) - b.me.vel.length() * 0.4);
      if (last && h > 1e-3) jerks.push(v.pos.distanceTo(last.p.addScaledVector(last.v.add(v.vel), h / 2)));
      last = { t, p: v.pos.clone(), v: v.vel.clone() };
    });
    jerks.sort((x, y) => x - y);
    const p95 = jerks[Math.floor(jerks.length * 0.95)];
    assert.ok(jerks.length > 200 && b.me.vel.length() > 1, `${jerks.length} pictures at ${b.me.vel.length().toFixed(1)} m/s`);
    assert.ok(off < 0.3, `${off.toFixed(2)} m farther off than the line explains`);
    assert.ok(p95 < 0.04, `the other tank moves unevenly: ${(p95 * 100).toFixed(1)} cm per frame`);
    assert.equal(b.session.corrections, put);
  } finally { d.close(); }
});
