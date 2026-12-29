import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { Rng } from '../../../src/core/math.ts';
import type { BattleMap } from '../../../src/world/types.ts';
import type { Era, VehicleId } from '../../../src/core/types/ids.ts';
import type { GroundDef } from '../../../src/core/types/vehicles.ts';
import type { VehicleState } from '../../../src/core/types/state.ts';
import type { WeatherKind } from '../../../src/core/types/weather.ts';
import { AIR_IDS, getAir, getDef } from '../../../src/content/index.ts';
import { BotBrain, type Difficulty } from '../../../src/battle/bots/index.ts';
import { boardOf } from '../../../src/battle/bots/board.ts';
import type { Ctx } from '../../../src/battle/bots/context.ts';
import { Driver } from '../../../src/battle/bots/driver.ts';
import { natureOf } from '../../../src/battle/bots/nature.ts';
import { SKILLS } from '../../../src/battle/bots/skill.ts';
import { MatchSim, TICK, neutralInput } from '../../../src/battle/match/index.ts';
import { createMap } from '../../helpers/maps.ts';
import { mapOf } from '../../helpers/survey.ts';
import { describe as summary, runBattle, type BattleStats } from '../../helpers/battle.ts';
import { fixedWeather } from '../../../src/world/weather.ts';
import { duel, field } from '../../helpers/match-range.ts';

const THINK = 3;
const EIGHT_MINUTES = 480;
const valleyMap = mapOf('valley');
const total = (list: BattleStats[], f: (s: BattleStats) => number) => list.reduce((a, s) => a + f(s), 0);

for (const era of ['ww2', 'modern'] as const) {
  test(`${era}: bots fight a believable eight minutes`, async (t) => {
    const runs: BattleStats[] = [];
    for (const seed of [5, 7]) {
      const s = runBattle({ map: await valleyMap(), era, seed, seconds: EIGHT_MINUTES });
      t.diagnostic(`\n${summary(`${era} seed ${seed}`, s)}`);
      assert.ok(s.shooters >= s.bots * 0.7, `only ${s.shooters}/${s.bots} bots fired`);
      assert.ok(s.kills.blue > 0 && s.kills.red > 0, `kills ${s.kills.blue}/${s.kills.red}`);
      assert.ok(s.stuckBots <= 1, `${s.stuckBots} bots stuck for more than 20 s`);
      runs.push(s);
    }
    assert.ok(total(runs, (s) => s.sitesTaken) >= runs.length * 2, 'at least two sites change hands per battle');
    assert.ok(total(runs, (s) => s.stuckBots) < 0.05 * total(runs, (s) => s.bots), 'under 5 % of bots stuck');
    assert.ok(total(runs, (s) => s.airSpawns) > 0, 'somebody flies');
    assert.ok(total(runs, (s) => s.airCrashes) <= 1 + 0.1 * total(runs, (s) => s.airSpawns), 'aircraft rarely fly into the ground');
    assert.ok(total(runs, (s) => s.thinkMs) / runs.length < 1.5, 'the whole field of bots thinks within 1.5 ms a tick');
  });
}

