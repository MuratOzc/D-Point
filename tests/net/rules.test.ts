import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Quaternion, Vector3 } from 'three';
import type { BattleMap, MapProp } from '../../src/world/types.ts';
import type { MapId, VehicleId } from '../../src/core/types/ids.ts';
import type { SimEvent } from '../../src/core/types/events.ts';
import type { SpawnOptions } from '../../src/core/types/input.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { DEG } from '../../src/core/math.ts';
import { getDef } from '../../src/content/index.ts';
import { MAPS } from '../../src/world/maps/list.ts';
import { STAMP_HZ } from '../../src/net/wire.ts';
import { encodeInput, parseClientMsg, statOf, type ServerMsg } from '../../src/net/protocol.ts';
import { destroyProp } from '../../src/battle/match/blast.ts';
import { TICK, neutralInput, type MatchSim } from '../../src/battle/match/index.ts';
import { loadout, mainGun, roomFor } from '../../src/battle/match/loadout.ts';
import { ignite } from '../../src/battle/match/structures.ts';
import { PropGrid } from '../../src/world/props/proptree.ts';
import { startServer } from '../../server/index.ts';
import { Room } from '../../server/room.ts';
import { mayShow } from '../../server/sight.ts';
import { core } from '../helpers/match-range.ts';
import { Bot, sleep, until } from '../helpers/netkit.ts';

const UP = new Vector3(0, 1, 0);
interface Table { room: Room; sim: MatchSim; told: ServerMsg[][]; tick(s: number): void; spawn(i: number, def: VehicleId, opts?: Partial<SpawnOptions>): string | null; tank(i: number): VehicleState; }
async function table(n: number, era: 'ww2' | 'modern' = 'ww2', map: MapId | null = 'valley'): Promise<Table> {
  const told: ServerMsg[][] = Array.from({ length: n }, () => []);
  const room = new Room({ id: 'test', name: 'Test', official: true, private: false, era, max: 8, map, first: 'valley', origin: null, seeds: [7], warmupS: 0 }, {
    send: (cids, d) => { for (const c of cids) if (typeof d === 'string') told[c - 1].push(JSON.parse(d) as ServerMsg); }, drop: () => {}, info: () => {},
  });
  told.forEach((_, i) => room.join(i + 1, `P${i}`, null, 40, `ip${i}`));
  await until('the map', () => room.sim);
  told.forEach((_, i) => room.message(i + 1, { t: 'ready', match: 1 }));
  const sim = room.sim!, tank = (i: number) => sim.world.vehicles.get(sim.world.players.get(`p${i + 1}`)!.vehicleId!)!;
  for (const p of sim.world.players.values()) p.sp = 5000;
  return {
    room, sim, told, tank, tick: (s) => { for (let i = 0; i < Math.round(s / TICK); i++) room.tick(); },
    spawn: (i, def, opts = {}) => {
      told[i]!.length = 0;
      const m = parseClientMsg(JSON.stringify({ t: 'spawn', req: 1, def, opts: { point: getDef(def).kind === 'air' ? 'air' : 1, ...opts } }));
      if (!m) return 'not understood';
      room.message(i + 1, m);
      const no = told[i]!.find((x) => x.t === 'spawnFail');
      return no?.t === 'spawnFail' ? no.reason : null;
    },
  };
}
function plain(sim: MatchSim, props: MapProp[]): void {
  const grid = new PropGrid(props);
  Object.assign(sim.map, {
    height: () => 10, normal: (_x: number, _z: number, out: Vector3) => out.copy(UP), raycastTerrain: () => -1,
    queryProps: (x: number, z: number, r: number, out: MapProp[]) => grid.query(x, z, r, out),
  } satisfies Partial<BattleMap>);
}
const block = (id: number, x: number, z: number, hx: number, hz: number, more: Partial<MapProp> = {}): MapProp => ({
  id, kind: 'concrete_cell', x, y: 10, z, yaw: 0, scale: 1, half: [hx, 3, hz], crushT: Infinity, hp: 50, solid: true, variant: 0, part: { of: 0, cell: id }, ...more,
});

