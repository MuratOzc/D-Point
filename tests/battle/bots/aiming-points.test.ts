import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Vector3 } from 'three';
import { Airframe } from '../../../src/battle/bots/airframe.ts';
import { BotBrain } from '../../../src/battle/bots/index.ts';
import { TICK } from '../../../src/battle/match/index.ts';
import { field, make } from '../../helpers/match-range.ts';

test('two pilots on bombing runs far apart each steer by their own target', (t) => {
  const { sim } = make('ww2'), sides = [-1500, 1500], seen = [0, 0];
  const pilots = sides.map((x, i) => {
    sim.addPlayer(`p${i}`, `P${i}`, true, 'blue');
    sim.addPlayer(`t${i}`, `T${i}`, true, 'red');
    const me = field(sim, `p${i}`, 'p51d', x, 2600, Math.PI, 1000), tank = field(sim, `t${i}`, 'panther_g', x, 0, 0);
    for (const s of me.weapons.slice(2)) s.ammo.fill(0);
    return { id: `p${i}`, me, tank, brain: new BotBrain(`p${i}`, 'veteran', 7 + i) };
  });
  const sight = Airframe.prototype.sight;
  let worst = 0;
  Airframe.prototype.sight = function (c, at: Vector3, d) {
    const i = pilots.findIndex((p) => p.me === c.me);
    seen[i]++;
    worst = Math.max(worst, Math.hypot(at.x - pilots[i].tank.pos.x, at.z - pilots[i].tank.pos.z));
    return sight.call(this, c, at, d);
  };
  try {
    for (let n = 0; n < 45 / TICK; n++) {
      for (const p of pilots) {
        if (!p.me.alive) continue;
        const { input, actions } = p.brain.think(sim, TICK);
        sim.setInput(p.id, input);
        for (const a of actions) sim.act(p.id, a);
      }
      sim.step(TICK);
      sim.drainEvents();
    }
  } finally { Airframe.prototype.sight = sight; }
  t.diagnostic(`${seen.join(' and ')} looks, at most ${worst.toFixed(0)} m from the own target`);
  assert.ok(seen.every((n) => n > 60), `${seen.join(' and ')} looks`);
  assert.ok(worst < 200, `a pilot steered by a point ${worst.toFixed(0)} m from his target`);
});
