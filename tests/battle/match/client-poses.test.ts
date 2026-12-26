import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import type { GroundDef } from '../../../src/core/types/vehicles.ts';
import type { VehicleState } from '../../../src/core/types/state.ts';
import { getDef } from '../../../src/content/index.ts';
import { TICK } from '../../../src/battle/match/index.ts';
import { launch } from '../../../src/battle/match/shells.ts';
import { core, duel, field, of, run, total } from '../../helpers/match-range.ts';

test('client poses are accepted when plausible and refused when not', () => {
  const { sim } = duel('ww2', { externalMovement: true }), v = field(sim, 'b', 't34_85', 0, 300, 0);
  run(sim, 0.5);
  const at = { pos: v.pos.clone(), quat: v.quat.clone(), vel: new Vector3(0, 0, 10) };
  for (let i = 0; i < 60; i++) {
    at.pos.z += 10 * TICK;
    assert.equal(sim.applyPose('b', at), true);
    run(sim, TICK);
  }
  assert.ok(Math.abs(v.pos.z - at.pos.z) < 1e-6, 'the server does not move it as well');
  assert.equal(sim.applyPose('b', { ...at, pos: at.pos.clone().setX(200) }), false);
  assert.equal(sim.applyPose('b', { ...at, vel: new Vector3(0, 0, 90) }), false);
  assert.equal(sim.applyPose('b', { ...at, pos: new Vector3(NaN, 0, 0) }), false);
  assert.equal(sim.applyPose('b', { ...at, pos: at.pos.clone().setY(60) }), false);
  const p = v.pos.clone(), from = p.z;
  for (let i = 0; i < 300; i++) {
    p.z += 1;
    if (!sim.applyPose('b', { ...at, pos: p.clone() })) p.copy(v.pos);
    run(sim, TICK);
  }
  assert.ok(v.pos.z - from < 5 * 30, `speed hack gained ${v.pos.z - from} m in 5 s`);
});

test('a claimed crash has to look like one, but a client that insists is let go', () => {
  const { sim, map } = duel('ww2', { externalMovement: true }), tank = field(sim, 'b', 't34_85', 0, 300, 0), plane = field(sim, 'r', 'p51d', 0, 0, 0, 900);
  const report = (id: string, v: VehicleState, fate: 'crash' | 'breakup' | 'drowned') => sim.applyPose(id, { pos: v.pos.clone(), quat: v.quat.clone(), vel: v.vel.clone(), fate });
  assert.equal(report('b', tank, 'drowned'), false, 'dry land');
  assert.equal(report('b', tank, 'crash'), false);
  assert.equal(report('r', plane, 'crash'), false, '900 m up');
  assert.equal(report('r', plane, 'breakup'), false, 'slow and level');
  assert.ok(tank.alive && plane.alive);
  assert.equal(report('r', plane, 'crash'), false);
  assert.equal(report('r', plane, 'crash'), true, 'fourth time within seconds');
  assert.equal(plane.deathCause, 'crash');
  (map as { waterLevel: number }).waterLevel = 3;
  assert.equal(report('b', tank, 'drowned'), true);
  assert.equal(tank.deathCause, 'drowned');
  sim.world.players.get('r')!.respawnAt = 0;
  const low = field(sim, 'r', 'p51d', 0, 0, 0, 6);
  assert.equal(report('r', low, 'crash'), true, 'at once near the ground');
});

test('a stalled but honest client is not put back, and stalling is no speed hack', () => {
  const play = (speed: number, stall: number): { refused: number; gained: number } => {
    const { sim } = duel('ww2', { externalMovement: true }), v = field(sim, 'b', 'm18', 0, -900, 0), p = v.pos.clone(), held: Vector3[] = [], from = p.z;
    let refused = 0;
    run(sim, 12, (t) => {
      p.z += speed * TICK;
      held.push(p.clone());
      if (t % 3 < stall) return;
      for (const pos of held.splice(0)) if (!sim.applyPose('b', { pos, quat: v.quat.clone(), vel: new Vector3(0, 0, Math.min(speed, 20)) })) { refused++; p.copy(v.pos); held.length = 0; break; }
    });
    return { refused, gained: v.pos.z - from };
  };
  assert.deepEqual(play(18, 0).refused + play(18, 1.5).refused, 0);
  const top = (getDef('m18') as GroundDef).topKmh / 3.6, cheat = play(80, 1.5);
  assert.ok(cheat.refused > 0 && cheat.gained < 12 * top * 2.4, `gained ${cheat.gained.toFixed(0)} m in 12 s`);
});

