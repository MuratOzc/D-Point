import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Vector3 } from 'three';
import type { GroundDef } from '../../src/core/types/vehicles.ts';
import type { VehicleId } from '../../src/core/types/ids.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { GROUND_IDS, getDef } from '../../src/content/index.ts';
import { hooksOf, stretchOf, towOffer, towedBy } from '../../src/battle/ground/tow.ts';
import { MatchSim } from '../../src/battle/match/index.ts';
import { BotBrain } from '../../src/battle/bots/index.ts';
import { fixedWeather } from '../../src/world/weather.ts';
import { Range, core, field, inputOf, of, run } from '../helpers/match-range.ts';

class Ground extends Range {
  readonly shape: (z: number) => number;
  constructor(shape: (z: number) => number) { super(); this.shape = shape; }
  override height(_x: number, z: number) { return this.shape(z); }
  override normal(_x: number, z: number, out: Vector3) { return out.set(0, 1, this.shape(z - 0.4) - this.shape(z + 0.4)).setY(0.8).normalize(); }
  override raycastTerrain() { return -1; }
}
const slope = (deg: number) => (z: number) => Math.tan((deg * Math.PI) / 180) * Math.max(-500, Math.min(500, z));
const long = (id: VehicleId) => (getDef(id) as GroundDef).dims[2];
function pairOf(a: VehicleId, b: VehicleId, shape: (z: number) => number = () => 0, gap = 4): { sim: MatchSim; v: VehicleState; o: VehicleState } {
  const map = new Ground(shape), sim = new MatchSim({ era: getDef(a).era, map, weather: fixedWeather('fair', 17), seed: 3, warmupS: 0 });
  sim.addPlayer('a', 'Ann', false, 'blue');
  sim.addPlayer('b', 'Bob', false, 'blue');
  const back = -(long(a) + long(b)) / 2 - gap, v = field(sim, 'a', a, 0, 0, 0), o = field(sim, 'b', b, 0, back, 0);
  for (const x of [v, o]) x.pos.y = map.height(0, x.pos.z);
  inputOf(sim, 'a').brake = inputOf(sim, 'b').brake = true;
  run(sim, 1);
  inputOf(sim, 'a').brake = inputOf(sim, 'b').brake = false;
  return { sim, v, o };
}
const heard = (sim: MatchSim) => of(sim.drainEvents(), 'notice').map((e) => `${e.to}: ${e.text}`);
function drag(sim: MatchSim, o: VehicleState, seconds: number, helps = false) {
  const z = o.pos.z;
  inputOf(sim, 'a').throttle = 1;
  if (helps) inputOf(sim, 'b').throttle = 1;
  run(sim, seconds);
  return { went: o.pos.z - z, kmh: o.vel.length() * 3.6 };
}

test('every tank has its hooks on the nose and the tail of its hull', () => {
  for (const id of [...GROUND_IDS.ww2, ...GROUND_IDS.modern]) {
    const d = getDef(id) as GroundDef, h = hooksOf(d);
    for (const [p, end] of [[h.front, 1], [h.rear, -1]] as const) {
      assert.ok(p[2] * end > d.dims[2] / 2 - 0.75 && p[2] * end < d.dims[2] / 2 + 0.05, `${id}: ${p}`);
      assert.ok(p[1] > d.running.clearance && p[1] < 1.2, `${id}: ${p}`);
    }
  }
});

test('the key hooks on to a friend, tells both, and lets go from either end', () => {
  const { sim, v, o } = pairOf('t34_85', 't34_85');
  assert.deepEqual(towOffer(sim.world, v), { otherId: o.id, reason: null });
  sim.act('a', { type: 'tow' });
  assert.equal(v.tow?.otherId, o.id);
  assert.ok(v.tow.mine[2] < 0 && v.tow.theirs[2] > 0, 'the tail pulls the nose');
  assert.equal(towedBy(sim.world, o), v);
  assert.deepEqual(heard(sim), ['a: Cable on Bob', 'b: Ann has you on a cable']);
  assert.deepEqual(towOffer(sim.world, o), { otherId: v.id, reason: null });
  sim.act('b', { type: 'tow' });
  assert.equal(v.tow, null);
  assert.deepEqual(heard(sim), ['a: Bob let go of the cable', 'b: Bob let go of the cable']);
  sim.act('a', { type: 'tow' });
  sim.act('a', { type: 'tow' });
  assert.equal(v.tow, null);
});

