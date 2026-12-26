import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { GroundDef } from '../../src/core/types/vehicles.ts';
import type { MapProp } from '../../src/world/types.ts';
import type { VehicleId } from '../../src/core/types/ids.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { getDef } from '../../src/content/index.ts';
import { Predictor } from '../../src/net/predict.ts';
import { copyPose, newPose, type Pose } from '../../src/net/protocol.ts';
import { Track } from '../../src/net/track.ts';
import { buried } from '../../src/battle/ground/collide.ts';
import { groundSpec } from '../../src/battle/ground/spec.ts';
import { MatchSim, TICK } from '../../src/battle/match/index.ts';
import { explode } from '../../src/battle/match/blast.ts';
import { blameOf } from '../../src/battle/match/core.ts';
import { launch } from '../../src/battle/match/shells.ts';
import { PLANTS, type PlantKind } from '../../src/world/props/plants.ts';
import { PropGrid } from '../../src/world/props/proptree.ts';
import { classic, defineBuilding, raiseBuildings, type Building, type BuildingShape, type WallId } from '../../src/world/structures/index.ts';
import { fixedWeather } from '../../src/world/weather.ts';
import { Range, core, field, inputOf, run } from '../helpers/match-range.ts';

class Yard extends Range {
  readonly buildings: Building[];
  readonly grid: PropGrid;
  constructor(shape: BuildingShape | null, extra: Partial<MapProp>[] = []) {
    super();
    for (const e of extra) this.props.push({ id: this.props.length, kind: 'wall', x: 0, y: 0, z: 0, yaw: 0, scale: 1, half: [2.25, 0.8, 0.24], crushT: 25, hp: 1, solid: true, variant: 0, ...e });
    this.buildings = raiseBuildings(this.props, shape ? [{ shape, x: 0, y: 0, z: 0, yaw: 0 }] : []);
    this.grid = new PropGrid(this.props);
  }
  override raycastProps(from: Vector3, dir: Vector3, max: number, dead: ReadonlySet<number>, through: boolean | 'soft' = false) {
    const t = this.grid.cast(from.x, from.y, from.z, dir.x, dir.y, dir.z, max, dead, through === 'soft' ? 3 : through ? 1 : 0);
    return t < 0 ? null : { dist: t, out: this.grid.out, prop: this.props[this.grid.hit], normal: this.grid.normal() };
  }
  override queryProps(x: number, z: number, r: number, out: MapProp[]) { return this.grid.query(x, z, r, out); }
}
const battle = (map: Yard, externalMovement = false): MatchSim => {
  const sim = new MatchSim({ era: 'ww2', map, weather: fixedWeather('fair', 17), seed: 3, warmupS: 0, externalMovement });
  sim.addPlayer('b', 'Blue', false, 'blue');
  sim.addPlayer('r', 'Red', false, 'red');
  return sim;
};
const plant = (kind: PlantKind, k = 1): Partial<MapProp> => ({ kind, half: [PLANTS[kind].half[0] * k, PLANTS[kind].half[1] * k, PLANTS[kind].half[2] * k], crushT: PLANTS[kind].crushT * k, scale: k });
function ram(map: Yard, id: VehicleId, kmh: number, seconds = 2) {
  const sim = battle(map), v = field(sim, 'b', id, 0, 14, Math.PI), s = kmh / 3.6;
  v.vel.set(0, 0, -s);
  v.trackL = v.trackR = s;
  let least = s;
  run(sim, seconds, () => { inputOf(sim, 'b').throttle = 1; if (v.pos.z < 8 && v.pos.z > -6) least = Math.min(least, Math.max(0, -v.vel.z)); });
  return { broke: sim.world.destroyed.size, z: v.pos.z, kept: least / s };
}
const block = (wall: WallId, thick?: number) => defineBuilding({ name: `${wall}${thick ?? ''}`, size: [14, 10], storey: 3, wall, thick, facade: { window: 'none' }, roof: { type: 'flat', cover: 'concrete' }, rooms: false });

