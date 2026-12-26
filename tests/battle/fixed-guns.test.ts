import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEG, wrapPi } from '../../src/core/math.ts';
import type { GroundDef } from '../../src/core/types/vehicles.ts';
import type { VehicleId } from '../../src/core/types/ids.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { GROUND_IDS, getDef } from '../../src/content/index.ts';
import { BotBrain } from '../../src/battle/bots/index.ts';
import { arcOf, headingTo, yawOf } from '../../src/battle/bots/context.ts';
import { TICK, type MatchSim } from '../../src/battle/match/index.ts';
import { aimAt, duel, field, inputOf, type Range } from '../helpers/match-range.ts';

const defOf = (id: VehicleId) => getDef(id) as GroundDef;
const FIXED = [...GROUND_IDS.ww2, ...GROUND_IDS.modern].filter((id) => arcOf(defOf(id)) > 0), MARK: VehicleId = 'tiger1';
const off = (me: VehicleState, at: VehicleState) => Math.abs(wrapPi(headingTo(me.pos, at.pos) - yawOf(me)));

interface Scene { sim: MatchSim; map: Range; me: VehicleState; mark: VehicleState; brain: BotBrain; }
function scene(id: VehicleId, yaw: number, seed: number): Scene {
  const { sim, map } = duel('ww2'), mark = field(sim, 'r', MARK, 0, 100, 0), me = field(sim, 'b', id, 0, 500, yaw);
  return { sim, map, me, mark, brain: new BotBrain('b', 'regular', seed) };
}
function play({ sim, me, brain }: Scene, seconds: number, each: (t: number, shots: number) => boolean | void) {
  for (let n = 0, shots = 0; n < seconds / TICK && me.alive; n++) {
    if (n % 3 === 0) { const r = brain.think(sim, 3 * TICK); sim.setInput('b', r.input); for (const a of r.actions) if (a.type !== 'artillery') sim.act('b', a); }
    sim.step(TICK);
    for (const e of sim.drainEvents()) if (e.t === 'shot' && e.vehicleId === me.id && e.weapon === 0) shots++;
    if (each(n * TICK, shots)) return;
  }
}
const shield = (s: Scene) => { if (s.brain.debug.seen) s.mark.invulnerableUntil = Infinity; s.me.invulnerableUntil = Infinity; };

test('only guns in the hull count as fixed, not turrets and gun rings', () => {
  assert.ok(FIXED.includes('jagdpanther') && FIXED.includes('stug3g'));
  for (const id of ['tiger1', 'm18', 'nkl26', 'nkl42'] as const) assert.equal(arcOf(defOf(id)), 0, id);
});

for (const id of FIXED) {
  test(`${id}: turns the hull onto the enemy and keeps it there from shot to shot`, (t) => {
    const s = scene(id, Math.PI + 70 * DEG, 11), arc = arcOf(defOf(id)), from = s.me.pos.clone();
    let there = -1, seen = 0, held = 0, fired = 0;
    play(s, 90, (now, shots) => {
      shield(s);
      fired = shots;
      if (!s.brain.debug.seen) return;
      if (there < 0 && off(s.me, s.mark) < arc) there = now;
      if (there >= 0) { seen++; if (off(s.me, s.mark) < arc) held++; }
    });
    const reload = defOf(id).weapons[0].reloadS, due = Math.floor((90 - there) / (reload + 6));
    t.diagnostic(`on target after ${there.toFixed(1)} s, then ${((100 * held) / seen).toFixed(0)} % of the time, ${fired} shots, ${due} due, moved ${s.me.pos.distanceTo(from).toFixed(1)} m`);
    assert.ok(there >= 0 && there < 15 && held >= seen * 0.98, `${there} s, ${held} of ${seen}`);
    assert.ok(fired >= due, `${fired} shots, ${due} due`);
    assert.ok(s.me.pos.distanceTo(from) < 15);
  });

  test(`${id}: backs off along its line of fire`, (t) => {
    const s = scene(id, Math.PI, 12), arc = arcOf(defOf(id)), open = s.map.visible.bind(s.map);
    s.map.visible = (a, b) => Math.max(a.z, b.z) < 512 && open(a, b);
    let back = 0, worst = 0;
    play(s, 60, () => {
      shield(s);
      aimAt(s.sim, s.mark, s.me.pos, 0.02);
      inputOf(s.sim, 'r').fire = true;
      back = Math.max(back, s.me.pos.z - 500);
      worst = Math.max(worst, off(s.me, s.mark));
    });
    t.diagnostic(`${back.toFixed(1)} m back, bow at most ${(worst / DEG).toFixed(0)} degrees off`);
    assert.ok(back > 8, `${back} m`);
    assert.ok(worst < arc * 2, `${worst / DEG} degrees off`);
  });

  test(`${id}: turns at once towards fire from the flank`, (t) => {
    const s = scene(id, Math.PI, 13), def = defOf(id);
    s.sim.addPlayer('f', 'Flank', false, 'red');
    let flank: VehicleState | null = null, at = 0, took = -1;
    play(s, 60, (now, shots) => {
      shield(s);
      if (!flank && shots > 0) { flank = field(s.sim, 'f', MARK, 180, s.me.pos.z, -Math.PI / 2); at = now; }
      if (!flank) return;
      aimAt(s.sim, flank, s.me.pos, 0.03);
      inputOf(s.sim, 'f').fire = true;
      if (off(s.me, flank) < arcOf(def)) took = now - at;
      return took >= 0;
    });
    const turn = 90 / def.hullTraverseDegS;
    t.diagnostic(`${took.toFixed(1)} s, the turn alone ${turn.toFixed(1)} s`);
    assert.ok(took >= 0 && took < turn + 9, `${took} s`);
  });
}
