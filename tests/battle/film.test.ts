import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Quaternion, Vector3 } from 'three';
import type { SimEvent } from '../../src/core/types/events.ts';
import type { V3 } from '../../src/core/types/ids.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { getDef } from '../../src/content/index.ts';
import { ShellTable, packEvent } from '../../src/net/protocol.ts';
import { flightTime } from '../../src/battle/ballistics.ts';
import type { MatchSim } from '../../src/battle/match/index.ts';
import { explode } from '../../src/battle/match/blast.ts';
import type { Blame } from '../../src/battle/match/core.ts';
import { killVehicle } from '../../src/battle/match/kill.ts';
import { launch } from '../../src/battle/match/shells.ts';
import { aimAt, core, duel, field, inputOf, make, of, run, vehicleOf } from '../helpers/match-range.ts';

const films = (ev: SimEvent[]) => of(ev, 'film');
const only = (ev: SimEvent[], to: string) => {
  const all = films(ev);
  assert.deepEqual(all.map((e) => e.to), [to]);
  return all[0].film;
};
const far = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const place = (p: Vector3): V3 => [p.x, p.y, p.z];
const blame = (v: VehicleState, weapon = 'x'): Blame => ({ playerId: v.playerId, vehicleId: v.id, name: v.name, team: v.team, defId: v.defId, weapon });
const rtOf = (sim: MatchSim, id: string) => core(sim).vehs.get(vehicleOf(sim, id).id)!;

test('who is shot learns from where, by whom and along which way, and only that', () => {
  const { sim } = duel('ww2'), a = field(sim, 'b', 'panther_g', 0, 300, Math.PI), b = field(sim, 'r', 't34_85', 0, 0, Math.PI / 2);
  inputOf(sim, 'b').fire = true;
  const muzzle: V3[] = [], stood: { pos: V3; yaw: number }[] = [];
  const ev = run(sim, 60, (_t, last) => {
    aimAt(sim, a, new Vector3(0, 1.1, 0), 0.002);
    for (const s of of(last, 'shot')) { muzzle.push(s.pos); stood.push({ pos: place(a.pos), yaw: a.turretYaw }); }
    return !b.alive;
  });
  const f = only(ev, 'r'), last = f.path.at(-1)!;
  assert.deepEqual([f.why, f.by.name, f.by.team, f.by.def, f.lateS], ['shot', 'Blue', 'blue', 'panther_g', 0]);
  assert.equal(films(ev)[0]!.shell?.id, getDef('panther_g').weapons[0]!.ammo[0]!.shell.id);
  assert.ok(far(f.path[0]!.slice(1), muzzle.at(-1)!) < 1, 'starts at the muzzle');
  assert.ok(far(f.shooter!.pos, stood.at(-1)!.pos) < 0.5 && Math.abs(f.shooter!.turretYaw - stood.at(-1)!.yaw) < 0.05);
  assert.ok(far(last.slice(1), [0, 1, 0]) < 4, 'ends on the hull');
  assert.ok(last[0] > 0.2 && last[0] < 1, `${last[0]} s for 300 m`);
  assert.equal(f.report, of(ev, 'hit').at(-1)!.report.id);
  assert.ok(f.path.every((p, i) => i === 0 || p[0] >= f.path[i - 1][0]));
  const sent = JSON.stringify(packEvent(films(ev)[0], new ShellTable())).length;
  assert.ok(sent < 1600, `${sent} characters`);
});

test('the shooter is shown where it fired, not where it went', () => {
  const { sim } = duel('ww2', { externalMovement: true }), a = field(sim, 'b', 'tiger1', 0, 1500, Math.PI), b = field(sim, 'r', 'm18', 0, 0, Math.PI / 2), c = core(sim);
  const shell = getDef('tiger1').weapons[0].ammo[1].shell, stood: V3[] = [];
  let next = 0;
  const ev = run(sim, 60, (t) => {
    a.pos.x += 0.4;
    if (t >= next) {
      next = t + 0.5;
      stood.push(place(a.pos));
      const s = flightTime(shell, 1500);
      launch(c, { shell, by: blame(a), pos: new Vector3(0, 6, 1490), vel: new Vector3(0, 4.905 * s - 4.8 / s, -shell.velocity), advance: 0, shot: { stance: { pos: stood.at(-1)!, quat: [0, 1, 0, 0], vel: [0, 0, 0], turretYaw: 0, gunPitch: 0 }, weapon: 0 } });
    }
    return !b.alive;
  });
  const f = only(ev, 'r');
  assert.ok(a.pos.x - f.shooter!.pos[0] > 20, 'the shooter has gone on');
  assert.ok(stood.includes(f.shooter!.pos));
  assert.ok(!JSON.stringify(f).includes(String(Math.round(a.pos.x * 100) / 100)));
  assert.ok(f.path.length <= 17, `${f.path.length} places`);
});