test('a fast light tank fells trees and garden walls at once, a slow one has to lean on them', () => {
  for (const [name, e] of [['oak', plant('oak')], ['big oak', plant('oak', 1.15)], ['poplar', plant('poplar')], ['garden wall', {}], ['coast wall', { crushT: 28 }]] as const) {
    const fast = ram(new Yard(null, [e]), 'm18', 87), slow = ram(new Yard(null, [e]), 'm18', 12, 3.2), leaned = ram(new Yard(null, [e]), 'm18', 12, 9);
    assert.deepEqual([fast.broke, slow.broke, leaned.broke], [1, 0, 1], `${name}: ${JSON.stringify({ fast, slow, leaned })}`);
    assert.ok(fast.kept > 0.3 && fast.kept < 0.75, `${name} costs speed: ${fast.kept.toFixed(2)}`);
  }
  assert.equal(ram(new Yard(null, [{ kind: 'loco', half: [4.6, 1.85, 1.35], crushT: 80 }]), 'm18', 87, 9).broke, 0, 'a locomotive still stops it');
});

test('buildings take a run-up: a light tank breaks in and sticks, a heavy one gets further, a bunker stops both', () => {
  const at = (wall: WallId, id: VehicleId, kmh: number, thick?: number) => ram(new Yard(block(wall, thick)), id, kmh, 3);
  const brick = at('brick', 'm18', 80), slow = at('brick', 'm18', 15), concrete = at('concrete', 'm18', 87), crawl = at('concrete', 'm18', 45), tiger = at('concrete', 'tiger1', 38), bunker = [at('concrete', 'm18', 87, 0.95), at('concrete', 'tiger1', 40, 0.95)];
  const all = JSON.stringify({ brick, slow, concrete, crawl, tiger, bunker });
  assert.ok(brick.broke >= 1 && slow.broke === 0, all);
  assert.ok(concrete.broke >= 1 && concrete.broke <= 6 && concrete.z > -5 && concrete.kept < 0.1, all);
  assert.equal(crawl.broke, 0, all);
  assert.ok(tiger.broke >= 1, all);
  assert.deepEqual(bunker.map((b) => b.broke), [0, 0], all);
});

test('what is left of a house wall below the windows goes over by leaning on it, a wall of full height does not', () => {
  const lean = (shape: BuildingShape, low: boolean, id: VehicleId): number => {
    const map = new Yard(shape), front = shape.half[2], sim = battle(map);
    const piece = map.props.filter((p) => p.part && /plaster|concrete/.test(p.kind) && Math.abs(p.z - front) < 0.6 && p.y < 0.6 && (p.half[1] * 2 < 1.6) === low).sort((a, b) => Math.abs(a.x) - Math.abs(b.x))[0];
    for (const p of map.props) if (p !== piece) sim.world.destroyed.add(p.id);
    const v = field(sim, 'b', id, piece.x, front + 9, Math.PI);
    run(sim, 14, () => { inputOf(sim, 'b').throttle = Math.hypot(v.vel.x, v.vel.z) < 2 ? 1 : 0; });
    return sim.world.destroyed.has(piece.id) ? 1 : 0;
  };
  const house = classic('house', 0, [5, 4.4, 4.5]), hall = defineBuilding({ name: 'hall', size: [14, 10], storey: 3, wall: 'concrete', roof: { type: 'flat', cover: 'concrete' }, rooms: false });
  assert.deepEqual([lean(house, true, 'm18'), lean(hall, true, 'm18'), lean(hall, false, 'm18')], [1, 1, 0]);
});

test('the first round opens a hole in a house wall, a bunker takes a few', () => {
  const shots = (shape: BuildingShape, id: VehicleId, type: 'AP' | 'HE') => {
    const map = new Yard(shape), sim = battle(map), v = field(sim, 'b', id, 0, 60, Math.PI), list = getDef(id).weapons[0].ammo.map((a) => a.shell), shell = type === 'HE' ? list.find((a) => a.type === 'HE')! : list.find((a) => a.type !== 'HE')!;
    const front = map.buildings[0].shape.half[2];
    for (let n = 1; n <= 40; n++) {
      launch(core(sim), { shell, by: blameOf(v, 'gun'), pos: new Vector3(0.6, 1.2, front + 20), vel: new Vector3(0, 0, -shell.velocity), advance: 0 });
      run(sim, 0.3);
      if (sim.world.craters.some((c) => c.wall && Math.abs(c.z - front) < 1.2) || [...sim.world.destroyed].some((i) => map.props[i].part && map.props[i].kind !== 'glass_cell' && Math.abs(map.props[i].z - front) < 1.2)) return n;
    }
    return 99;
  };
  const table = Object.fromEntries((['brick', 'stone', 'concrete'] as const).map((w) => [w, [shots(block(w), 'm18', 'AP'), shots(block(w), 'm18', 'HE'), shots(block(w), 'tiger1', 'HE')]]));
  const bunker = [shots(classic('bunker', 0, [4.6, 1.4, 3.6]), 'm18', 'AP'), shots(classic('bunker', 0, [4.6, 1.4, 3.6]), 'm18', 'HE'), shots(classic('bunker', 0, [4.6, 1.4, 3.6]), 'tiger1', 'HE')], all = JSON.stringify({ table, bunker });
  assert.ok(Object.values(table).every((row) => row.every((n) => n === 1)), all);
  assert.ok(bunker.every((n) => n > 1 && n <= 9), all);
});