test('the key says why nothing happens', () => {
  const far = pairOf('t34_85', 't34_85', undefined, 14);
  sim(far, 'Nobody near enough to hook on to');
  const foe = pairOf('t34_85', 't34_85');
  foe.o.team = 'red';
  sim(foe, 'Nobody near enough to hook on to');
  foe.sim.destroy(foe.o.id, 'crew');
  assert.equal(towOffer(foe.sim.world, foe.v).otherId, foe.o.id, 'a wreck of the other side may be dragged out of the way');
  const rolls = pairOf('t34_85', 't34_85');
  rolls.v.vel.set(0, 0, 4);
  sim(rolls, 'Stop to hook on');
  function sim(p: ReturnType<typeof pairOf>, why: string) {
    assert.deepEqual(towOffer(p.sim.world, p.v), { otherId: null, reason: why });
    p.sim.drainEvents();
    p.sim.act('a', { type: 'tow' });
    assert.equal(p.v.tow ?? null, null);
    assert.deepEqual(heard(p.sim), [`a: ${why}`]);
  }
});

test('the cable pulls and never pushes', () => {
  const { sim, v, o } = pairOf('t34_85', 'm18');
  sim.act('a', { type: 'tow' });
  const at = o.pos.clone();
  inputOf(sim, 'a').throttle = -0.5;
  run(sim, 2);
  assert.ok(v.pos.z < -0.5, 'the puller has not backed up');
  assert.ok(o.pos.distanceTo(at) < 0.05, `a slack cable moved the other one ${o.pos.distanceTo(at).toFixed(2)} m`);
  assert.ok(stretchOf(v, o, v.tow!) < -0.4);
});

test('heavy ones are slow, wrecks are slower, and the one behind keeps off the puller', () => {
  const speed = (a: VehicleId, b: VehicleId, dead = false) => {
    const { sim, v, o } = pairOf(a, b);
    if (dead) sim.destroy(o.id, 'crew');
    sim.act('a', { type: 'tow' });
    const { went, kmh } = drag(sim, o, 9);
    assert.ok(went > 4 && v.tow, `${a} does not move ${b}`);
    inputOf(sim, 'a').throttle = 0;
    inputOf(sim, 'a').brake = true;
    run(sim, 3);
    assert.ok(v.pos.z - o.pos.z > (long(a) + long(b)) / 2 - 0.1 && v.vel.length() < 0.1 && o.vel.length() < 0.1, `${b} ran into ${a} or rolls on`);
    return kmh;
  };
  const medium = speed('t34_85', 't34_85'), heavy = speed('t34_85', 'tiger1'), wreck = speed('t34_85', 'tiger1', true);
  assert.ok(medium > heavy + 2 && heavy > wreck + 1, `${medium.toFixed(1)}, ${heavy.toFixed(1)}, ${wreck.toFixed(1)} km/h`);
});

test('a steep slope is too much for one, but not for two engines', () => {
  const climb = (deg: number, helps: boolean) => {
    const { sim, v, o } = pairOf('t34_85', 't34_85', slope(deg));
    sim.act('a', { type: 'tow' });
    const { went } = drag(sim, o, 8, helps);
    assert.ok(v.tow, 'the cable is gone');
    return went;
  };
  const [easy, steep, both] = [climb(8, false), climb(20, false), climb(20, true)];
  assert.ok(easy > 5 && Math.abs(steep) < 1.5 && both > 5, `${easy.toFixed(1)}, ${steep.toFixed(1)}, ${both.toFixed(1)} m`);
});

