import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { VehicleId } from '../../src/core/types/ids.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { BotBrain } from '../../src/battle/bots/index.ts';
import { MatchSim, TICK, neutralInput } from '../../src/battle/match/index.ts';
import { createMap } from '../helpers/maps.ts';
import { fixedWeather } from '../../src/world/weather.ts';

const map = await createMap('valley', 5), field = map.spawns.blue.airfield;
const along = (v: VehicleState) => (v.pos.x - field.x) * Math.sin(field.yaw) + (v.pos.z - field.z) * Math.cos(field.yaw);
function strip(...names: string[]) {
  const sim = new MatchSim({ era: 'modern', map, weather: fixedWeather('clear', 12), seed: 5, warmupS: 0 });
  for (const n of names) { sim.addPlayer(n, n, true, 'blue'); sim.world.players.get(n)!.sp = 5000; }
  return sim;
}
const planeOf = (sim: MatchSim, id: string) => sim.world.vehicles.get(sim.world.players.get(id)!.vehicleId!)!;

test('nobody is put on the runway in front of an aircraft that is already rolling', () => {
  const sim = strip('first', 'second');
  assert.equal(sim.spawn('first', 'f16c', { point: 'runway' }), null);
  const a = planeOf(sim, 'first'), input = { ...neutralInput(), throttle: 1.1 };
  input.aim.set(0, 0, 1).applyQuaternion(a.quat);
  for (let t = 0; t < 10 && a.vel.length() < 10; t += TICK) { sim.setInput('first', input); sim.step(TICK); }
  assert.ok(a.vel.length() >= 10 && a.grounded);
  let waited = 0;
  while (sim.spawn('second', 'su25', { point: 'runway' }) !== null && waited < 15) { sim.setInput('first', input); sim.step(TICK); waited += TICK; }
  assert.ok(waited < 10, `the runway stays closed for ${waited.toFixed(0)} s`);
  assert.ok(along(planeOf(sim, 'second')) < along(a) - 30, 'the second one stands behind the first');
});

test('bots that get the runway at the same moment all leave it in one piece', () => {
  const ids: VehicleId[] = ['f16c', 'su25', 'a10c', 'su27'], names = ids.map((id) => `bot-${id}`), sim = strip(...names);
  const brains = names.map((n, i) => new BotBrain(n, 'regular', 40 + i));
  names.forEach((n, i) => assert.equal(sim.spawn(n, ids[i]!, { point: 'runway' }), null));
  const planes = names.map((n) => planeOf(sim, n)), up = new Set<string>();
  for (let n = 0; n < 150 / TICK && up.size < ids.length; n++) {
    for (const [i, b] of brains.entries()) if ((n + i) % 3 === 0 && planes[i].alive) { const r = b.think(sim, 3 * TICK); sim.setInput(b.playerId, r.input); for (const a of r.actions) sim.act(b.playerId, a); }
    sim.step(TICK);
    for (const v of planes) { assert.ok(v.alive, `${v.defId} lost on the runway: ${v.deathCause}`); if (v.pos.y > map.height(v.pos.x, v.pos.z) + 60) up.add(v.defId); }
  }
  assert.deepEqual([...up].sort(), [...ids].sort());
});
