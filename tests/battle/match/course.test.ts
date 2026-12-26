import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { MatchSim } from '../../../src/battle/match/index.ts';
import { destroyProp, explode } from '../../../src/battle/match/blast.ts';
import { createMap } from '../../helpers/maps.ts';
import { GROUND, core, duel, field, inputOf, make, of, run, vehicleOf } from '../../helpers/match-range.ts';
import { fixedWeather } from '../../../src/world/weather.ts';

test('sites take 15 s, are blocked by the enemy, go faster in numbers and bleed tickets', () => {
  const { sim } = make('ww2'), w = sim.world, z = w.zones[1];
  for (let i = 0; i < 5; i++) sim.addPlayer(`b${i}`, `B${i}`, false, 'blue');
  sim.addPlayer('r', 'R', false, 'red');
  field(sim, 'b0', 't34_85', 5, 5, 0);
  const took = run(sim, 20, () => z.owner === 'blue');
  assert.ok(Math.abs(w.time - 15) < 0.2, `took ${w.time}`);
  assert.deepEqual([of(took, 'zone')[0].state, of(took, 'zone')[0].by, w.players.get('b0')!.captures], ['captured', ['B0'], 1]);
  const { red, blue } = w.tickets;
  run(sim, 20);
  assert.ok(w.tickets.red < red - 5 && w.tickets.blue === blue);
  const foe = field(sim, 'r', 't34_85', -20, 0, 0);
  run(sim, 5);
  assert.equal(z.control, 1);
  sim.act('b0', { type: 'bail' });
  assert.deepEqual(of(run(sim, 40, () => z.owner === 'red'), 'zone').map((e) => e.state), ['neutralized', 'captured']);
  sim.destroy(foe.id, 'crew');
  const a = w.zones[0], t0 = w.time;
  for (let i = 1; i < 5; i++) field(sim, `b${i}`, 't34_85', -600 + i * 9, 0, 0);
  run(sim, 20, () => a.owner === 'blue');
  assert.ok(Math.abs(w.time - t0 - 7.5) < 0.2, `four tanks took ${w.time - t0}`);
});

test('leaving the battle area is fatal after ten seconds, coming back is not', () => {
  const { sim } = duel('ww2'), tank = field(sim, 'b', 't34_85', 1950, 0, 0), plane = field(sim, 'r', 'p51d', 8100, -500, 0, 1500);
  const ev = run(sim, 9);
  for (const id of ['b', 'r']) assert.ok(of(ev, 'notice').some((e) => e.to === id && /battle area/.test(e.text)));
  assert.ok(tank.alive && plane.alive);
  tank.pos.x = 1800;
  const kill = of(run(sim, 1.2), 'kill')[0];
  assert.ok(tank.alive && !plane.alive);
  assert.deepEqual([kill.leftArea, kill.weapon], [true, 'Left the battle area']);
});

test('wrecks are capped and cleaned up; aircraft fall and explode', () => {
  const { sim } = make('ww2', { tickets: 1e6 });
  for (let i = 0; i < 40; i++) {
    sim.addPlayer(`p${i}`, `P${i}`, true, i % 2 ? 'red' : 'blue');
    sim.destroy(field(sim, `p${i}`, 't34_85', -500 + (i % 10) * 20, -100 + Math.floor(i / 10) * 20, 0).id, 'crew');
  }
  assert.equal([...sim.world.vehicles.values()].filter((v) => !v.alive).length, 24);
  sim.addPlayer('air', 'Air', false, 'blue');
  const plane = field(sim, 'air', 'p51d', 700, 700, 0, 400);
  sim.destroy(plane.id, 'breakup');
  const ev = run(sim, 25, () => !sim.world.vehicles.has(plane.id));
  assert.ok(sim.world.time > 3 && of(ev, 'explosion').some((e) => e.pos[1] < 3));
  assert.equal(sim.world.players.get('air')!.vehicleId, null);
  run(sim, 91);
  assert.equal(sim.world.vehicles.size, 0);
});

test('phases: warmup, battle, end by tickets, then restart in place', () => {
  const { sim } = duel('ww2', { warmupS: 2, tickets: 30 }), w = sim.world;
  assert.ok(w.phase === 'warmup' as string);
  const v = field(sim, 'b', 'tiger1', 0, 900, 0);
  inputOf(sim, 'b').fire = true;
  assert.equal(of(run(sim, 1.8), 'shot').length, 0, 'weapons are safe before the start');
  assert.ok(of(run(sim, 0.5), 'phase').some((e) => e.phase === 'battle'));
  let over = 0;
  sim.onOver = () => { over++; sim.restart({ weather: fixedWeather('clear', 12) }); };
  for (let i = 0; i < 6 && w.phase === 'battle'; i++) {
    sim.destroy(field(sim, 'r', 't34_85', 0, 0, 0).id, 'crew', 'b');
    run(sim, 0.1);
  }
  assert.deepEqual([w.phase, w.winner, w.endReason], ['ended', 'blue', 'tickets']);
  assert.match(sim.spawn('r', 't34_85', GROUND)!, /over/);
  const time = w.time;
  run(sim, 21.2);
  assert.deepEqual([over, w.phase, w.weatherPlan.name, w.vehicles.size, w.players.get('b')!.kills], [1, 'warmup', 'Clear', 0, 0]);
  assert.ok(w.time > time);
  assert.equal(sim.spawn('b', 't34_85', GROUND), null);
  assert.ok(vehicleOf(sim, 'b').id > v.id, 'ids are never reused');
});

test('a player who leaves takes the vehicle out of the battle', () => {
  const { sim } = duel('ww2'), v = field(sim, 'b', 'tiger1', 0, 900, 0);
  sim.removePlayer('b');
  assert.equal(v.alive, false);
  run(sim, 95);
  assert.deepEqual([sim.world.players.size, sim.world.vehicles.size], [1, 0]);
});

test('the next battle starts on whole ground', async () => {
  const map = await createMap('valley', 7), sim = new MatchSim({ era: 'ww2', map, weather: fixedWeather('fair', 17), seed: 1, warmupS: 0 }), spots = [[100, 100], [106, 103], [-340, 220]] as const;
  const by = { playerId: 'b', vehicleId: 0, name: 'Blue', team: 'blue', defId: 'tiger1', weapon: 'x' } as const;
  const heights = () => spots.flatMap(([x, z]) => [map.height(x, z), map.height(x + 1.5, z - 1)]), before = heights();
  for (const [x, z] of spots) explode(core(sim), new Vector3(x, map.height(x, z), z), { tntKg: 250, surface: 'dirt', by, shell: null, skip: -1, dist: 0 });
  assert.ok(sim.world.craters.length === 3 && heights().some((h, i) => h < before[i] - 0.3));
  const spans = map.bridges, over = spans[Math.floor(spans.length / 2)], c = Math.cos(over.yaw), s = Math.sin(over.yaw), away = over.length / 2 + 40;
  const crossing = () => JSON.stringify(map.findPath(over.x + c * away, over.z - s * away, over.x - c * away, over.z + s * away)), dry = crossing();
  for (const p of map.props) if (p.kind === 'bridge') destroyProp(core(sim), p.id, [0, -1, 0]);
  assert.notEqual(crossing(), dry, 'round the fallen bridge');
  sim.restart();
  assert.equal(crossing(), dry, 'bots cross the bridge again');
  assert.equal(sim.world.craters.length, 0);
  assert.deepEqual(heights(), before);
  const from = new Vector3(100, before[0] + 50, 100);
  assert.ok(Math.abs(map.raycastTerrain(from, new Vector3(0, -1, 0), 100) - 50) < 0.05);
});