test('online tanks hurt each other when they ram, not when they touch', () => {
  const meet = (speed: number) => {
    const { sim } = duel('ww2', { externalMovement: true }), a = field(sim, 'b', 'tiger1', 0, 0, 0), b = field(sim, 'r', 't34_85', 0, 22, Math.PI);
    const gap = (getDef('tiger1').dims[2] + getDef('t34_85').dims[2]) / 2 + 0.2, hp = (v: VehicleState) => total(v.modules.map((m) => m.hp)) + total(v.crew.map((c) => c.hp)), before = hp(b);
    let bounced = false;
    const seen = run(sim, 6, () => {
      const room = b.pos.z - a.pos.z - gap;
      bounced ||= room < speed * TICK;
      const vel = new Vector3(0, 0, bounced ? -0.5 : speed);
      sim.applyPose('b', { pos: a.pos.clone().addScaledVector(vel, bounced ? 0 : TICK), quat: a.quat.clone(), vel, grounded: true });
      sim.applyPose('r', { pos: b.pos.clone(), quat: b.quat.clone(), vel: new Vector3(), grounded: true });
    });
    assert.ok(bounced);
    return { track: before - hp(b), seen };
  };
  assert.ok(meet(10).track > 1, 'a Tiger at 36 km/h');
  assert.equal(meet(3).track, 0);
});

test('an aircraft inside a hangar crashed, whatever its client says', () => {
  const { sim, map } = duel('ww2', { externalMovement: true }), plane = field(sim, 'b', 'p51d', 0, 0, 0, 5);
  map.add('house', 0, 40, [12, 8, 12], 50);
  run(sim, 2, () => { if (plane.alive) sim.applyPose('b', { pos: plane.pos.clone().add(new Vector3(0, 0, 100 * TICK)), quat: plane.quat.clone(), vel: new Vector3(0, 0, 100) }); });
  assert.equal(plane.deathCause, 'crash');
});

test('lag compensation tests shells against where the shooter saw the target', () => {
  const hits = (ping: number) => {
    const { sim } = duel('ww2', { externalMovement: true }), a = field(sim, 'b', 'tiger1', 0, 0, 0), b = field(sim, 'r', 't34_85', -40, 60, Math.PI / 2);
    sim.setPing('b', ping);
    b.vel.set(14, 0, 0);
    const at = { pos: b.pos.clone(), quat: b.quat.clone(), vel: b.vel.clone() }, by = { playerId: 'b', vehicleId: a.id, name: 'Blue', team: 'blue', defId: a.defId, weapon: 'x' } as const;
    let fired = false;
    const ev = run(sim, 4, () => {
      at.pos.x += 14 * TICK;
      sim.applyPose('r', at);
      if (fired || b.pos.x < 4.6) return;
      fired = true;
      launch(core(sim), { shell: getDef('tiger1').weapons[0].ammo[0].shell, by, pos: new Vector3(0, 1, 2), vel: new Vector3(0, 0, 770), advance: 0, rewind: ping / 1000 });
    });
    assert.ok(fired);
    return of(ev, 'hit').length;
  };
  assert.equal(hits(0), 0, 'the hull has already gone past');
  assert.ok(hits(300) > 0, 'but 300 ms ago it was in the way');
});

test('a fast aircraft whose poses come every other tick has no gaps', () => {
  let struck = 0;
  for (let k = 0; k < 24; k++) {
    const { sim } = duel('ww2', { externalMovement: true }), a = field(sim, 'b', 'tiger1', 0, 0, 0), b = field(sim, 'r', 'p51d', -200, 400, Math.PI / 2, 300), speed = 180, ap = getDef('tiger1').weapons[0].ammo[0].shell;
    sim.setPing('r', 60);
    b.vel.set(speed, 0, 0);
    const at = { pos: b.pos.clone(), quat: b.quat.clone(), vel: b.vel.clone() };
    let tick = 0, fired = false;
    const ev = run(sim, 2.2, () => {
      at.pos.x += speed * TICK;
      if (tick++ % 2 === 0) sim.applyPose('r', at);
      if (tick < 40 + k || fired) return;
      fired = true;
      const vel = new Vector3(0, 0, 770), t = 100 / 770;
      launch(core(sim), { shell: { ...ap, drag: 0 }, by: { playerId: 'b', vehicleId: a.id, name: 'Blue', team: 'blue', defId: a.defId, weapon: 'x' }, pos: new Vector3(at.pos.x + speed * t + 3, 300 + 4.9 * t * t, 300), vel, advance: 0 });
    });
    if (of(ev, 'hit').length) struck++;
  }
  assert.equal(struck, 24);
});
