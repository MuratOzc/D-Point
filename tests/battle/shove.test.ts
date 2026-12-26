import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { Vector3 } from 'three';
import type { Crater } from '../../src/core/types/state.ts';
import type { GroundDef } from '../../src/core/types/vehicles.ts';
import type { MapProp } from '../../src/world/types.ts';
import { getDef } from '../../src/content/index.ts';
import { MatchSim } from '../../src/battle/match/index.ts';
import { explode } from '../../src/battle/match/blast.ts';
import type { Core } from '../../src/battle/match/core.ts';
import { ROAM_M, heftOf, news, record } from '../../src/world/props/heft.ts';
import { createMap } from '../helpers/maps.ts';
import { boundsOf } from '../../src/world/props/shape.ts';
import { fixedWeather } from '../../src/world/weather.ts';
import { field, inputOf, run } from '../helpers/match-range.ts';

const map = await createMap('valley', 7), other = await createMap('valley', 7);
const alone = (p: MapProp) => map.queryProps(p.x, p.z, 14, []).filter((q) => q.solid && q !== p).length === 0 && Math.abs(map.height(p.x + 8, p.z) - map.height(p.x - 8, p.z)) + Math.abs(map.height(p.x, p.z + 8) - map.height(p.x, p.z - 8)) < 1.5;
const hulk = map.props.find((p) => p.kind === 'hulk' && alone(p))!;
const box = (p: MapProp) => boundsOf(p, { x: 0, z: 0, hx: 0, hz: 0, y0: 0, y1: 0 });
const across = (p: MapProp) => p.yaw + (p.half[2] >= p.half[0] ? Math.PI / 2 : 0);
const coreOf = (sim: MatchSim) => (sim as unknown as { c: Core }).c;
function begin() {
  map.clearCraters!();
  return new MatchSim({ era: 'modern', map, weather: fixedWeather('fair', 17), seed: 3, warmupS: 0 });
}
function charge(sim: MatchSim, p: MapProp, tntKg: number) {
  const b = box(p), yaw = across(p), off = Math.min(b.hx, b.hz) + 0.2;
  explode(coreOf(sim), new Vector3(b.x - Math.sin(yaw) * off, b.y0 + 0.8, b.z - Math.cos(yaw) * off), { tntKg, surface: 'dirt', by: { playerId: 'x', vehicleId: -1, team: 'red', name: 'x', defId: 'tiger1', weapon: 'x' }, shell: null, skip: -1, dist: 0 });
}
after(() => map.clearCraters!());

test('a tank pushes a wreck out of its way instead of standing in front of it', () => {
  for (const [id, least] of [['centauro', 3], ['m1a2', 5]] as const) {
    const sim = begin(), x0 = hulk.x, z0 = hulk.z, yaw = across(hulk), off = Math.min(hulk.half[0], hulk.half[2]) + getDef(id).dims[2] / 2 + 1;
    sim.addPlayer('b', 'Blue', false, 'blue');
    const v = field(sim, 'b', id, x0 - Math.sin(yaw) * off, z0 - Math.cos(yaw) * off, yaw);
    v.pos.y = map.height(v.pos.x, v.pos.z) + 0.1;
    run(sim, 4, () => { inputOf(sim, 'b').throttle = 1; });
    const way = Math.hypot(hulk.x - x0, hulk.z - z0);
    assert.ok(!sim.world.destroyed.has(hulk.id) && way > least && way < ROAM_M, `${id} moved it ${way.toFixed(1)} m`);
    assert.ok(Math.abs(hulk.y - map.height(hulk.x, hulk.z)) < 0.4, 'it lies on the ground');
    assert.equal(sim.world.craters.filter((c) => c.shift).length, 1, 'one entry for one thing');
    const [hit] = [map.raycastProps(new Vector3(hulk.x, hulk.y + 30, hulk.z), new Vector3(0, -1, 0), 40, sim.world.destroyed)];
    assert.equal(hit?.prop.id, hulk.id, 'shells find it where it lies now');
  }
});

test('charges shove a wreck, throw it over and break it', () => {
  const at = { x: hulk.x, z: hulk.z }, went = [3, 8.5, 45].map((kg) => { const sim = begin(); charge(sim, hulk, kg); return { way: Math.hypot(hulk.x - at.x, hulk.z - at.z), tip: hulk.tip ?? 0, gone: sim.world.destroyed.has(hulk.id) }; });
  assert.ok(went[0].way > 0.2 && !went[0].tip && !went[0].gone, JSON.stringify(went[0]));
  assert.ok(went[1].way > 0.8 && Math.abs(went[1].tip) === 1 && !went[1].gone, JSON.stringify(went[1]));
  assert.ok(went[2].gone);
});

test('whoever joins later has it in the same place, and a new battle puts it back', () => {
  const from = { x: hulk.x, z: hulk.z, yaw: hulk.yaw }, sim = begin();
  for (let i = 0; i < 3; i++) charge(sim, hulk, 3);
  const twin = other.props[hulk.id]!, had: Crater[] = [];
  for (const c of news(JSON.parse(JSON.stringify(sim.world.craters)) as Crater[], had)) { record(had, c); other.applyCrater(c); }
  assert.ok(Math.hypot(hulk.x - from.x, hulk.z - from.z) > 0.8);
  for (const k of ['x', 'y', 'z', 'yaw'] as const) assert.ok(Math.abs(twin[k] - hulk[k]) < 1e-6, k);
  assert.deepEqual(box(twin), box(hulk));
  assert.equal(news(sim.world.craters, had).length, 0);
  map.clearCraters!();
  other.clearCraters!();
  assert.deepEqual({ x: hulk.x, z: hulk.z, yaw: hulk.yaw }, from);
});

test('no heavy thing of the map stops a medium vehicle', () => {
  const stops = map.props.filter((p) => heftOf(p) && heftOf(p) * 0.55 > (getDef('centauro') as GroundDef).massT * 3.7);
  assert.equal(stops.length, 0);
});