async function gunnery(level: Difficulty, era: Era, shooter: VehicleId, target: VehicleId, range: number, trials: number, weather: WeatherKind = 'clear') {
  const map = await valleyMap(), eye = new Vector3(), mark = new Vector3();
  let first = 0, hits = 0, shots = 0, opened = 0;
  for (let k = 0; k < trials; k++) {
    const sim = new MatchSim({ era, map, weather: fixedWeather(weather, 12), seed: k + 1, warmupS: 0 }), w = sim.world, up = new Vector3();
    sim.addPlayer('gunner', 'Gunner', true, 'blue');
    sim.addPlayer('mark', 'Mark', true, 'red');
    for (const p of w.players.values()) p.sp = 3000;
    assert.equal(sim.spawn('gunner', shooter, { point: 1 }), null);
    assert.equal(sim.spawn('mark', target, { point: 1 }), null);
    const a = w.vehicles.get(w.players.get('gunner')!.vehicleId!)!, b = w.vehicles.get(w.players.get('mark')!.vehicleId!)!;
    let x = 0, z = 0, az = 0;
    for (let i = 0; i < 4000; i++) {
      x = Math.sin(i * 12.9898 + k) * 900;
      z = Math.sin(i * 78.233 + k * 3) * 900;
      az = Math.atan2(-x, -z);
      eye.set(x, map.height(x, z) + 2.2, z);
      const tx = x + Math.sin(az) * range, tz = z + Math.cos(az) * range;
      mark.set(tx, map.height(tx, tz) + 1.2, tz);
      if (eye.y > map.waterLevel + 4 && map.normal(x, z, up).y > 0.99 && map.normal(tx, tz, up).y > 0.99 && map.visible(eye, mark, w.destroyed)) break;
    }
    const pin = (v: VehicleState, px: number, pz: number, yaw: number) => { v.pos.set(px, map.height(px, pz), pz); v.vel.set(0, 0, 0); v.angVel.set(0, 0, 0); v.quat.setFromAxisAngle(new Vector3(0, 1, 0), yaw); };
    const brain = new BotBrain('gunner', level, 1000 + k), parked = { throttle: 0, steer: 0, brake: true };
    let fired = 0, hit = false, end = 45 / TICK;
    pin(a, x, z, az);
    pin(b, mark.x, mark.z, az + Math.PI * 0.75);
    sim.setInput('mark', { ...neutralInput(), brake: true });
    for (let n = 0; n < end && a.alive && b.alive; n++) {
      b.invulnerableUntil = brain.debug.target === b.id ? Infinity : 0;
      if (n % THINK === 0) { const r = brain.think(sim, THINK * TICK); sim.setInput('gunner', { ...r.input, ...parked, fire: r.input.fire && fired < 5 }); for (const q of r.actions) if (q.type !== 'artillery') sim.act('gunner', q); }
      sim.step(TICK);
      for (const e of sim.drainEvents()) {
        if (e.t === 'shot' && e.vehicleId === a.id && e.weapon === 0 && ++fired === 5) end = n + 2 / TICK;
        if (e.t === 'hit' && e.report.shooterId === a.id && e.report.victimId === b.id && e.report.shellType !== 'MG') { hits++; if (fired === 1 && !hit) first++; hit = true; }
      }
    }
    shots += fired;
    if (fired) opened++;
  }
  return { first: first / Math.max(1, opened), later: (hits - first) / Math.max(1, shots - opened), shots };
}

const AGREED = { cook: [0.1, 0.15], recruit: [0.25, 0.4], regular: [0.45, 0.6], veteran: [0.65, 0.8] } as const;
for (const level of ['cook', 'recruit', 'regular', 'veteran'] as const) {
  test(`a ${level} hits a standing tank at 800 m as often as agreed`, async (t) => {
    let first = 0, later = 0;
    for (const [era, shooter, target] of [['ww2', 't34_85', 'tiger1'], ['modern', 'centauro', 't90m']] as const) {
      const r = await gunnery(level, era, shooter, target, 800, 60);
      t.diagnostic(`${shooter}: first round ${(100 * r.first).toFixed(0)} %, later ${(100 * r.later).toFixed(0)} %, ${r.shots} rounds`);
      assert.ok(r.shots > 60, `${shooter} only fired ${r.shots} rounds`);
      first += r.first / 2;
      later += r.later / 2;
    }
    assert.ok(Math.abs(first - AGREED[level][0]) < 0.12, `first ${first.toFixed(2)}`);
    assert.ok(Math.abs(later - AGREED[level][1]) < 0.1, `later ${later.toFixed(2)}`);
  });
}

test('snow hides a tank from bots, less so from thermal sights', async (t) => {
  const shots = async (era: Era, shooter: VehicleId, target: VehicleId, weather: WeatherKind) => (await gunnery('veteran', era, shooter, target, 600, 8, weather)).shots;
  const ww2 = [await shots('ww2', 't34_85', 'tiger1', 'clear'), await shots('ww2', 't34_85', 'tiger1', 'blizzard')], modern = await shots('modern', 'centauro', 't90m', 'blizzard');
  t.diagnostic(`600 m, 8 meetings: ${ww2[0]} rounds in clear air, ${ww2[1]} in a blizzard, ${modern} with thermal sights in a blizzard`);
  assert.ok(ww2[0] > 15 && ww2[1] === 0 && modern > 5);
});