test('bots get no film', () => {
  const { sim } = make('ww2');
  sim.addPlayer('b', 'Blue', false, 'blue');
  sim.addPlayer('r', 'Bot', true, 'red');
  const a = field(sim, 'b', 'tiger1', 0, 300, Math.PI), b = field(sim, 'r', 'm18', 0, 0, 0);
  explode(core(sim), new Vector3(0, 0.3, 0), { tntKg: 200, surface: 'dirt', by: blame(a), shell: null, skip: -1, dist: 0 });
  const ev = run(sim, 0.1);
  assert.ok(!b.alive);
  assert.equal(films(ev).length, 0);
});

test('a fire that ends it later shows the hit that lit it', () => {
  const { sim } = duel('ww2'), a = field(sim, 'b', 'tiger1', 0, 300, Math.PI), b = field(sim, 'r', 't34_85', 0, 0, Math.PI / 2), rt = rtOf(sim, 'r');
  const lit = (weapon: string, at: number) => ({
    at, shell: null, report: null,
    film: { why: 'shot' as const, by: { id: 'b', name: 'Blue', team: 'blue' as const, def: a.defId, weapon }, shooter: null, victim: { pos: place(b.pos), quat: [0, 0, 0, 1] as const, vel: [0, 0, 0] as V3, turretYaw: 0, gunPitch: 0 }, path: [] },
  });
  b.fire = 1;
  rt.lit = lit('lit', sim.world.time);
  rt.proof = lit('later', sim.world.time + 1);
  sim.world.time += 6;
  killVehicle(core(sim), rt, 'fire', null);
  const f = only(sim.drainEvents(), 'r');
  assert.deepEqual([f.by.weapon, f.cause, f.lateS], ['lit', 'fire', 6]);
});

test('the hit that starts a fire is remembered until the fire is out', () => {
  const { sim } = duel('ww2'), a = field(sim, 'b', 'panther_g', 0, 300, Math.PI), rt = (field(sim, 'r', 't34_85', 0, 0, Math.PI / 2), rtOf(sim, 'r'));
  inputOf(sim, 'b').fire = true;
  run(sim, 60, () => { aimAt(sim, a, new Vector3(0, 1.1, 0), 0.002); return rt.v.fire > 0 || !rt.v.alive; });
  if (rt.v.alive) assert.equal(rt.lit?.at, rt.proof?.at);
  rt.v.fire = 0;
  if (rt.v.alive) { inputOf(sim, 'b').fire = false; run(sim, 0.1); assert.equal(rt.lit ?? null, null); }
});

test('a shell that falls from the sky has a caller but nobody who aimed', () => {
  const { sim } = duel('ww2');
  field(sim, 'b', 'tiger1', 0, 900, 0);
  const b = field(sim, 'r', 'm18', 0, 0, 0);
  let ev: SimEvent[] = [];
  for (let i = 0; i < 40 && b.alive; i++) {
    sim.world.players.get('b')!.sp = 5000;
    sim.act('b', { type: 'artillery', x: 0, z: 0 });
    ev = run(sim, 4, () => !b.alive);
  }
  assert.ok(!b.alive);
  const f = only(ev, 'r');
  assert.equal(f.shooter, null);
  assert.deepEqual([f.by.name, f.by.weapon], ['Blue', 'Artillery']);
  assert.ok(f.path[0]![2] > 200, 'from high up');
});

test('an aircraft shot down by a tank, and a tank bombed by an aircraft', () => {
  const { sim } = duel('ww2'), a = field(sim, 'b', 'p51d', 0, -400, 0, 300), b = field(sim, 'r', 'm18', 0, 0, 0), c = core(sim), bomb = getDef('p51d').weapons.find((w) => w.kind === 'bombs')!.ammo[0].shell;
  launch(c, { shell: bomb, by: blame(a, bomb.name), pos: new Vector3(0, 120, -5), vel: new Vector3(0, -80, 3), advance: 0, shot: { stance: { pos: [0, 122, -5], quat: [0, 0, 0, 1], vel: [0, 0, 100], turretYaw: 0, gunPitch: 0 }, weapon: 1 } });
  const f = only(run(sim, 3, () => !b.alive), 'r');
  assert.equal(f.shooter!.pos[1], 122);

  const n = duel('ww2'), tank = field(n.sim, 'b', 'm18', 0, 0, 0), plane = field(n.sim, 'r', 'p51d', 0, 200, 0, 60);
  plane.crew[0].hp = 0.01;
  explode(core(n.sim), plane.pos.clone(), { tntKg: 3, surface: 'air', by: blame(tank), shell: null, skip: -1, dist: 200 });
  assert.equal(only(run(n.sim, 0.1), 'r').by.name, 'Blue');
});