describe('loads', () => {
  test('an ammunition mix is counted and checked by the server', async () => {
    const t = await table(1), def = getDef('t34_85'), room = roomFor(def), kinds = def.weapons[mainGun(def)].ammo.length;
    const mix = (...n: number[]) => Array.from({ length: kinds }, (_, i) => n[i] ?? 0);
    for (const ammo of ['all', [1.5, 1], [-1, 5], [null, 1], Array(20).fill(1), { 0: 5 }]) assert.equal(t.spawn(0, 't34_85', { ammo: ammo as number[] }), 'not understood', JSON.stringify(ammo));
    assert.match(t.spawn(0, 't34_85', { ammo: mix(room + 1) })!, /Too much ammunition/);
    assert.match(t.spawn(0, 't34_85', { ammo: mix() })!, /at least one round/);
    assert.match(t.spawn(0, 't34_85', { ammo: [5] })!, /again/);
    assert.equal(t.sim.world.vehicles.size, 0);
    assert.equal(t.spawn(0, 't34_85', { ammo: mix(3, 4) }), null);
    assert.deepEqual(t.tank(0).weapons[mainGun(def)].ammo, mix(3, 4));
  });
  test('an aircraft flies with what was paid for, and a made-up wish for stores is a full load', async () => {
    const t = await table(2, 'modern'), def = getDef('su25');
    assert.equal(t.spawn(0, 'su25', { stores: 'guns' }), null);
    assert.equal(t.spawn(1, 'su25', { stores: 'everything twice' as 'full', ammo: [9999] }), null);
    const left = (i: number) => 5000 - t.sim.world.players.get(`p${i + 1}`)!.sp;
    assert.deepEqual(t.tank(0).weapons.map((w) => w.ammo), loadout(def, { stores: 'guns' }));
    assert.deepEqual(t.tank(1).weapons.map((w) => w.ammo), loadout(def, { stores: 'full' }));
    assert.ok(left(1) > left(0) && left(0) > 0, `${left(0)} for guns, ${left(1)} for the full load`);
    assert.match(t.spawn(0, 't34_85')!, /already in the field|not available/);
  });
});

async function liar(def: VehicleId, props: MapProp[], from: [number, number], y = 10): Promise<Table & { put(x: number, z: number, yaw?: number, gapS?: number): boolean }> {
  const t = await table(1), air = getDef(def).kind === 'air';
  assert.equal(t.spawn(0, def), null);
  plain(t.sim, props);
  const v = t.tank(0);
  let fix = 0;
  v.pos.set(from[0], y, from[1]);
  v.quat.identity();
  v.vel.set(0, 0, air ? 120 : 0);
  if (!air) t.tick(1);
  return {
    ...t,
    put: (x, z, yaw = 0, gapS = TICK) => {
      t.tick(gapS);
      t.told[0].length = 0;
      const pose = { ...v, pos: new Vector3(x, y, z), quat: new Quaternion().setFromAxisAngle(UP, yaw), vel: new Vector3(0, 0, air ? 120 : 0), spread: 1 };
      t.room.input(1, encodeInput({ fix, vehicle: v.id, view: t.sim.world.time, stamp: Math.round(t.sim.world.time * STAMP_HZ), input: neutralInput(), pose, fate: null, shot: false }, air));
      const no = t.told[0]!.find((m) => m.t === 'fix');
      if (no?.t === 'fix') fix = no.n;
      return !no;
    },
  };
}

describe('the purse', () => {
  test('a new tab or a fresh connection does not refill it, and costs nobody else a point', async () => {
    const t = await table(1), all = t.sim.world.players, sp = (id: string) => all.get(id)!.sp;
    t.told.push([], [], [], []);
    assert.equal(t.spawn(0, 'tiger1'), null);
    all.get('p1')!.sp = 12;
    t.room.leave(1, false);
    t.room.join(2, 'P0', null, 40, 'ip0');
    assert.equal(sp('p2'), 12, 'while the old seat is still held');
    t.room.leave(2, true);
    t.room.join(3, 'P0', null, 40, 'ip0');
    assert.equal(sp('p3'), 12, 'after leaving for good');
    t.room.join(4, 'Friend', null, 40, 'ip0');
    t.room.join(5, 'P0', null, 40, 'elsewhere');
    assert.deepEqual([sp('p4'), sp('p5')], [320, 320]);
  });
});