test('whoever hangs in a ditch comes out on a cable, or with a push', () => {
  const ditch = (z: number) => { const d = Math.abs(z + 30); return d > 7 ? 0 : -2.6 * Math.cos((d / 7) * (Math.PI / 2)) ** 2; };
  for (const help of ['none', 'tow', 'push'] as const) {
    const { sim, v, o } = pairOf('tiger1', 'tiger1');
    (core(sim).map as Ground & { shape: unknown }).shape = ditch;
    const broken = getDef('tiger1').modules.findIndex((m) => m.type === 'engine');
    o.modules[broken].hp = 0;
    o.pos.set(0, ditch(-30), -30);
    v.pos.set(0, 0, help === 'push' ? -30 - long('tiger1') - 1.5 : -30 + long('tiger1') + 4);
    for (const x of [v, o]) x.vel.set(0, 0, 0);
    run(sim, 1);
    if (help === 'tow') sim.act('a', { type: 'tow' });
    if (help === 'tow') assert.ok(v.tow, 'not hooked on');
    inputOf(sim, 'b').throttle = 1;
    if (help !== 'none') inputOf(sim, 'a').throttle = 1;
    let high = 0;
    run(sim, 14, () => { high = Math.max(high, o.pos.y); });
    const out = o.pos.z > -24;
    assert.equal(out, help !== 'none', `${help}: stands at ${(o.pos.z + 30).toFixed(1)} m from the middle`);
    assert.ok(high < 0.8, `${help}: thrown ${high.toFixed(1)} m up`);
  }
});

test('too much force parts it, and nobody flies', () => {
  const { sim, v, o } = pairOf('m1a2', 'm1a2');
  sim.act('a', { type: 'tow' });
  inputOf(sim, 'b').brake = true;
  sim.drainEvents();
  v.vel.set(0, 0, 9);
  o.vel.set(0, 0, -5);
  let high = 0;
  const ev = run(sim, 2, () => { high = Math.max(high, v.pos.y, o.pos.y); });
  assert.equal(v.tow, null);
  assert.deepEqual(of(ev, 'notice').map((e) => `${e.to}: ${e.text}`), ['a: The cable snapped', 'b: The cable snapped']);
  assert.ok(high < 0.2, `${high.toFixed(2)} m up`);
});

test('it comes off when one dies or goes, but stays when somebody else takes the wheel', () => {
  for (const who of ['v', 'o'] as const) {
    const p = pairOf('t34_85', 't34_85');
    p.sim.act('a', { type: 'tow' });
    p.sim.destroy(p[who].id, 'crew');
    run(p.sim, 0.1);
    assert.equal(p.v.tow, null, `${who} died`);
  }
  const { sim, v, o } = pairOf('t34_85', 't34_85');
  sim.act('a', { type: 'tow' });
  sim.addPlayer('c', 'Cid', false, 'blue');
  sim.takeOver('b', 'c');
  run(sim, 0.5);
  assert.equal(v.tow?.otherId, o.id);
  sim.drainEvents();
  sim.act('c', { type: 'tow' });
  assert.equal(v.tow, null);
  sim.act('a', { type: 'tow' });
  sim.withdraw('c');
  run(sim, 0.1);
  assert.equal(v.tow, null, 'the other one left the battle');
});

test('a bot on the cable rolls along instead of working against it', () => {
  const { sim, v, o } = pairOf('t34_85', 'tiger1');
  sim.addPlayer('bot', 'Bot', true, 'blue');
  sim.takeOver('b', 'bot');
  const brain = new BotBrain('bot', 'regular', 5), z = o.pos.z;
  sim.act('a', { type: 'tow' });
  inputOf(sim, 'a').throttle = 1;
  run(sim, 10, (t) => {
    if (Math.round(t * 60) % 3) return;
    const { input, actions } = brain.think(sim, 0.05);
    sim.setInput('bot', input);
    for (const a of actions) sim.act('bot', a);
  });
  assert.equal(v.tow?.otherId, o.id, 'the bot cut the cable');
  assert.ok(o.pos.z - z > 8, `it moved only ${(o.pos.z - z).toFixed(1)} m`);
});