test('inside a building a tank grinds, stops or gets out, but is never thrown', () => {
  const shapes = [classic('house', 0, [5, 4.4, 4.5]), classic('ruin', 1, [6, 3.6, 5]), block('stone'), block('concrete', 0.95), classic('bunker', 0, [4.6, 1.4, 3.6])];
  for (const [n, shape] of shapes.entries()) for (const id of ['m18', 'tiger1', 't34_85'] as const) for (const side of [-3, 0, 2.2]) for (const kmh of [20, 45, 70]) {
    const map = new Yard(shape), sim = battle(map), v = field(sim, 'b', id, side, shape.half[2] + 5, Math.PI + side * 0.08), s = kmh / 3.6, from = new Vector3(), name = `${shape.name} ${id} ${side} ${kmh}`;
    v.vel.set(-Math.sin(side * 0.08), 0, -Math.cos(side * 0.08)).multiplyScalar(s);
    v.trackL = v.trackR = s;
    let was = s, far = 0;
    run(sim, 24, (t) => {
      const now = Math.hypot(v.vel.x, v.vel.z), moved = Math.hypot(v.pos.x - from.x, v.pos.z - from.z);
      if (t > 0) assert.ok(moved < Math.max(was, now) * TICK + 0.06, `${name}: ${moved.toFixed(2)} m in one step at ${t.toFixed(2)} s, ${now.toFixed(1)} m/s`);
      from.copy(v.pos);
      was = now;
      const c = inputOf(sim, 'b');
      c.throttle = t < 6 || t > 12 ? 1 : -1;
      c.steer = t < 2 || t > 6 ? 0 : 1;
      if (t > 6) far = Math.max(far, Math.hypot(v.pos.x, v.pos.z));
    });
    assert.ok(far > shape.half[2], `${name}: held at ${v.pos.x.toFixed(1)}, ${v.pos.z.toFixed(1)}`);
    const broke = [...sim.world.destroyed].map((i) => map.props[i]).filter((p) => p.kind === 'concrete_cell');
    assert.ok(n < 4 || !broke.length, `${name}: ${broke.map((p) => `${p.half} ${p.crushT}`).join(' | ')}`);
  }
});

test('a crushed car lifts the tank that drives over it, and leaves it level again behind', () => {
  for (const [id, lo, hi] of [['m18', 0.3, 0.85], ['tiger1', 0.2, 0.7]] as const) for (const yaw of [0, Math.PI / 2]) {
    const map = new Yard(null, [{ kind: 'car', half: [2.05, 0.8, 0.84], crushT: 9, hp: 0.5, yaw }]), sim = battle(map), v = field(sim, 'b', id, 0, 12, Math.PI);
    let top = 0;
    run(sim, 8, () => { inputOf(sim, 'b').throttle = 0.6; top = Math.max(top, v.pos.y); });
    assert.equal(sim.world.destroyed.size, 1);
    assert.ok(top > lo && top < hi, `${id}: ${top.toFixed(2)} m`);
    assert.ok(v.pos.z < -5 && Math.abs(v.pos.y) < 0.1, `${id} ends at ${v.pos.z.toFixed(1)}, ${v.pos.y.toFixed(2)}`);
  }
});