describe('turning', () => {
  test('a hull turns as fast as its tracks allow, not at once', async () => {
    const t = await liar('tiger1', [], [0, 0]), def = getDef('tiger1'), rate = def.kind === 'ground' ? def.hullTraverseDegS * DEG : 0;
    let yaw = 0;
    for (let i = 0; i < 180; i++) assert.ok(t.put(0, 0, yaw += rate * TICK * 1.4), `after ${i} ticks of honest turning`);
    assert.ok(!t.put(0, 0, yaw + 2), 'the front swung round in one step');
    for (let i = 0; i < 60; i++) t.put(0, 0, yaw);
    assert.ok(t.put(0, 0, yaw + rate * 2, 2), 'two seconds of turning in one packet after a silent line');
    assert.ok(!t.put(0, 0, yaw + rate * 2 + Math.PI));
  });
  test('an aircraft cannot point its guns anywhere in an instant', async () => {
    const t = await liar('p51d', [], [0, 0], 800);
    let z = 0, yaw = 0;
    for (let i = 0; i < 120; i++) assert.ok(t.put(0, z += 120 * TICK, yaw += 40 * DEG * TICK), `after ${i} ticks of a hard turn`);
    assert.ok(!t.put(0, z + 2, yaw + 1));
  });
});

describe('walls', () => {
  const wall = [block(1, 0, 20, 12, 0.2)];
  test('the nose cannot poke through a thin wall, and nobody hops over it', async () => {
    const t = await liar('tiger1', wall, [0, 10]), half = getDef('tiger1').dims[2] / 2;
    assert.ok(t.put(0, 20 - half - 0.3), 'up to the wall');
    assert.ok(t.put(0, 20 - half + 0.4), 'physics settles a little inside');
    assert.ok(!t.put(0, 20 - half + 2), 'nose through the wall');
    assert.ok(!t.put(0, 20 + half + 0.5), 'over to the other side in one step');
    assert.ok(t.tank(0).pos.z < 20 - half + 0.5);
  });
  test('a side street is open, and a wall that has fallen is no wall', async () => {
    const t = await liar('tiger1', [block(1, -4, 20, 2, 8), block(2, 4, 20, 2, 8), block(3, 0, 40, 12, 0.2)], [0, 5]);
    for (let z = 5; z < 34; z += 0.4) assert.ok(t.put(0, z), `between two houses at ${z.toFixed(1)}`);
    assert.ok(!t.put(0, 40));
    t.sim.world.destroyed.add(3);
    for (let z = 34; z < 44; z += 0.4) assert.ok(t.put(0, z), `over the rubble at ${z.toFixed(1)}`);
  });
  test('whoever stands in a wall after all can still get out', async () => {
    const t = await liar('tiger1', wall, [0, 19]), gone = t.sim.world.destroyed;
    gone.add(1);
    assert.ok(t.put(0, 19.5));
    gone.delete(1);
    for (let z = 19.2; z > 12; z -= 0.3) assert.ok(t.put(0, z), `backing out at ${z.toFixed(1)}`);
  });
});

