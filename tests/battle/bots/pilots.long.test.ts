import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Quaternion, Vector3 } from 'three';
import type { AirDef } from '../../../src/core/types/vehicles.ts';
import type { Team, VehicleId } from '../../../src/core/types/ids.ts';
import type { VehicleState } from '../../../src/core/types/state.ts';
import { AIR_IDS, getDef } from '../../../src/content/index.ts';
import { BotBrain, type Difficulty } from '../../../src/battle/bots/index.ts';
import { edge, swoops } from '../../../src/battle/bots/match-up.ts';
import { MatchSim, TICK } from '../../../src/battle/match/index.ts';
import { fixedWeather } from '../../../src/world/weather.ts';
import { createMap } from '../../helpers/maps.ts';

const THINK = 3, UP = new Vector3(0, 1, 0), plane = (id: VehicleId) => getDef(id) as AirDef;
interface Seat { id: VehicleId; team: Team; x: number; y: number; z: number; yaw: number; level?: Difficulty; }
interface Air { sim: MatchSim; v: VehicleState[]; brains: BotBrain[]; run: (seconds: number, each?: () => boolean | void) => void; }

async function air(seats: Seat[], seed: number): Promise<Air> {
  const map = await createMap('valley', 7), sim = new MatchSim({ era: getDef(seats[0].id).era, map, weather: fixedWeather('clear', 12), seed, warmupS: 0, tickets: 100_000 }), w = sim.world;
  const v = seats.map((s, i) => {
    sim.addPlayer(`p${i}`, `P${i}`, true, s.team);
    w.players.get(`p${i}`)!.sp = 5000;
    assert.equal(sim.spawn(`p${i}`, s.id, { point: 'air' }), null);
    const e = w.vehicles.get(w.players.get(`p${i}`)!.vehicleId!)!, speed = e.vel.length();
    e.pos.set(s.x, s.y, s.z);
    e.quat.copy(new Quaternion().setFromAxisAngle(UP, s.yaw));
    e.vel.set(Math.sin(s.yaw) * speed, 0, Math.cos(s.yaw) * speed);
    e.invulnerableUntil = 0;
    return e;
  });
  const brains = seats.map((s, i) => new BotBrain(`p${i}`, s.level ?? 'veteran', seed * 100 + i));
  let n = 0;
  return { sim, v, brains, run: (seconds, each) => {
    for (const end = n + seconds / TICK; n < end; n++) {
      brains.forEach((b, i) => {
        if (!v[i]!.alive || (n + i) % THINK) return;
        const r = b.think(sim, THINK * TICK);
        sim.setInput(`p${i}`, r.input);
        for (const a of r.actions) sim.act(`p${i}`, a);
      });
      sim.step(TICK);
      if (each?.()) return;
    }
  } };
}

test('a pilot reads from the data what his plane is better at', () => {
  const fw = edge(plane('fw190a8'), plane('la7')), k4 = edge(plane('bf109k'), plane('p51d'));
  assert.ok(fw.turn < -0.1 && fw.dive > 0.3 && fw.roll > 0.3 && fw.guns > 0.3, JSON.stringify(fw));
  assert.ok(k4.turn > 0.1, JSON.stringify(k4));
  for (const id of [...AIR_IDS.ww2, ...AIR_IDS.modern]) for (const x of Object.values(edge(plane(id), plane(id)))) assert.equal(Math.abs(x), 0, id);
  assert.ok(swoops(plane('fw190a8')) > swoops(plane('p51d')) && swoops(plane('p51d')) > swoops(plane('bf109k')));
});

test('a Focke-Wulf above a La-7 comes down on it, climbs away and does not follow it round', async (t) => {
  let climbs = 0, circling = 0, time = 0, won = 0, lost = 0;
  for (let k = 1; k <= 8; k++) {
    const a = await air([{ id: 'fw190a8', team: 'blue', x: 0, y: 1900, z: -900, yaw: 0 }, { id: 'la7', team: 'red', x: 0, y: 1200, z: 900, yaw: Math.PI }], k), [fw, la] = a.v as [VehicleState, VehicleState];
    let was = '', n = 0, h = [0, 0];
    a.run(90, () => {
      const plan = String(a.brains[0].debug.plan);
      if (plan === 'away' && was !== 'away') climbs++;
      was = plan;
      if (n++ % 30 === 0) {
        const now = [fw, la].map((v) => Math.atan2(v.vel.x, v.vel.z)), rate = now.map((x, i) => Math.atan2(Math.sin(x - h[i]), Math.cos(x - h[i])) * 2);
        h = now;
        time++;
        if (fw.pos.distanceTo(la.pos) < 1000 && rate.every((x) => Math.abs(x) > 0.15) && rate[0] * rate[1] > 0 && [fw, la].every((v) => Math.abs(v.vel.y) < 0.35 * v.vel.length())) circling++;
      }
      return !fw.alive || !la.alive;
    });
    if (!la.alive) won++;
    if (!fw.alive) lost++;
  }
  t.diagnostic(`${climbs} times away, ${Math.round((100 * circling) / time)} % of the time in circles, ${won} won, ${lost} lost`);
  assert.ok(climbs >= 6 && circling / time < 0.3);
});

test('a hurt pilot on his way home still shakes off whoever is behind him', async () => {
  const a = await air([{ id: 'p51d', team: 'blue', x: 0, y: 1500, z: 0, yaw: 0 }, { id: 'bf109k', team: 'red', x: 0, y: 1500, z: -420, yaw: 0 }], 3), me = a.v[0], i = getDef('p51d').modules.findIndex((m) => m.type === 'engine');
  me.modules[i].hp = me.modules[i].max * 0.12;
  let home = false, shaken = false;
  a.run(12, () => {
    const d = a.brains[0].debug;
    if (d.leg === 'home') home = true;
    if (home && d.mode === 'evade') shaken = true;
    return shaken || !me.alive;
  });
  assert.ok(home && shaken);
});