test('a wreck gives way to weight, slides no further than it is pushed and never overlaps the tank that pushes', () => {
  const shove = (id: VehicleId, dead: VehicleId, side = 0) => {
    const sim = battle(new Yard(null)), v = field(sim, 'b', id, side, 14, Math.PI), o = field(sim, 'r', dead, 0, 0, 0), gap = (getDef(id).dims[2] + getDef(dead).dims[2]) / 2;
    sim.destroy(o.id, 'crew');
    let least = Infinity;
    run(sim, 8, () => { inputOf(sim, 'b').throttle = 1; least = Math.min(least, v.pos.distanceTo(o.pos)); });
    const at = o.pos.z;
    run(sim, 4, () => { inputOf(sim, 'b').throttle = -1; });
    return { moved: -at, after: at - o.pos.z, turned: Math.abs(o.quat.y), closest: least / gap };
  };
  const even = shove('t34_85', 't34_85'), heavy = shove('tiger1', 'm18'), light = shove('m18', 'tiger1'), corner = shove('tiger1', 'm18', 1.1), all = JSON.stringify({ even, heavy, light, corner });
  assert.ok(heavy.moved > even.moved && even.moved > 2 && light.moved < 2, all);
  for (const s of [even, heavy, light]) assert.ok(s.closest > 0.93 && s.after < 2.5, all);
  assert.ok(corner.turned > 0.1, all);
});

class Hill extends Yard {
  readonly up: number;
  readonly down: number;
  constructor(up: number, down: number) { super(null); this.up = up; this.down = down; }
  override height(_x: number, z: number) { const d = Math.max(-60, Math.min(60, z)); return 60 * this.down + d * (d > 0 ? this.up : this.down); }
  override normal(x: number, z: number, out: Vector3) { return out.set(0, 1, (this.height(x, z - 0.5) - this.height(x, z + 0.5))).normalize(); }
}
const metresInside = (a: VehicleState, b: VehicleState) => {
  const s = groundSpec(getDef(a.defId) as GroundDef), o = groundSpec(getDef(b.defId) as GroundDef), back = b.quat.clone().invert(), p = new Vector3();
  let worst = 0;
  for (const end of [-1, 1]) for (const x of [-0.9, 0, 0.9]) for (const y of [0.4, 0.8, 1.2, 1.7]) {
    p.set(x * s.halfW, y, end * s.halfL).applyQuaternion(a.quat).add(a.pos).sub(b.pos).applyQuaternion(back);
    if (p.y > 0.35 && p.y < 1.79) worst = Math.max(worst, Math.min(o.halfW - Math.abs(p.x), o.halfL - Math.abs(p.z)));
  }
  return worst;
};

test('on a steep slope and over its edge a tank meets a wreck hull to hull: neither sinks in nor jumps', () => {
  for (const [name, up, down] of [['slope', 0.72, 0.72], ['top edge', 0, 0.6], ['foot', 0.6, 0]] as const) for (const [id, dead] of [['tiger1', 'tiger1'], ['m18', 'tiger1'], ['tiger1', 'm18']] as const) for (const at of [-6, -3, 0, 3]) {
    const map = new Hill(up, down), sim = battle(map), v = field(sim, 'b', id, 0, at + 16, Math.PI), o = field(sim, 'r', dead, 0, at, 0), was = [v.pos.clone(), o.pos.clone()], who = `${name} ${id} into ${dead} at ${at}`;
    for (const e of [v, o]) e.pos.y = map.height(0, e.pos.z);
    sim.destroy(o.id, 'crew');
    let deep = 0, jump = 0;
    run(sim, 6, (t) => {
      inputOf(sim, 'b').throttle = 1;
      if (t > 0.5) for (const [i, e] of [v, o].entries()) jump = Math.max(jump, Math.hypot(e.pos.x - was[i].x, e.pos.z - was[i].z) - Math.max(Math.hypot(e.vel.x, e.vel.z), was[i].y) * TICK);
      for (const [i, e] of [v, o].entries()) was[i].set(e.pos.x, Math.hypot(e.vel.x, e.vel.z), e.pos.z);
      if (t > 0.5) deep = Math.max(deep, metresInside(v, o), metresInside(o, v));
    });
    assert.ok(jump < 0.15 && deep < 0.2, `${who}: jumps ${jump.toFixed(2)} m, ${deep.toFixed(2)} m inside`);
  }
});

const degrees = (a: Quaternion, b: Quaternion) => a.angleTo(b) * 57.3;