describe('running things down', () => {
  test('a wall clipped at its end breaks for everyone, but only within reach and only what the tank can crush', async () => {
    const weak = { crushT: 10, kind: 'fence', part: undefined } as const;
    const t = await table(2);
    assert.equal(t.spawn(0, 'tiger1'), null);
    plain(t.sim, [block(1, 6, 0, 5, 0.2, weak), block(2, 30, 0, 5, 0.2, weak), block(3, -3, 0, 1, 1)]);
    const v = t.tank(0), gone = t.sim.world.destroyed;
    v.pos.set(0, 10, 0); v.vel.set(0, 0, 0);
    t.room.message(1, { t: 'crush', ids: [1, 2, 3, 999_999] });
    assert.deepEqual([...gone], [1]);
    t.room.message(2, { t: 'crush', ids: [2] });
    assert.ok(!gone.has(2), 'nobody without a tank crushes anything');
    for (const ids of ['1', [], [1.5], [-1], Array(65).fill(1), [null]]) assert.equal(parseClientMsg(JSON.stringify({ t: 'crush', ids })), null);
  });
  test('only what the hull really meets goes down: no thin ice beside it, nothing under the bridge it drives on', async () => {
    const t = await table(1), ice = { crushT: 42, kind: 'icesheet', part: undefined, deck: true, y: 9.7, half: [7, 0.15, 7] } as unknown as Partial<MapProp>, weak = { crushT: 10, kind: 'fence', part: undefined } as const;
    assert.equal(t.spawn(0, 'tiger1'), null);
    plain(t.sim, [block(1, 8.6, 0, 7, 7, ice), block(2, 0, 0, 2, 0.2, { ...weak, y: 2 }), block(3, 0, 40, 7, 7, ice), block(4, 0, 60, 2, 0.2, weak)]);
    const v = t.tank(0), gone = t.sim.world.destroyed;
    const at = (z: number): number[] => {
      v.quat.identity();
      t.sim.applyPose('p1', { pos: new Vector3(0, 10, z), quat: v.quat, vel: new Vector3(0, 0, 5) });
      v.pos.set(0, 10, z); v.vel.set(0, 0, 5);
      t.sim.step(TICK);
      return [...gone];
    };
    assert.deepEqual(at(0), []);
    assert.deepEqual(at(40), [3], 'ice breaks under the tank');
    assert.deepEqual(at(60), [3, 4], 'a fence at its own height');
  });
  test('after a drive through the woods every screen and the server agree on what fell', async () => {
    const srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, seeds: [7], quiet: true }), lobby = 'official-1';
    const bots = await Promise.all(['Alpha', 'Bravo'].map((n) => new Bot(srv.port, n, { ms: 30, jitter: 10 }).online()));
    try {
      await Promise.all(bots.map((b) => b.join(lobby)));
      const room = srv.manager.lobbies.get(lobby)!.engine!.runner!.room, sim = room.sim!, near: MapProp[] = [], n = new Vector3();
      for (const b of bots) assert.equal(b.session!.spawn('tiger1', { point: 1 }), null);
      await until('the tanks', () => bots.every((b) => b.me));
      const lanes: { x: number; z: number; yaw: number; trees: number }[] = [];
      for (let x = -1500; x <= 1500; x += 60) for (let z = -1100; z <= 1100; z += 60) for (let yaw = 0; yaw < 6; yaw += 0.8) {
        const hit = new Set<number>();
        let open = true;
        for (let d = 0; d <= 50 && open; d += 5) {
          const px = x + Math.sin(yaw) * d, pz = z + Math.cos(yaw) * d;
          open = sim.map.normal(px, pz, n).y > 0.97 && sim.map.height(px, pz) > sim.map.waterLevel + 1 && sim.map.queryProps(px, pz, 4, near).every((p) => p.crushT < 50 && (d > 8 || !p.solid));
          for (const p of sim.map.queryProps(px, pz, 1.6, near)) hit.add(p.id);
        }
        if (open) lanes.push({ x, z, yaw, trees: hit.size });
      }
      lanes.sort((a, b) => b.trees - a.trees);
      const first = lanes[0], picks = [first, lanes.find((l) => Math.hypot(l.x - first.x, l.z - first.z) > 150)!];
      assert.ok(picks[1].trees >= 5, 'no woods');
      bots.forEach((b, i) => {
        room.teleport(b.session!.localPlayerId, picks[i].x, picks[i].z, picks[i].yaw);
        b.input.throttle = 1;
      });
      await until('trees to fall', () => sim.world.destroyed.size >= 8, 25_000).catch(() => assert.fail(`${sim.world.destroyed.size} fell`));
      for (const b of bots) { b.input.throttle = b.input.steer = 0; b.input.brake = true; }
      const list = (s: ReadonlySet<number>) => [...s].sort((a, b) => a - b).join();
      await until('agreement', () => bots.every((b) => list(b.session!.world.destroyed) === list(sim.world.destroyed)), 4000)
        .catch(() => assert.fail(JSON.stringify(bots.map((b) => ({ onlyHere: [...b.session!.world.destroyed].filter((x) => !sim.world.destroyed.has(x)), missing: [...sim.world.destroyed].filter((x) => !b.session!.world.destroyed.has(x)) })))));
    } finally { await Promise.all(bots.map((b) => b.stop())); await srv.close(); }
  });
});