test('a pilot helps the friend who is being chased', async (t) => {
  let helped = 0;
  for (let k = 1; k <= 6; k++) {
    const a = await air([
      { id: 'p51d', team: 'blue', x: 0, y: 1500, z: 0, yaw: 0 }, { id: 'p51d', team: 'blue', x: 500, y: 1500, z: 1900, yaw: 0.2 },
      { id: 'bf109k', team: 'red', x: 400, y: 1500, z: 1420, yaw: 0.2 }, { id: 'bf109k', team: 'red', x: -900, y: 1500, z: 1300, yaw: Math.PI / 2 },
    ], k);
    let first: unknown = null;
    a.run(8, () => { first = a.brains[0].debug.target; return first !== null; });
    if (first === a.v[2].id) helped++;
  }
  t.diagnostic(`${helped} of 6`);
  assert.ok(helped >= 4);
});

test('against a missile a jet throws flares, leaves the afterburner and turns', async () => {
  const a = await air([{ id: 'f16c', team: 'blue', x: 0, y: 1800, z: 0, yaw: 0 }, { id: 'su27', team: 'red', x: 0, y: 1800, z: -1500, yaw: 0 }], 5), me = a.v[0], full = me.flares;
  let fired = false, dry = false, turned = 0;
  const nose = new Vector3(), was = new Vector3(0, 0, 1);
  a.run(25, () => {
    if ([...a.sim.world.shells.values()].some((s) => s.targetId === me.id)) fired = true;
    if (fired && me.flares < full && !me.afterburner) dry = true;
    if (fired) turned = Math.max(turned, nose.set(0, 0, 1).applyQuaternion(me.quat).angleTo(was)); else was.set(0, 0, 1).applyQuaternion(me.quat);
    return (fired && dry && turned > 0.8) || !me.alive;
  });
  assert.ok(fired && dry && turned > 0.8, `fired ${fired}, dry ${dry}, turned ${turned.toFixed(2)}`);
});

test('an attacker makes at most two runs at one place and does not circle over it', async (t) => {
  const a = await air([{ id: 'hs129', team: 'blue', x: 0, y: 900, z: -2500, yaw: 0 }], 4), { sim } = a, me = a.v[0], z = sim.world.zones[1];
  const tanks: VehicleState[] = [];
  for (let i = 0; i < 3; i++) {
    sim.addPlayer(`t${i}`, `T${i}`, true, 'red');
    sim.world.players.get(`t${i}`)!.sp = 5000;
    assert.equal(sim.spawn(`t${i}`, 't34_85', { point: 1 }), null);
    const v = sim.world.vehicles.get(sim.world.players.get(`t${i}`)!.vehicleId!)!;
    v.pos.set(z.x + i * 25, sim.map.height(z.x + i * 25, z.z), z.z);
    tanks.push(v);
  }
  for (const s of me.weapons.slice(3)) s.ammo.fill(0);
  let runs = 0, was = '', near = 0, n = 0;
  const at: number[] = [];
  a.run(240, () => {
    const mode = String(a.brains[0].debug.mode);
    if (mode === 'egress' && was === 'attack') { runs++; at.push(sim.world.time); }
    was = mode;
    n++;
    if (Math.hypot(me.pos.x - z.x, me.pos.z - z.z) < 700) near++;
    return !tanks.some((v) => v.alive);
  });
  t.diagnostic(`${runs} runs at ${at.map((x) => x.toFixed(0)).join(', ')} s, ${Math.round((100 * near) / n)} % of the time within 700 m`);
  assert.ok(me.alive && (runs >= 2 || !tanks.some((v) => v.alive)) && near / n < 0.35);
  for (let i = 2; i < at.length; i++) assert.ok(at[i]! - at[i - 2]! > 40, 'three runs in a row');
});

test('no aircraft leaves the battle area, however wide it turns', async () => {
  for (const era of ['ww2', 'modern'] as const) for (const id of AIR_IDS[era]) {
    if (plane(id).rotor) continue;
    const a = await air([{ id, team: 'blue', x: 0, y: 2000, z: 3500, yaw: 0 }], 2), me = a.v[0], half = a.sim.map.airHalf;
    let out = 0;
    a.run(60, () => { out = Math.max(out, Math.abs(me.pos.x), Math.abs(me.pos.z)); });
    assert.ok(me.alive && out < half, `${id}: ${out.toFixed(0)} of ${half} m`);
  }
});

test('better pilots win more in the same plane', async (t) => {
  let won = 0, lost = 0;
  for (let k = 1; k <= 60; k++) {
    const swap = k % 2 === 0, half = k % 4 < 2 ? 750 : 1250, a = await air([
      { id: 'f16c', team: 'blue', x: 0, y: 1400, z: -half, yaw: 0, level: swap ? 'recruit' : 'veteran' }, { id: 'f16c', team: 'red', x: 0, y: 1400, z: half, yaw: Math.PI, level: swap ? 'veteran' : 'recruit' },
    ], 20 + k), [good, bad] = swap ? [a.v[1], a.v[0]] : [a.v[0], a.v[1]];
    a.run(120, () => !good.alive || !bad.alive);
    if (!bad.alive) won++;
    if (!good.alive) lost++;
  }
  t.diagnostic(`veterans won ${won}, lost ${lost}`);
  assert.ok(won > lost * 1.3 && won >= 25);
});