test('at full throttle a wreck of its own weight or lighter slows a tank but never holds it, and turns aside when hit off the centre', () => {
  const plough = (id: VehicleId, dead: VehicleId, off: number, yaw: number) => {
    const sim = battle(new Yard(null)), v = field(sim, 'b', id, off, 12, Math.PI), o = field(sim, 'r', dead, 0, 0, yaw), lay = o.quat.clone(), from = new Vector3();
    sim.destroy(o.id, 'crew');
    let past = false, held = 0, still = 0;
    run(sim, 14, (t) => {
      inputOf(sim, 'b').throttle = 1;
      if (Math.abs(t - 8) < TICK / 2) from.copy(v.pos);
      past ||= v.pos.z - o.pos.z < -3;
      still = t > 1 && Math.hypot(v.vel.x, v.vel.z) < 0.3 ? still + TICK : 0;
      held = Math.max(held, still);
    });
    return { kmh: (v.pos.distanceTo(from) / 6) * 3.6, past, held, turned: degrees(lay, o.quat) };
  };
  for (const yaw of [0, Math.PI / 2]) {
    for (const [id, dead] of [['tiger1', 'tiger1'], ['t34_85', 't34_85'], ['m18', 'm18'], ['tiger1', 'm18']] as const) {
      const mid = plough(id, dead, 0, yaw), side = plough(id, dead, 2.2, yaw), all = `${id} into ${dead}: ${JSON.stringify({ mid, side })}`;
      assert.ok(mid.kmh > 4.5 && mid.kmh < 14 && mid.held < 0.5 && side.held < 0.5, all);
      assert.ok(side.past && side.turned > 20, all);
    }
    const light = plough('m18', 'tiger1', 0, yaw);
    assert.ok(light.kmh < 2, JSON.stringify(light));
  }
});

test('a wreck lies still on a slope, stops when nobody pushes and is not pushed through a house', () => {
  const hill = new Hill(0.6, 0.6), slope = battle(hill), lone = field(slope, 'r', 'tiger1', 0, 0, 0.4);
  lone.pos.y = hill.height(0, 0);
  slope.destroy(lone.id, 'crew');
  run(slope, 1);
  const lay = lone.pos.clone();
  run(slope, 20);
  assert.ok(lone.pos.distanceTo(lay) < 0.02, `slides ${lone.pos.distanceTo(lay).toFixed(2)} m by itself`);
  for (const [wall, id, dead] of [['brick', 'tiger1', 'm18'], ['brick', 'tiger1', 'tiger1'], ['stone', 't34_85', 't34_85']] as const) {
    const map = new Yard(block(wall)), front = map.buildings[0].shape.half[2], sim = battle(map);
    field(sim, 'b', id, 0, front + 17, Math.PI);
    const o = field(sim, 'r', dead, 0, front + 7, Math.PI / 2);
    sim.destroy(o.id, 'crew');
    let deep = 0, up = 0;
    run(sim, 16, () => { inputOf(sim, 'b').throttle = 1; deep = Math.max(deep, buried(o, getDef(dead) as GroundDef, map, sim.world.destroyed)); up = Math.max(up, o.pos.y); });
    assert.ok(o.pos.z > front && deep < 0.35 && up < 0.6, `${dead} pushed by ${id} at a ${wall} house: ends ${(o.pos.z - front).toFixed(1)} m in front, ${deep.toFixed(2)} m inside, ${up.toFixed(2)} m up`);
  }
});

test('online a driver shoves a wreck as on the server, and both agree where it goes', () => {
  for (const lag of [1, 4, 8]) for (const [id, dead, off] of [['tiger1', 'tiger1', 0.4], ['t34_85', 'm18', 0], ['tiger1', 'm18', 1.4]] as const) {
    const sim = battle(new Yard(null), true), v = field(sim, 'b', id, off, 14, Math.PI), o = field(sim, 'r', dead, 0, 0, 1.2);
    sim.destroy(o.id, 'crew');
    const shown: VehicleState = { ...o, pos: o.pos.clone(), quat: o.quat.clone(), vel: o.vel.clone(), angVel: o.angVel.clone(), stick: o.stick.clone() };
    const own = new Predictor(v, { ...sim.world, vehicles: new Map([[o.id, shown]]) }, sim.map, () => track.last), track = new Track(), up: Pose[] = [], down: Pose[] = [];
    let held = 0, still = 0, apart = 0;
    for (let i = 0; i < 12 / TICK; i++) {
      if (down.length > lag) track.push((i - lag) * TICK, down.shift()!);
      track.sample((i - lag - 3) * TICK, TICK, shown);
      const input = inputOf(sim, 'b');
      input.throttle = i * TICK < 10 ? 1 : 0;
      own.tick(input, (i + lag) * TICK, (i - lag) * TICK);
      own.beside.show(1);
      up.push(copyPose(newPose(), own.body));
      if (up.length > lag) assert.ok(sim.applyPose('b', up.shift()!), 'pose refused');
      sim.step(TICK);
      down.push(copyPose(newPose(), o));
      still = i > 60 && input.throttle && Math.hypot(own.body.vel.x, own.body.vel.z) < 0.3 ? still + TICK : 0;
      held = Math.max(held, still);
      apart = Math.max(apart, Math.hypot(shown.pos.x - o.pos.x, shown.pos.z - o.pos.z));
    }
    const end = shown.pos.distanceTo(o.pos), who = `${id} into ${dead} with ${lag} ticks each way: held ${held.toFixed(1)} s, wreck ${o.pos.length().toFixed(1)} m on, ${apart.toFixed(2)} m apart at most, ${end.toFixed(2)} m at the end`;
    assert.ok(held < 0.5 && (o.pos.length() > 4 || own.body.pos.z < o.pos.z - 3) && apart < 0.8 && end < 0.1, who);
  }
});