describe('ruins', () => {
  test('whoever arrives or returns while a town falls ends up in the same ruins', async () => {
    const srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, seeds: [7], quiet: true }), lobby = 'official-1';
    const bots = await Promise.all(['Alpha', 'Bravo', 'Late'].map((n) => new Bot(srv.port, n, { ms: 40, jitter: 15 }).online())), [a, b, late] = bots as [Bot, Bot, Bot];
    let falling: ReturnType<typeof setInterval> | undefined;
    try {
      await Promise.all([a.join(lobby), b.join(lobby)]);
      const sim = srv.manager.lobbies.get(lobby)!.engine!.runner!.room.sim!, c = core(sim), w = sim.world, props = sim.map.props;
      let next = 0;
      const fall = (n: number) => { for (const end = Math.min(props.length - 60, next + n); next < end; next++) destroyProp(c, props[next].id, [3, -1, 2]); };
      fall(3000);
      let lit = 0;
      falling = setInterval(() => { fall(25); if (lit < 60) ignite(c, props[props.length - 60 + lit++].id); }, 40);
      await sleep(300);
      const back = a.session;
      a.socket!.close();
      await late.join(lobby);
      await until('the return', () => a.lost === null && a.session === back && a.session!.initialised && !a.session!.reconnecting);
      await sleep(500);
      clearInterval(falling);
      const list = (s: Iterable<number>) => [...s].sort((x, y) => x - y).join();
      for (const x of bots) {
        await until(`the same ruins for ${x.name}`, () => list(x.session!.world.destroyed) === list(w.destroyed), 5000);
        await until(`the same fires for ${x.name}`, () => list(x.session!.world.burning.keys()) === list(w.burning.keys()), 5000);
      }
      assert.ok(w.destroyed.size > 3100 && w.burning.size > 5, `${w.destroyed.size} broken, ${w.burning.size} on fire`);
    } finally { clearInterval(falling); await Promise.all(bots.map((x) => x.stop())); await srv.close(); }
  });
});