test('bots do not gang up on a human', async (t) => {
  const map = await valleyMap(), sim = new MatchSim({ era: 'modern', map, weather: fixedWeather('clear', 12), seed: 5 }), w = sim.world, brains: BotBrain[] = [];
  for (let i = 0; i < 20; i++) {
    sim.addPlayer(`p${i}`, `P ${i}`, i !== 0, i % 2 ? 'red' : 'blue');
    brains.push(new BotBrain(`p${i}`, 'regular', 500 + i));
  }
  let worst = 0, watched = 0, engaged = 0;
  for (let n = 0; n < 360 / TICK; n++) {
    brains.forEach((b, i) => {
      const p = w.players.get(b.playerId)!, v = p.vehicleId === null ? undefined : w.vehicles.get(p.vehicleId);
      if (!v?.alive) { if (w.time >= p.respawnAt) { const c = b.chooseSpawn(sim); sim.spawn(p.id, i ? c.defId : 'm1a2', i ? c.opts : { point: 1 }); } return; }
      if ((n + i) % THINK) return;
      const r = b.think(sim, THINK * TICK);
      sim.setInput(p.id, r.input);
      for (const a of r.actions) sim.act(p.id, a);
    });
    sim.step(TICK);
    sim.drainEvents();
    const human = w.players.get('p0')!.vehicleId;
    if (human === null || !w.vehicles.get(human)?.alive) continue;
    const on = brains.filter((b) => b.debug.target === human).map((b) => w.vehicles.get(w.players.get(b.playerId)!.vehicleId!)).filter((v) => v?.alive && getDef(v.defId).kind === 'ground').length;
    worst = Math.max(worst, on);
    watched++;
    if (on) engaged++;
  }
  t.diagnostic(`human engaged ${((100 * engaged) / watched).toFixed(0)} % of the time, at most ${worst} ground bots at once`);
  assert.ok(engaged > 0, 'the enemy does fight the human');
  assert.ok(worst <= 2, `${worst} bots on one human`);
});

test('line-ups open with tanks only; later the sky is neither empty nor full', async (t) => {
  for (const era of ['ww2', 'modern'] as const) for (const rich of [false, true]) {
    const seen = new Set<string>();
    let ground = 0, air = 0, wave = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const sim = new MatchSim({ era, map: await valleyMap(), weather: fixedWeather('clear', 12), seed }), w = sim.world;
      for (let i = 0; i < 20; i++) { sim.addPlayer(`b${i}`, `B ${i}`, true, i % 2 ? 'red' : 'blue'); if (rich) w.players.get(`b${i}`)!.sp = 1500; }
      for (let i = 0; i < 20; i++) {
        const c = new BotBrain(`b${i}`, 'veteran', seed * 50 + i).chooseSpawn(sim);
        assert.equal(sim.spawn(`b${i}`, c.defId, c.opts), null);
        assert.ok(!c.opts.nuke);
        seen.add(c.defId);
      }
      for (const team of ['blue', 'red'] as const) {
        const planes = [...w.vehicles.values()].filter((v) => v.team === team && getDef(v.defId).kind === 'air').length;
        assert.ok(planes <= (rich ? 3 : 0), `${planes} aircraft in one team`);
        air += planes;
        ground += 10 - planes;
        wave++;
      }
    }
    t.diagnostic(`${era}, ${rich ? 'rich' : 'opening'}: ${(ground / wave).toFixed(1)} ground and ${(air / wave).toFixed(1)} air per ten, ${seen.size} vehicle types`);
    assert.ok(ground / wave >= 7 && seen.size >= (rich ? 9 : 6));
    if (rich) assert.ok(air / wave >= 0.8);
  }
});

test('same seeds, same battle', async () => {
  const run = async () => {
    const s = runBattle({ map: await valleyMap(), era: 'modern', seed: 3, seconds: 90 });
    return JSON.stringify([s.shots, s.kills, s.gunHits, s.spawns, s.captures, s.tickets]);
  };
  assert.equal(await run(), await run());
});