test('ramming another driver counts on a steep slope too', () => {
  const map = new Hill(0.72, 0.72), sim = battle(map, true), a = field(sim, 'b', 'tiger1', 0, 20, Math.PI), b = field(sim, 'r', 't34_85', 0, 0, Math.PI), n = map.normal(0, 0, new Vector3());
  const f = new Vector3(0, 0, -1).addScaledVector(n, n.z).normalize(), quat = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(n, f), n, f)), pos = (z: number) => new Vector3(0, map.height(0, z), z);
  let z = 14, high = 0;
  for (const e of [a, b]) { e.quat.copy(quat); e.pos.copy(pos(e === a ? z : 0)); }
  for (; z > 5.3; z -= 12 * TICK * f.z * -1) {
    sim.applyPose('b', { pos: pos(z), quat, vel: f.clone().multiplyScalar(12) });
    sim.applyPose('r', { pos: pos(0), quat, vel: new Vector3() });
    sim.step(TICK);
    high = a.pos.y - b.pos.y;
  }
  assert.ok(high > 3, `${high.toFixed(1)} m between them`);
  assert.ok(b.modules.some((m) => m.hp < m.max), 'the blow did not count');
});

test('a wreck answers a round and a bomb by its weight, and lies still again', () => {
  const hit = (dead: VehicleId, blow: (sim: MatchSim, o: VehicleState) => void) => {
    const sim = battle(new Yard(null)), o = field(sim, 'r', dead, 0, 0, Math.PI / 2);
    sim.destroy(o.id, 'crew');
    run(sim, 3);
    const p = o.pos.clone(), q = o.quat.clone();
    let tilt = 0;
    blow(sim, o);
    run(sim, 5, () => { tilt = Math.max(tilt, new Vector3(0, 1, 0).applyQuaternion(o.quat).angleTo(new Vector3(0, 1, 0)) * 57.3); });
    assert.ok(o.vel.length() < 0.03 && o.pos.y < 0.1, `${dead} does not come to rest`);
    return { tilt, moved: o.pos.distanceTo(p), turned: o.quat.angleTo(q) * 57.3 };
  };
  const round = (off: number) => (sim: MatchSim, o: VehicleState) => {
    const gunner = field(sim, 'b', 'kv2', 0, -300, 0), shell = (getDef('kv2') as GroundDef).weapons[0].ammo[0].shell;
    launch(core(sim), { shell, by: blameOf(gunner, 'gun'), pos: new Vector3(off, 1.1, o.pos.z - 25), vel: new Vector3(0, 0, shell.velocity), advance: 0 });
  };
  const bomb = (kg: number) => (sim: MatchSim) => explode(core(sim), new Vector3(0, 0.2, -6), { tntKg: kg, surface: 'grass', by: { playerId: 'b', vehicleId: -1, name: 'B', team: 'blue', weapon: 'Bomb' } as never, shell: null, skip: -1, dist: 0 });
  const [mid, side, heavy, light, tiger] = [hit('m18', round(0)), hit('m18', round(1.8)), hit('tiger1', round(0)), hit('m18', bomb(120)), hit('tiger1', bomb(120))];
  assert.ok(mid.tilt > 1.5 && mid.turned < 3 && side.turned > 8, `tilt ${mid.tilt.toFixed(1)}, turned ${mid.turned.toFixed(1)} and ${side.turned.toFixed(1)}`);
  assert.ok(heavy.moved < mid.moved && tiger.moved < light.moved * 0.6 && light.moved > 0.2 && light.moved < 4, `moved ${[mid, heavy, light, tiger].map((x) => x.moved.toFixed(2))}`);
});
