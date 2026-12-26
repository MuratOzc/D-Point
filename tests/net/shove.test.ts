import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import type { MapProp } from '../../src/world/types.ts';
import type { GameMap } from '../helpers/maps.ts';
import { openMap } from '../../server/maps.ts';
import { heftOf } from '../../src/world/props/heft.ts';
import { Duo, type Seat } from '../helpers/duo.ts';

const across = (p: MapProp) => p.yaw + (p.half[2] >= p.half[0] ? Math.PI / 2 : 0);
const level = (m: GameMap, x: number, z: number, r: number) => Math.max(...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => Math.abs(m.height(x + Math.sin(k * 0.785) * r, z + Math.cos(k * 0.785) * r) - m.height(x, z))));
const inSight = (m: GameMap, p: MapProp) => {
  const to = across(p), x = p.x - Math.sin(to) * 20, z = p.z - Math.cos(to) * 20, from = new Vector3(x, m.height(x, z) + 2.4, z), dir = new Vector3(p.x, p.y + p.half[1], p.z).sub(from).normalize();
  return Math.abs(m.height(x, z) - p.y) < 0.5 && m.raycastProps(from, dir, 30, new Set())?.prop === p && m.raycastTerrain(from, dir, 19) < 0;
};
function lonely(m: GameMap, kind: MapProp['kind'], r: number, fits: (p: MapProp) => boolean) {
  const score = (p: MapProp) => 3 * m.queryProps(p.x, p.z, r, []).filter((q) => q !== p && q.solid).length + level(m, p.x, p.z, r);
  return m.props.filter((p) => p.kind === kind && fits(p)).map((p) => ({ p, n: score(p) })).sort((x, y) => x.n - y.n)[0].p;
}

for (const ping of [40, 120]) test(`with ${ping} ms a driver pushes a wreck smoothly, and everybody has it in the same place afterwards`, async () => {
  const maps = [await openMap('valley'), await openMap('valley')], hulk = lonely(maps[0], 'hulk', 17, (p) => maps[0].surface(p.x, p.z) === 'grass'), crate = lonely(maps[0], 'crate', 24, (p) => inSight(maps[0], p));
  const duo = await Duo.open(ping, ['Alpha', 'Bravo'], 'modern', {}, maps), [a, b] = duo.seats as [Seat, Seat], real = duo.sim.map.props;
  duo.jitterMs = 10;
  try {
    const yaw = across(hulk), s = Math.sin(yaw), c = Math.cos(yaw), x0 = hulk.x, z0 = hulk.z;
    duo.spawn(a, 'centauro', x0 - s * 12, z0 - c * 12, yaw);
    a.input.throttle = 1;
    let along = 0, back = 0, jump = 0, frame = duo.now, was = a.me.pos.clone();
    duo.run(6500, () => {
      if (duo.now - frame < 1000 / 60 - 0.01) return;
      const dt = (duo.now - frame) / 1000, at = (hulk.x - x0) * s + (hulk.z - z0) * c;
      frame = duo.now;
      back = Math.max(back, along - at);
      along = Math.max(along, at);
      jump = Math.max(jump, a.me.pos.distanceTo(was) - a.me.vel.length() * dt);
      was = a.me.pos.clone();
    });
    a.input.throttle = 0;
    duo.run(2500);
    assert.ok(along > 4, `pushed ${along.toFixed(1)} m`);
    assert.ok(back < 0.35, `it came back ${back.toFixed(2)} m on the driver's screen`);
    assert.ok(jump < 0.4, `the own hull jumped ${jump.toFixed(2)} m`);
    for (const p of [real[hulk.id], maps[1].props[hulk.id]]) for (const k of ['x', 'y', 'z', 'yaw'] as const) assert.ok(Math.abs(p[k] - hulk[k]) < 0.011, `${k}: ${p[k]} and ${hulk[k]}`);
    assert.ok(duo.truth(a).pos.distanceTo(a.me.pos) < 0.5);

    duo.clear();
    const to = across(crate);
    duo.spawn(b, 'm1a2', crate.x - Math.sin(to) * 20, crate.z - Math.cos(to) * 20, to);
    duo.spawn(a, 'centauro', crate.x + Math.cos(to) * 20, crate.z - Math.sin(to) * 20, to);
    const aim = () => { const p = b.me.pos; b.input.aim.set(crate.x - p.x, crate.y + crate.half[1] - p.y - 2.4, crate.z - p.z).normalize(); };
    aim();
    duo.run(2500, aim);
    a.events.length = 0;
    b.input.fireSecondary = true;
    const from = duo.now;
    let went = 0;
    duo.run(6000, () => { aim(); if (!went && b.session.world.destroyed.has(crate.id)) went = duo.now - from; });
    assert.ok(went > 0 && went < 4000, `a crate stood ${went} ms of machine gun fire`);
    assert.ok(duo.sim.world.destroyed.has(crate.id) && a.session.world.destroyed.has(crate.id));
    assert.ok(a.events.some((e) => e.t === 'impact' && Math.hypot(e.pos[0] - crate.x, e.pos[2] - crate.z) < 2), 'others see the bullets strike it');
    assert.equal(heftOf(crate), 0);
  } finally { duo.close(); }
});

for (const [ping, id] of [[120, 'centauro'], [120, 'm1a2'], [200, 'm1a2']] as const) test(`with ${ping} ms a wreck pushed again before the last answer is shown does not slide back: ${id}`, async () => {
  const maps = [await openMap('valley'), await openMap('valley')], hulk = maps[0].props.filter((p) => p.kind === 'hulk').sort((p, q) => Math.hypot(p.x + 373, p.z + 282) - Math.hypot(q.x + 373, q.z + 282))[0];
  const duo = await Duo.open(ping, ['Alpha', 'Bravo'], 'modern', {}, maps), [a] = duo.seats as [Seat, Seat], yaw = across(hulk), s = Math.sin(yaw), c = Math.cos(yaw), x0 = hulk.x, z0 = hulk.z;
  duo.jitterMs = 10;
  try {
    duo.spawn(a, id, x0 - s * 12, z0 - c * 12, yaw);
    a.input.throttle = 1;
    let along = 0, back = 0;
    duo.run(6500, () => {
      const at = (hulk.x - x0) * s + (hulk.z - z0) * c;
      back = Math.max(back, along - at);
      along = Math.max(along, at);
    });
    assert.ok(along > 4, `pushed ${along.toFixed(1)} m`);
    assert.ok(back < 0.35, `it came back ${back.toFixed(2)} m on the driver's screen`);
    assert.ok(!duo.sim.world.destroyed.has(hulk.id), 'it broke');
  } finally { duo.close(); }
});
