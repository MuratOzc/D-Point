import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Quaternion, Vector3 } from 'three';
import type { AirDef, GroundDef } from '../../../src/core/types/vehicles.ts';
import type { ControlInput } from '../../../src/core/types/input.ts';
import type { VehicleId } from '../../../src/core/types/ids.ts';
import type { VehicleState } from '../../../src/core/types/state.ts';
import { getDef } from '../../../src/content/index.ts';
import { BotBrain, type Difficulty } from '../../../src/battle/bots/index.ts';
import { armsFor, gunWays } from '../../../src/battle/bots/strike.ts';
import { MatchSim, TICK } from '../../../src/battle/match/index.ts';
import { fixedWeather } from '../../../src/world/weather.ts';
import { createMap } from '../../helpers/maps.ts';

const THINK = 3, UP = new Vector3(0, 1, 0);
const shellOf = (id: VehicleId) => getDef(id).weapons[0].ammo[0].shell;
interface Range { sim: MatchSim; me: VehicleState; tanks: VehicleState[]; brain: BotBrain; add: (id: VehicleId, x: number, y: number, z: number, yaw: number) => VehicleState; run: (seconds: number, each?: () => boolean | void) => void; kills: () => number; firing: () => boolean; }

async function range(id: VehicleId, tank: VehicleId, spots: [x: number, z: number][], o: { seed?: number; level?: Difficulty; drive?: number; y?: number; z?: number } = {}): Promise<Range> {
  const seed = o.seed ?? 1, map = await createMap('desert', 42), sim = new MatchSim({ era: getDef(id).era, map, weather: fixedWeather('clear', 12), seed, warmupS: 0, tickets: 100_000 }), w = sim.world, z = w.zones[1];
  const add = (what: VehicleId, x: number, y: number, at: number, yaw: number, name = 'p', team: 'blue' | 'red' = 'blue') => {
    sim.addPlayer(name, name, true, team);
    w.players.get(name)!.sp = 5000;
    assert.equal(sim.spawn(name, what, { point: getDef(what).kind === 'air' ? 'air' : 1 }), null);
    const v = w.vehicles.get(w.players.get(name)!.vehicleId!)!, speed = v.vel.length();
    v.pos.set(x, y, at);
    v.quat.copy(new Quaternion().setFromAxisAngle(UP, yaw));
    v.vel.set(Math.sin(yaw) * speed, 0, Math.cos(yaw) * speed);
    v.invulnerableUntil = 0;
    return v;
  };
  const me = add(id, z.x, map.height(z.x, z.z) + (o.y ?? 1000), z.z - (o.z ?? 2600), 0);
  const tanks = spots.map(([x, q], i) => add(tank, z.x + x, map.height(z.x + x, z.z + q), z.z + q, 1.2, `t${i}`, 'red'));
  const brain = new BotBrain('p', o.level ?? 'veteran', seed * 100);
  const go: ControlInput = { throttle: o.drive ?? 0, steer: 0, brake: !o.drive, aim: new Vector3(0, 0, 1), pitch: 0, roll: 0, yaw: 0, zeroM: 0, fire: false, fireSecondary: false, freeLook: false };
  let n = 0, killed = 0, fire = false;
  return { sim, me, tanks, brain, kills: () => killed, firing: () => fire, add: (what, x, y, at, yaw) => add(what, z.x + x, y, z.z + at, yaw, `x${x}`, 'red'), run: (seconds, each) => {
    for (const end = n + seconds / TICK; n < end; n++) {
      if (me.alive && n % THINK === 0) {
        const r = brain.think(sim, THINK * TICK);
        sim.setInput('p', r.input);
        fire = r.input.fire;
        for (const a of r.actions) sim.act('p', a);
      }
      tanks.forEach((_, i) => sim.setInput(`t${i}`, go));
      sim.step(TICK);
      for (const e of sim.drainEvents()) if (e.t === 'kill' && e.killerId === me.id) killed++;
      if (each?.()) return;
    }
  } };
}

test('a pilot knows from where his gun goes through and leaves tanks alone that it cannot hurt', () => {
  const t34 = getDef('t34_85') as GroundDef, tiger = getDef('tiger1') as GroundDef, share = (side: number, steep: boolean) => Math.max(...gunWays(shellOf('hs129'), t34, 430).filter((w) => w.side === side && w.dive > 0.6 === steep).map((w) => w.share));
  assert.ok(share(Math.PI / 2, true) > 0.4 && share(Math.PI / 2, true) > share(Math.PI, false) * 2, `side ${share(Math.PI / 2, true)}, rear ${share(0, true)}, flat from the front ${share(Math.PI, false)}`);
  assert.ok(gunWays(shellOf('il2m'), tiger, 430).every((w) => w.share < 0.05));
  const me = { weapons: getDef('il2m').weapons.map((w) => ({ ammo: w.ammo.map((a) => a.count) })) } as unknown as VehicleState;
  assert.ok(armsFor(me, getDef('il2m') as AirDef, tiger, 1).every((a) => a.kind !== 'guns'));
});

