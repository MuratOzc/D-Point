import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { DEG, Rng } from '../../../src/core/math.ts';
import type { GroundDef } from '../../../src/core/types/vehicles.ts';
import { getDef } from '../../../src/content/index.ts';
import { boardOf } from '../../../src/battle/bots/board.ts';
import type { Ctx } from '../../../src/battle/bots/context.ts';
import { Driver } from '../../../src/battle/bots/driver.ts';
import { natureOf } from '../../../src/battle/bots/nature.ts';
import { SKILLS } from '../../../src/battle/bots/skill.ts';
import { MatchSim, TICK, neutralInput } from '../../../src/battle/match/index.ts';
import { fixedWeather } from '../../../src/world/weather.ts';
import { tiltOf } from '../../helpers/dynamics.ts';
import { createMap } from '../../helpers/maps.ts';

const THINK = 3, UP = new Vector3(0, 1, 0), GATE = [604, -8] as const;

test('tanks leave the quarry of the valley by its road, not over the lip beside it', async (t) => {
  const map = await createMap('valley'), def = getDef('t34_85') as GroundDef, tilts: number[] = [];
  for (const [x, z, lane] of [[712, -34, -8], [700, 8, 0], [700, 8, 8], [704, 20, 8], [742, -10, 8]] as const) {
    const sim = new MatchSim({ era: def.era, map, weather: fixedWeather('clear', 12), seed: 1, warmupS: 0 }), w = sim.world, input = neutralInput(), driver = new Driver(lane), [first] = map.findPath(x, z, ...GATE);
    sim.addPlayer('d', 'D', true, 'blue');
    assert.equal(sim.spawn('d', def.id, { point: 1 }), null);
    const me = w.vehicles.get(w.players.get('d')!.vehicleId!)!;
    me.pos.set(x, map.height(x, z) + 0.1, z);
    me.quat.setFromAxisAngle(UP, Math.atan2(first.x - x, first.z - z));
    const c: Ctx<GroundDef> = { sim, world: w, map, board: boardOf(sim), me, def, skill: SKILLS.regular, nature: natureOf(1), difficulty: 'regular', rng: new Rng(1), playerId: 'd', now: 0, dt: TICK * THINK, input, actions: [] };
    let tilt = 0, there = false;
    for (let k = 0; k < 60 / TICK && !there; k++) {
      if (k % THINK === 0) { c.now = w.time; boardOf(sim); driver.go(c, { x: GATE[0], z: GATE[1], speed: 0.8, arrive: 9 }); sim.setInput('d', input); }
      sim.step(TICK);
      sim.drainEvents();
      if (k > 60) tilt = Math.max(tilt, tiltOf(me) / DEG);
      there = Math.hypot(me.pos.x - GATE[0], me.pos.z - GATE[1]) < 10;
    }
    assert.ok(there, `no arrival from ${x},${z}`);
    tilts.push(tilt);
  }
  t.diagnostic(`tilted ${tilts.map((a) => a.toFixed(0)).join(', ')} degrees`);
  assert.ok(Math.max(...tilts) < 20, `tilted ${tilts.map((a) => a.toFixed(0)).join(', ')} degrees`);
});