describe('gunnery', () => {
  test('a round leaves the way the gun pointed on the shooter\'s screen, not the way the recoil threw it', async () => {
    const srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, seeds: [7], quiet: true }), a = await new Bot(srv.port, 'Alpha', { ms: 40, jitter: 10 }).online();
    try {
      await a.join('official-1');
      const sim = srv.manager.lobbies.get('official-1')!.engine!.runner!.room.sim!, off: number[] = [], drain = sim.drainEvents.bind(sim);
      sim.drainEvents = () => {
        const events = drain();
        for (const e of events) if (e.t === 'shot' && e.weapon === 0) off.push((Math.asin(e.dir[1]) - Math.asin(a.input.aim.y)) * 1000);
        return events;
      };
      assert.equal(a.session!.spawn('m18', { point: 1 }), null);
      await until('the tank', () => a.me);
      a.input.zeroM = 0;
      a.input.aim.set(0, 0.03, 1).applyQuaternion(new Quaternion().setFromAxisAngle(UP, 2 * Math.atan2(a.me!.quat.y, a.me!.quat.w))).normalize();
      await sleep(3500);
      a.input.fire = true;
      await until('four rounds', () => off.length >= 4, 40_000);
      a.input.fire = false;
      assert.ok(off.every((x) => Math.abs(x) < 2.5), `mrad above the line of aim: ${off.map((x) => x.toFixed(1)).join(', ')}`);
    } finally { await a.stop(); await srv.close(); }
  });
  test('a shot is seen once on the shooter\'s screen, however late the server answers', async () => {
    const srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, seeds: [7], quiet: true }), a = await new Bot(srv.port, 'Alpha', { ms: 20, jitter: 5 }).online();
    try {
      await a.join('official-1');
      const sim = srv.manager.lobbies.get('official-1')!.engine!.runner!.room.sim!, drain = sim.drainEvents.bind(sim), main = (e: SimEvent) => e.t === 'shot' && e.weapon === 0;
      let fired = 0;
      sim.drainEvents = () => { const events = drain(); fired += events.filter(main).length; return events; };
      assert.equal(a.session!.spawn('m18', { point: 1 }), null);
      await until('the tank', () => a.me);
      const line = a.socket!, send = line.send.bind(line), left = () => a.me!.weapons[0].reload, shown = () => a.events.filter(main).length;
      await sleep(2500);
      await until('a loaded gun', () => left() === 0);
      line.send = (d) => { setTimeout(() => send(d), 900); };
      a.input.fire = true;
      await until('the shot on the screen', shown, 5000);
      assert.equal(fired, 0);
      sim.world.vehicles.get(a.me!.id)!.smoke--;
      await until('the shot', () => fired, 5000);
      await sleep(1000);
      assert.deepEqual([shown(), fired], [1, 1], 'shown and fired');
      assert.ok(left() > 1, `the gun reloads, ${left().toFixed(1)} s to go`);
    } finally { await a.stop(); await srv.close(); }
  });
  test('a server that stalls for a moment makes up the lost time, so guns stay in step', async () => {
    const srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, seeds: [7], quiet: true }), a = await new Bot(srv.port, 'Alpha').online();
    try {
      await a.join('official-1');
      const w = srv.manager.lobbies.get('official-1')!.engine!.runner!.room.sim!.world;
      await sleep(1000);
      const t0 = performance.now(), w0 = w.time;
      for (let i = 0; i < 3; i++) { for (const end = performance.now() + 350; performance.now() < end;); await sleep(400); }
      await until('the lost time', () => (performance.now() - t0) / 1000 - (w.time - w0) < 0.1, 3000);
    } finally { await a.stop(); await srv.close(); }
  });
  test('nobody fires on the move as if standing still', async () => {
    const t = await table(1);
    t.spawn(0, 'tiger1');
    plain(t.sim, []);
    const v = t.tank(0), quat = new Quaternion();
    let z = 0;
    for (let i = 0; i < 180; i++) {
      z += 8 * TICK;
      t.sim.applyPose('p1', { pos: new Vector3(v.pos.x, 10, z), quat, vel: new Vector3(0, 0, 8), spread: 0.05 });
      if (i === 0) z = v.pos.z;
      t.sim.step(TICK);
    }
    assert.ok(v.spread > 2, `spread ${v.spread.toFixed(2)} at 8 m/s`);
  });
});