test('a battle leaves nothing behind for the next one on the same map', async () => {
  const map = await valleyMap();
  const run = (era: Era, seconds: number): string[] => {
    const seen: string[] = [];
    runBattle({ map, era, seed: 3, seconds, onTick: ({ world: w }) => { if (seen.length < Math.floor(w.time)) seen.push(JSON.stringify([...w.vehicles.values()].map((v) => [v.id, v.defId, v.pos, v.vel, v.quat, v.turretYaw, v.gunPitch]))); } });
    return seen;
  };
  const first = run('modern', 90);
  run('ww2', 240);
  const again = run('modern', 90), at = first.findIndex((s, i) => s !== again[i]);
  assert.ok(first.length >= 89 && at < 0, `the second battle differs from second ${at + 1} on`);
});

test('every aircraft, once empty, lands on its own field, is served and takes off again', async () => {
  let n = 0;
  for (const era of ['ww2', 'modern'] as const) for (const id of AIR_IDS[era]) {
    const sim = new MatchSim({ era, map: await valleyMap(), weather: fixedWeather('clear', 12), seed: 1, warmupS: 0 }), w = sim.world, brain = new BotBrain('pilot', 'regular', 5);
    sim.addPlayer('pilot', 'Pilot', true, n++ % 2 ? 'red' : 'blue');
    w.players.get('pilot')!.sp = 3000;
    assert.equal(sim.spawn('pilot', id, { point: getAir(id).rotor ? 1 : 'air' }), null);
    const v = w.vehicles.get(w.players.get('pilot')!.vehicleId!)!, load = JSON.stringify(v.weapons.map((s) => s.ammo));
    let landed = false, back = false;
    for (let n = 0; n < 420 / TICK && v.alive && !back; n++) {
      if (n === Math.round(40 / TICK)) for (const s of v.weapons) s.ammo.fill(0);
      if (n % THINK === 0) { const r = brain.think(sim, THINK * TICK); sim.setInput('pilot', r.input); for (const a of r.actions) sim.act('pilot', a); }
      sim.step(TICK);
      if (v.grounded && v.vel.length() < 1) landed = true;
      back = landed && !v.grounded && JSON.stringify(v.weapons.map((s) => s.ammo)) === load;
    }
    assert.ok(v.alive && landed && back, `${id}: alive ${v.alive}, landed ${landed}, back in the air ${back}`);
  }
});

test('a missile carrier stops to launch and stays on its target until the missile is down', (t) => {
  let launches = 0, left = 0, moved = 0;
  for (let k = 0; k < 6; k++) {
    const { sim } = duel('modern'), w = sim.world, brain = new BotBrain('b', 'regular', 40 + k), held = new Map<number, number>();
    sim.addPlayer('r2', 'Red 2', false, 'red');
    const me = field(sim, 'b', 'bmp2m', 0, 1100, Math.PI);
    field(sim, 'r', 'm1a2', -60, 100, 0.6);
    field(sim, 'r2', 'leopard2a7', 90, 0, -0.6);
    for (let n = 0; n < 40 / TICK && me.alive; n++) {
      if (n % THINK === 0) { const r = brain.think(sim, THINK * TICK); sim.setInput('b', r.input); for (const a of r.actions) if (a.type !== 'artillery') sim.act('b', a); }
      sim.step(TICK);
      sim.drainEvents();
      for (const s of w.shells.values()) {
        if (s.ownerId !== me.id || s.def.type !== 'ATGM') continue;
        if (!held.has(s.id)) { held.set(s.id, brain.debug.target as number); launches++; }
        if (!w.vehicles.get(held.get(s.id)!)?.alive) continue;
        if (brain.debug.target !== held.get(s.id)) left++;
        if (me.vel.length() * 3.6 > 15) moved++;
      }
    }
  }
  t.diagnostic(`${launches} launches in 6 meetings of 40 s, target left for ${left} ticks, driving for ${moved} ticks`);
  assert.ok(launches >= 12, `${launches} launches`);
  assert.equal(left + moved, 0);
});

