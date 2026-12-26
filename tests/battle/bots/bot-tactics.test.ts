import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Rng } from '../../../src/core/math.ts';
import type { GroundDef } from '../../../src/core/types/vehicles.ts';
import type { Team, VehicleId } from '../../../src/core/types/ids.ts';
import { MAPS } from '../../../src/world/maps/list.ts';
import { getDef } from '../../../src/content/index.ts';
import { boardOf } from '../../../src/battle/bots/board.ts';
import type { Ctx } from '../../../src/battle/bots/context.ts';
import { natureOf, type Nature } from '../../../src/battle/bots/nature.ts';
import type { Crew } from '../../../src/battle/bots/orders.ts';
import { Route, shared } from '../../../src/battle/bots/route.ts';
import { SKILLS } from '../../../src/battle/bots/skill.ts';
import { Ways } from '../../../src/battle/bots/ways.ts';
import { neutralInput, type MatchSim } from '../../../src/battle/match/index.ts';
import { createMap } from '../../helpers/maps.ts';
import { field, make } from '../../helpers/match-range.ts';

const CALM: Nature = { daring: 0.5, patience: 0.5, cunning: 0.5, greed: 0.5, loyal: 0.5, hand: 1 };
const surveyed = (sim: MatchSim) => { const b = boardOf(sim); b.ways.grow(1e6); return b; };
function crew(sim: MatchSim, id: string, veh: VehicleId, x: number, z: number, nature: Partial<Nature> = {}, team: Team = 'blue'): Ctx<GroundDef> {
  sim.addPlayer(id, id, true, team);
  const me = field(sim, id, veh, x, z, Math.PI);
  return { sim, world: sim.world, map: sim.map, board: boardOf(sim), me, def: getDef(veh) as GroundDef, skill: SKILLS.veteran, nature: { ...CALM, ...nature }, difficulty: 'veteran', rng: new Rng(me.id), playerId: id, now: sim.world.time, dt: 0.05, input: neutralInput(), actions: [] };
}
function pick(c: Ctx<GroundDef>, sly: number, haste: number) {
  const r = new Route(c);
  c.sim.world.time += 0.1;
  boardOf(c.sim);
  r.next(c, { x: 0, z: 0 }, { site: 1, sly, haste, together: false });
  return r.chosen!;
}

for (const { id } of MAPS) test(`${id}: at least three really different ways from every spawn to every site`, async () => {
  const map = await createMap(id, 7), ways = new Ways(map);
  ways.grow(1e6);
  for (const team of ['blue', 'red'] as const) for (const s of map.spawns[team].ground) for (const z of map.zones) {
    const list = ways.between(s, z);
    assert.ok(list.length >= 3, `${team} ${s.x.toFixed(0)},${s.z.toFixed(0)} to ${z.id}: ${list.length}`);
    for (const a of list) for (const b of list) if (a !== b) assert.ok(shared(a, b, ways.step) < 0.76, `${team} to ${z.id}: two ways share ${shared(a, b, ways.step).toFixed(2)}`);
  }
});

test('crews do not all drive one behind the other', () => {
  const { sim } = make('ww2');
  surveyed(sim);
  const ways = Array.from({ length: 8 }, (_, i) => pick(crew(sim, `c${i}`, i % 2 ? 'puma' : 'panther_g', (i - 4) * 25, 1200, natureOf(i)), 0.6, 0)), lanes = ways.filter((w, i) => ways.slice(0, i).every((o) => shared(w, o, 135) < 0.5));
  assert.ok(lanes.length >= 3, `${lanes.length} lanes`);
});

test('who is in a hurry takes no long way round', () => {
  const { sim } = make('ww2'), b = surveyed(sim), c = crew(sim, 'a', 'puma', 0, 1200, { greed: 1 }), way = pick(c, 0, 1);
  assert.ok(way.cost < b.ways.between(c.me.pos, { x: 0, z: 0 })[0]!.cost * 1.45);
});

test('nobody takes the way on which friends were just shot', () => {
  const { sim } = make('ww2'), b = surveyed(sim), c = crew(sim, 'a', 'panzer4h', 0, 1200, { daring: 0 }), usual = pick(c, 0.5, 0);
  for (const p of usual.pts.slice(2, 6)) b.traffic.blue.losses.push({ ...p, t: sim.world.time });
  assert.ok(shared(pick(c, 0.5, 0), usual, 135) < 0.6);
});

test('an attack from two sides: some keep the enemy busy, then all go in at the same moment', () => {
  const { sim } = make('ww2'), w = sim.world, b = surveyed(sim), ids: VehicleId[] = ['tiger1', 'tiger1', 'panther_g', 'panther_g', 'panzer4h', 'puma', 'puma', 'panzer4h'];
  const crews = ids.map((id, i): Crew => { const c = crew(sim, `c${i}`, id, (i - 4) * 40, 450, natureOf(i)), v: Crew = { v: c.me, def: c.def, order: null, nature: c.nature, craft: 1 }; b.orders.blue.crews.set(c.playerId, v); return v; });
  const foes = [0, 1, 2].map((i) => { sim.addPlayer(`f${i}`, 'F', false, 'red'); return field(sim, `f${i}`, 'm26', i * 25, -20, 0); });
  w.zones[1].owner = 'red';
  w.zones[1].control = -1;
  w.time = 100;
  const plan = () => { w.time += 2; for (const f of foes) b.orders.blue.sight(f.id, f.pos); b.orders.blue.update(crews.map((c) => c.v)); };
  plan();
  const side = crews.filter((c) => c.order!.raid === 'side'), front = crews.filter((c) => c.order!.raid === 'front');
  assert.ok(side.length === 1 && front.length >= 1, `${side.length} beside, ${front.length} in front`);
  assert.ok(side.every((c) => Math.abs(c.order!.at!.x) > 120));
  for (let i = 0; i < 4; i++) plan();
  assert.ok(crews.every((c) => c.order!.raid !== 'go'));
  for (const c of side) c.v.pos.set(c.order!.at!.x, 0, c.order!.at!.z);
  plan();
  assert.ok([...side, ...front].every((c) => c.order!.raid === 'go' && c.order!.job === 'take' && !c.order!.at));
});