describe('ramming', () => {
  const chase = async (ping: number) => {
    const t = await table(2);
    assert.equal(t.spawn(0, 'tiger1'), null);
    assert.equal(t.spawn(1, 't34_85'), null);
    plain(t.sim, []);
    const a = t.tank(0), b = t.tank(1), len = (getDef('tiger1').dims[2] + getDef('t34_85').dims[2]) / 2, c = core(t.sim), trail: number[] = [];
    const slow = 5, fast = 13, quat = new Quaternion();
    a.invulnerableUntil = b.invulnerableUntil = 0;
    a.pos.set(0, 10, -30); b.pos.set(0, 10, 0);
    let za = -30, zb = 0, va = fast, gap = Infinity;
    for (let i = 0; i < 360; i++) {
      zb += slow * TICK;
      trail.push(zb);
      const shown = trail[Math.max(0, trail.length - 1 - Math.round(ping / 1000 / TICK))];
      za += va * TICK;
      if (za > shown - len) { za = shown - len; va = Math.min(va, slow); }
      t.sim.setPing('p1', ping);
      t.sim.applyPose('p1', { pos: new Vector3(0, 10, za), quat, vel: new Vector3(0, 0, va) });
      t.sim.applyPose('p2', { pos: new Vector3(0, 10, zb), quat, vel: new Vector3(0, 0, slow) });
      t.sim.step(TICK);
      gap = Math.min(gap, zb - za - len);
    }
    assert.ok(c.vehs.get(a.id)!.rammedAt === undefined || c.vehs.get(b.id)!.rammedAt !== undefined);
    return { hurt: b.modules.some((m) => m.hp < m.max), gap };
  };
  test('a hit from behind counts on a slow line too', async () => {
    const near = await chase(0), late = await chase(250);
    assert.ok(late.gap > 1, `the server never saw them touch: ${late.gap.toFixed(2)} m`);
    assert.ok(near.hurt && late.hurt, JSON.stringify({ near, late }));
  });
});

describe('secrets', () => {
  test('two walls hide a tank in a town, one wall with windows does not, and a breach shows it', async () => {
    const t = await table(2);
    t.spawn(0, 'tiger1'); t.spawn(1, 't34_85');
    const near = block(1, 0, 300, 30, 0.3, { half: [30, 9, 0.3] }), back = block(2, 0, 312, 30, 0.3, { half: [30, 9, 0.3] });
    const a = t.tank(0), b = t.tank(1), p = t.sim.world.players.get('p1')!, w = t.sim.world;
    const sees = (props: MapProp[], buildings: boolean) => {
      const grid = new PropGrid(props), n = new Vector3();
      const map = {
        ...t.sim.map, id: 'city', spawns: t.sim.map.spawns, zones: t.sim.map.zones, buildings: buildings ? [{}] : [], height: () => 10, raycastTerrain: () => -1, normal: () => n,
        raycastProps: (o: Vector3, d: Vector3, max: number, dead: ReadonlySet<number>) => { const dist = grid.cast(o.x, o.y, o.z, d.x, d.y, d.z, max, dead, 1); return dist < 0 ? null : { dist, out: grid.out, prop: props[grid.hit], normal: grid.normal() }; },
      } as unknown as BattleMap;
      return mayShow(w, map, p, a, b);
    };
    a.pos.set(0, 10, 0); b.pos.set(0, 10, 600);
    a.vel.set(0, 0, 0); b.vel.set(0, 0, 0);
    b.spottedUntil = b.loudUntil = 0;
    t.sim.map.spawns[p.team].ground.forEach((s) => { s.x = 3000; s.z = 3000; });
    assert.ok(sees([], true));
    assert.ok(sees([near], true), 'one wall');
    assert.ok(!sees([near, back], true), 'a house in between');
    assert.ok(sees([near, { ...back, kind: 'glass_cell' }], true), 'glass is no wall');
    assert.ok(sees([near, { ...back, kind: 'oak', part: undefined }], true), 'nor are trees');
    w.destroyed.add(2);
    assert.ok(sees([near, back], true), 'a breach');
    w.destroyed.delete(2);
    b.vel.set(35, 0, 0);
    assert.ok(sees([near, back], true), 'about to drive out of cover');
    b.vel.set(0, 0, 0);
    b.pos.set(0, 10, 390);
    assert.ok(sees([near, back], true), 'close enough to be heard');
  });
  test('an enemy screen learns that something is damaged, not how much is left', async () => {
    const t = await table(1);
    t.spawn(0, 'tiger1');
    const v = t.tank(0), i = v.modules.findIndex((m) => m.max > 10);
    v.modules[i].hp = v.modules[i].max * 0.61;
    const own = statOf(v, 0, 'own').mods[i], foe = statOf(v, 0, 'enemy');
    assert.ok(Math.abs(own / v.modules[i].max - 0.61) < 0.01);
    assert.ok(Math.abs(foe.mods[i] / v.modules[i].max - 0.75) < 0.01);
    assert.ok(foe.crew === undefined && foe.own === undefined);
    v.modules[i].hp = 0.1;
    assert.ok(statOf(v, 0, 'enemy').mods[i] > 0, 'not shown as broken before it is');
    v.modules[i].hp = 0;
    assert.equal(statOf(v, 0, 'enemy').mods[i], 0);
  });
});