test('ramming and collisions show the other hull coming', () => {
  const { sim } = duel('ww2'), a = field(sim, 'b', 'p51d', 0, 0, 0, 500), b = field(sim, 'r', 'bf109k', 0, 3, Math.PI, 500);
  a.vel.set(0, 0, 120);
  b.vel.set(0, 0, -120);
  const ev = run(sim, 0.2);
  assert.deepEqual(films(ev).map((e) => e.to).sort(), ['b', 'r']);
  for (const { to, film } of films(ev)) {
    assert.deepEqual([film.why, film.by.id, film.report], ['ram', to === 'b' ? 'r' : 'b', null]);
    assert.ok(Math.sign(film.shooter!.vel[2]) === (to === 'b' ? -1 : 1));
  }
});

test('no film where nobody hit anything: drowned, bailed out, crashed, left, nuke', () => {
  for (const cause of ['drowned', 'bailout', 'crash', 'breakup', 'nuke'] as const) {
    const { sim } = duel('ww2');
    field(sim, 'r', 't34_85', 0, 0, 0);
    killVehicle(core(sim), rtOf(sim, 'r'), cause, null);
    assert.equal(films(sim.drainEvents()).length, 0, cause);
  }
  const { sim } = duel('ww2'), a = field(sim, 'b', 'tiger1', 0, 300, 0), b = field(sim, 'r', 't34_85', 0, 0, 0), rt = rtOf(sim, 'r');
  explode(core(sim), new Vector3(4, 0.3, 0), { tntKg: 4, surface: 'dirt', by: blame(a), shell: null, skip: -1, dist: 300 });
  assert.ok(b.alive && rt.proof, 'hurt, not dead');
  killVehicle(core(sim), rt, 'crash', null, true);
  assert.equal(films(sim.drainEvents()).length, 0, 'left the area');
});

test('a crash long after the last hit is nobody\'s film', () => {
  for (const [wait, n] of [[5, 1], [40, 0]] as const) {
    const { sim } = duel('ww2'), a = field(sim, 'b', 'tiger1', 0, 300, 0), rt = (field(sim, 'r', 't34_85', 0, 0, 0), rtOf(sim, 'r'));
    explode(core(sim), new Vector3(4, 0.3, 0), { tntKg: 4, surface: 'dirt', by: blame(a), shell: null, skip: -1, dist: 300 });
    rt.v.fire = 0;
    sim.drainEvents();
    sim.world.time += wait;
    killVehicle(core(sim), rt, 'crash', null);
    assert.equal(films(sim.drainEvents()).length, n);
  }
});

test('a pose from the past is shown as it was hit, not where the client is by now', () => {
  const { sim } = duel('ww2', { externalMovement: true }), a = field(sim, 'b', 'tiger1', 0, 0, 0), b = field(sim, 'r', 'm18', -40, 60, Math.PI / 2), shell = getDef('tiger1').weapons[0].ammo[1].shell;
  sim.setPing('b', 300);
  b.vel.set(14, 0, 0);
  const at = { pos: b.pos.clone(), quat: new Quaternion().copy(b.quat), vel: b.vel.clone() };
  const ev = run(sim, 4, (t) => {
    at.pos.x += 14 / 60;
    if (!b.alive) return true;
    sim.applyPose('r', at);
    if (b.pos.x < 4.6 || Math.round(t * 60) % 3) return false;
    for (const y of [0.8, 1.1, 1.5]) launch(core(sim), { shell, by: blame(a), pos: new Vector3(b.pos.x - 4.2, y, 2), vel: new Vector3(0, 0, shell.velocity), advance: 0, rewind: 0.3 });
    return false;
  });
  const f = only(ev, 'r');
  assert.ok(b.pos.x - f.victim.pos[0] > 2, `${b.pos.x} and ${f.victim.pos[0]}`);
});