type Spot = { x: number; z: number };
const arrives = (map: BattleMap, defId: VehicleId, from: Spot, to: Spot, yaw: number, seconds: number, n: number) => {
  const def = getDef(defId) as GroundDef, sim = new MatchSim({ era: def.era, map, weather: fixedWeather('clear', 12), seed: n, warmupS: 0 }), w = sim.world;
  sim.addPlayer('d', 'D', true, 'blue');
  assert.equal(sim.spawn('d', defId, { point: 1 }), null);
  const me = w.vehicles.get(w.players.get('d')!.vehicleId!)!, input = neutralInput(), driver = new Driver((n % 9) - 4);
  me.pos.set(from.x, map.height(from.x, from.z) + 0.1, from.z);
  me.quat.setFromAxisAngle(new Vector3(0, 1, 0), yaw);
  const c: Ctx<GroundDef> = { sim, world: w, map, board: boardOf(sim), me, def, skill: SKILLS.regular, nature: natureOf(1), difficulty: 'regular', rng: new Rng(n), playerId: 'd', now: 0, dt: TICK * THINK, input, actions: [] };
  for (let k = 0; k < seconds / TICK; k++) {
    if (k % THINK === 0) { c.now = w.time; boardOf(sim); driver.go(c, { ...to, speed: 0.8, arrive: 9 }); sim.setInput('d', input); }
    sim.step(TICK);
    sim.drainEvents();
    if (Math.hypot(me.pos.x - to.x, me.pos.z - to.z) < 10) return true;
  }
  return false;
};

test('bots find their way from the front of a house to its back', async (t) => {
  const missed: string[] = [];
  let tried = 0;
  for (const [id, defId] of [['valley', 'm1a2'], ['city', 'sherman76']] as const) {
    const map = await createMap(id);
    for (const [n, b] of map.buildings!.entries()) {
      if (b.shape.open || Math.min(b.shape.half[0], b.shape.half[2]) < 4 || Math.max(Math.abs(b.x), Math.abs(b.z)) > map.groundHalf - 80 || n % 3) continue;
      const at = (k: number) => ({ x: b.x + Math.sin(b.yaw) * k, z: b.z + Math.cos(b.yaw) * k }), from = at(b.shape.half[2] + 6), to = at(-b.shape.half[2] - 14);
      if (!map.open(from.x, from.z, from.x, from.z) || !map.open(to.x, to.z, to.x, to.z) || tried >= (id === 'valley' ? 25 : 50)) continue;
      let way = 0, last = from;
      for (const p of map.findPath(from.x, from.z, to.x, to.z)) { way += Math.hypot(p.x - last.x, p.z - last.z); last = p; }
      if (way > 140) continue;
      tried++;
      if (!arrives(map, defId, from, to, b.yaw + Math.PI / 2, 75, n + 1)) missed.push(`${id} ${defId} house ${n}`);
    }
  }
  t.diagnostic(`${tried - missed.length} of ${tried}`);
  assert.ok(tried >= 50 && missed.length <= tried * 0.05, `${missed.length} of ${tried} never got round: ${missed.join(', ')}`);
});

test('bots drive round banks of sand they cannot climb and through water that carries them', async () => {
  const desert = await createMap('desert'), valley = await valleyMap();
  assert.ok(arrives(desert, 't90m', { x: -155.1, z: 933.6 }, { x: -281.3, z: 1161 }, 1.07, 159, 13), 'desert, bank of 2.7 m');
  const west = Array.from({ length: 12 }, (_, k) => arrives(desert, 't90m', { x: -341.7 + Math.sin(k * 2.4) * k * 0.08, z: 1.7 + Math.cos(k * 2.4) * k * 0.08 }, { x: -500.3, z: -97.4 }, 5.72 + Math.sin(k) * 0.2, 125, k + 1)).filter(Boolean).length;
  assert.ok(west >= 3, `desert, bank west of the middle: ${west} of 12 arrive in time`);
  assert.ok(arrives(valley, 'm1a2', { x: -699.2, z: -188 }, { x: -812.3, z: 123.7 }, 1.23, 280, 75), 'valley, river');
});

test('a bot whose way leads back from the middle of a narrow bridge backs off it', async () => {
  const valley = await valleyMap();
  for (const id of ['su100', 't34_85', 'stug3g', 'tiger1'] as const) assert.ok(arrives(valley, id, { x: -838, z: -639 }, { x: -760, z: -626 }, -Math.PI / 2, 60, 5), id);
});