describe('the vote on the next map', () => {
  test('the most wanted map is played next, and votes can change but not be made up', async () => {
    const t = await table(4, 'ww2', null), w = t.sim.world, say = (i: number, map: string) => { const m = parseClientMsg(JSON.stringify({ t: 'vote', map })); if (m) t.room.message(i + 1, m); };
    const seen = (i: number): Extract<ServerMsg, { t: 'ballot' }>['b'] | undefined => t.told[i].filter((m) => m.t === 'ballot').at(-1)?.b;
    say(0, 'city');
    t.tick(1);
    assert.equal(seen(0), undefined, 'no vote during a battle');
    w.tickets.blue = 0;
    t.tick(1);
    const { maps, votes } = seen(0)!, [first, second, third] = maps as [MapId, MapId, MapId], off = MAPS.find((m) => !maps.includes(m.id))!.id;
    assert.equal(new Set(maps).size, 3);
    assert.ok(!maps.includes('valley'), 'not the same map again');
    assert.deepEqual(votes, [0, 0, 0]);
    say(0, first); say(1, second); say(2, second); say(3, third);
    say(0, third); say(0, off); say(0, 'atlantis');
    t.tick(1);
    assert.deepEqual([seen(0)!.votes, seen(0)!.mine, seen(1)!.mine], [[0, 2, 2], third, second]);
    t.room.leave(4, true);
    t.tick(1);
    assert.deepEqual(seen(0)!.votes, [0, 2, 1], 'whoever leaves takes the vote along');
    t.told[0]!.length = 0;
    t.tick(w.clock + 1);
    const next = t.told[0]!.find((m) => m.t === 'match');
    assert.equal(next?.t === 'match' && next.map, second);
    await until('the next battle', () => t.room.sim && t.room.sim !== t.sim);
  });
  test('a lobby that keeps its map has nothing to vote on', async () => {
    const t = await table(1);
    t.sim.world.tickets.blue = 0;
    t.tick(2);
    assert.ok(!t.told[0]!.some((m) => m.t === 'ballot'));
  });
});

describe('weather', () => {
  test('everyone has the same weather at the same moment, late arrivals and returning players too', async () => {
    const srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, seeds: [7], quiet: true }), lobby = 'official-1';
    const bots = await Promise.all(['Alpha', 'Bravo', 'Late'].map((n) => new Bot(srv.port, n).online())), [a, b, late] = bots as [Bot, Bot, Bot];
    try {
      await Promise.all([a.join(lobby), b.join(lobby)]);
      const sim = srv.manager.lobbies.get(lobby)!.engine!.runner!.room.sim!;
      sim.world.time += 400;
      await until('the clocks', () => Math.abs(a.session!.world.time - sim.world.time) < 1);
      await late.join(lobby);
      a.socket!.close();
      await until('the return', () => a.lost === null && a.session!.world.time > 400 && bots.every((x) => x.session!.initialised));
      await until('one sky', () => bots.every((x) => Math.abs(x.session!.world.time - sim.world.time) < 0.5));
      for (const x of bots) {
        const w = x.session!.world;
        assert.deepEqual(w.weatherPlan, sim.world.weatherPlan);
        for (const k of ['fog', 'rain', 'snow', 'wet', 'puddles', 'hour'] as const) assert.ok(Math.abs(w.weather[k] - sim.world.weather[k]) < 0.02, `${x.name}: ${k} ${w.weather[k]} and ${sim.world.weather[k]}`);
      }
    } finally { await Promise.all(bots.map((x) => x.stop())); await srv.close(); }
  });
});