test('an Hs 129 dives on tanks, hits, pulls out and comes back from another side', async (t) => {
  let kills = 0, low = 1e9;
  const turns: number[] = [], dives: number[] = [];
  for (let seed = 1; seed <= 3; seed++) {
    const a = await range('hs129', 't34_85', [[0, 0], [70, 30], [-60, 50]], { seed });
    let was = false, last: number | null = null, at = -99;
    a.run(170, () => {
      const { me } = a, fires = a.firing();
      low = Math.min(low, me.pos.y - a.sim.map.height(me.pos.x, me.pos.z));
      if (fires && !was) {
        const h = Math.atan2(me.vel.x, me.vel.z);
        dives.push(Math.asin(-me.vel.y / me.vel.length()));
        if (last !== null && a.sim.world.time - at > 15) turns.push(Math.abs(Math.atan2(Math.sin(h - last), Math.cos(h - last))));
        last = h;
        at = a.sim.world.time;
      }
      was = fires;
      return !me.alive;
    });
    assert.ok(a.me.alive);
    kills += a.kills();
  }
  const mean = dives.reduce((s, x) => s + x, 0) / dives.length;
  t.diagnostic(`${kills} kills in 3 flights, dives of ${(mean * 57.3).toFixed(0)} degrees, turned ${turns.map((x) => (x * 57.3).toFixed(0)).join(' ')} between bursts, lowest ${low.toFixed(0)} m`);
  assert.ok(kills >= 3 && mean > 0.3 && low > 15 && turns.some((x) => x > 0.8));
});

test('a fighter puts his bombs next to a tank on the move', async (t) => {
  const near: number[] = [];
  for (let seed = 1; seed <= 4; seed++) {
    const a = await range('p51d', 'panther_g', [[0, 0]], { seed, drive: 0.6 }), flying = new Map<number, Vector3>();
    for (const s of a.me.weapons.slice(2)) s.ammo.fill(0);
    a.run(110, () => {
      for (const s of a.sim.world.shells.values()) if (s.def.type === 'BOMB') flying.set(s.id, s.pos.clone());
      for (const [id, p] of flying) if (!a.sim.world.shells.has(id)) { near.push(Math.hypot(p.x - a.tanks[0]!.pos.x, p.z - a.tanks[0]!.pos.z)); flying.delete(id); }
      return !a.tanks[0]!.alive;
    });
  }
  t.diagnostic(`bombs came down ${near.map((x) => x.toFixed(0)).join(' ')} m away`);
  near.sort((x, y) => x - y);
  assert.ok(near.length >= 3 && near[Math.floor(near.length / 2)]! < 14);
});

test('a beginner hurts tanks far less than a veteran', async (t) => {
  const kills = { cook: 0, recruit: 0, veteran: 0 };
  for (const level of ['cook', 'recruit', 'veteran'] as const) for (let seed = 1; seed <= 4; seed++) {
    const a = await range('hs129', 't34_85', [[0, 0], [70, 30], [-60, 50]], { seed, level });
    a.run(150);
    kills[level] += a.kills();
  }
  t.diagnostic(JSON.stringify(kills));
  assert.ok(kills.cook <= 1 && kills.recruit < kills.veteran && kills.veteran >= 5);
});

test('an attack plane goes to its friends when it sees a fighter coming', async () => {
  const a = await range('hs129', 't34_85', [[0, 0]], { seed: 2 }), hunter = a.add('p51d', 0, a.me.pos.y + 100, -900, Math.PI);
  let left = false;
  a.run(9, () => {
    hunter.vel.copy(a.me.pos).sub(hunter.pos).setLength(130);
    hunter.quat.setFromUnitVectors(new Vector3(0, 0, 1), hunter.vel.clone().normalize());
    if (a.brain.debug.plan === 'cover') left = true;
    return left;
  });
  assert.ok(left);
});

test('a bomber lays the stick across a group, not on the middle of the site', async (t) => {
  const near: number[] = [];
  for (let seed = 1; seed <= 3; seed++) {
    const a = await range('he177', 't34_85', [[120, 40], [140, 60], [160, 40]], { seed, y: 1800, z: 4200 }), flying = new Map<number, Vector3>();
    let best = 1e9;
    a.run(200, () => {
      for (const s of a.sim.world.shells.values()) if (s.def.type === 'BOMB') flying.set(s.id, s.pos.clone());
      for (const [id, p] of flying) if (!a.sim.world.shells.has(id)) { best = Math.min(best, ...a.tanks.map((v) => Math.hypot(p.x - v.pos.x, p.z - v.pos.z))); flying.delete(id); }
    });
    near.push(best);
  }
  t.diagnostic(`nearest bomb ${near.map((x) => x.toFixed(0)).join(', ')} m from a tank`);
  assert.ok(near.filter((x) => x < 30).length >= 2);
});
