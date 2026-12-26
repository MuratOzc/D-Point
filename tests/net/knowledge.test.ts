import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Vector3 } from 'three';
import type { SimEvent } from '../../src/core/types/events.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { RESUME_S, type ServerMsg } from '../../src/net/protocol.ts';
import { getDef } from '../../src/content/index.ts';
import { eraSpent, setEraSpent } from '../../src/battle/damage/index.ts';
import { TICK, hung, type MatchSim } from '../../src/battle/match/index.ts';
import { markFoe } from '../../src/battle/match/marks.ts';
import { startServer } from '../../server/index.ts';
import { Room } from '../../server/room.ts';
import type { Battle } from '../../server/room/battle.ts';
import { eyeOf, type Seat } from '../../server/room/seat.ts';
import type { RoomOptions } from '../../server/roomTypes.ts';
import { runRoom } from '../../server/runner.ts';
import { mayShow } from '../../server/sight.ts';
import { core } from '../helpers/match-range.ts';
import { printOf } from '../helpers/maps.ts';
import { Bot, sleep, until } from '../helpers/netkit.ts';
import { ROOM, simOf } from '../helpers/rooms.ts';

describe('what each client is told', () => {
  const setup = async (names: string[], o: Partial<RoomOptions> = {}): Promise<{ room: Room; sim: MatchSim; told: (cid: number) => ServerMsg[]; bytes: Map<number, number>; tick: (s: number) => void }> => {
    const log = new Map<number, ServerMsg[]>(), bytes = new Map<number, number>();
    const told = (cid: number) => log.get(cid) ?? log.set(cid, []).get(cid)!;
    const room = new Room({ ...ROOM, ...o }, {
      send: (cids, d) => { for (const c of cids) if (typeof d === 'string') told(c).push(JSON.parse(d) as ServerMsg); else bytes.set(c, (bytes.get(c) ?? 0) + d.length); },
      drop: () => {}, info: () => {},
    });
    names.forEach((n, i) => room.join(i + 1, n, null, 40, `ip${i + 1}`));
    await until('the map', () => room.sim);
    names.forEach((_, i) => room.message(i + 1, { t: 'ready', match: 1, map: printOf(room.sim!.map.id) }));
    return { room, sim: room.sim!, told, bytes, tick: (s) => { for (let i = 0; i < Math.round(s / TICK); i++) room.tick(); } };
  };
  const knows = (msgs: ServerMsg[], id: number): boolean => {
    let on = false;
    for (const m of msgs) {
      if (m.t === 'init') on = m.vehicles.some((v) => v.id === id);
      else if (m.t === 'v+' && m.v.id === id) on = true;
      else if (m.t === 'v-' && m.ids.includes(id)) on = false;
    }
    return on;
  };
  const vehicleOf = (sim: MatchSim, id: string) => sim.world.vehicles.get(sim.world.players.get(id)!.vehicleId!)!;
  const hide = (sim: MatchSim, a: VehicleState, b: VehicleState, mate?: VehicleState, way = 0) => {
    const map = sim.map, w = sim.world, up = new Vector3(), group = mate ? [a, mate] : [a], any = () => Math.random() * 3000 - 1500;
    const put = (v: VehicleState, x: number, z: number) => { v.vel.set(0, 0, 0); v.pos.set(x, map.height(x, z), z); return v.pos.y > map.waterLevel && map.normal(x, z, up).y > 0.99; };
    const sees = (v: VehicleState, o: VehicleState) => mayShow(w, map, w.players.get(v.playerId)!, v, o);
    for (let i = 0; i < 20_000; i++) {
      const ax = any(), az = any(), x = any(), z = any();
      if (!group.every((v, k) => put(v, ax + k * 8, az))) continue;
      let hidden = true;
      for (let d = way; d >= 0 && hidden; d -= 4) hidden = put(b, x + d, z) && group.every((v) => !sees(v, b) && !sees(b, v));
      if (hidden) return;
    }
    assert.fail('no place to hide');
  };

  test('a tank far behind a hill stays secret until it fires, is near or hits someone', async () => {
    const { room, sim, told, tick } = await setup(['One', 'Two']);
    for (const cid of [1, 2]) room.message(cid, { t: 'spawn', def: 'm18', opts: { point: 1 }, req: 1 });
    const a = vehicleOf(sim, 'p1'), b = vehicleOf(sim, 'p2');
    assert.ok(knows(told(1), a.id) && knows(told(2), b.id), 'everyone knows their own at once');
    hide(sim, a, b);
    tick(12);
    assert.ok(!knows(told(1), b.id) && !knows(told(2), a.id));
    b.loudUntil = sim.world.time + 1;
    tick(TICK);
    assert.ok(knows(told(1), b.id) && !knows(told(2), a.id), 'a shot gives it away at once and one way');
    tick(8);
    assert.ok(knows(told(1), b.id), 'and does not flicker');
    tick(4);
    assert.ok(!knows(told(1), b.id));
    (room as unknown as { battle: Battle }).battle.sight.introduce(a.id, b.id);
    assert.ok(knows(told(1), b.id) && knows(told(2), a.id), 'a hit shows both sides');
    tick(11);
    assert.ok(!knows(told(1), b.id));
    b.pos.copy(a.pos).add(new Vector3(380, 0, 0));
    tick(0.3);
    assert.ok(knows(told(1), b.id), 'nothing within 400 m is ever held back');
    hide(sim, a, b);
    tick(11);
    assert.ok(!knows(told(1), b.id));
    sim.destroy(b.id, 'crew');
    tick(TICK);
    assert.ok(knows(told(1), b.id), 'wrecks are public');
  });

  test('a dead player who rides along sees what that teammate sees, never through an enemy, and loses it on return', async () => {
    const { room, sim, told, tick } = await setup(['One', 'Two', 'Three']);
    for (const cid of [1, 2, 3]) room.message(cid, { t: 'spawn', def: 'm18', opts: { point: 1 }, req: 1 });
    const ids = ['p1', 'p2', 'p3'], lone = ids.findIndex((id) => ids.every((o) => o === id || vehicleOf(sim, o).team !== vehicleOf(sim, id).team)), [one, two] = [0, 1, 2].filter((i) => i !== lone) as [number, number];
    const dead = vehicleOf(sim, ids[one]), foe = vehicleOf(sim, ids[lone]), mate = vehicleOf(sim, ids[two]), cid = one + 1, seat = [...(room as unknown as { seats: Map<string, Seat> }).seats.values()].find((s) => s.id === ids[one])!;
    hide(sim, dead, foe);
    mate.pos.copy(foe.pos).add(new Vector3(300, 0, 0));
    tick(12);
    assert.ok(!knows(told(cid), foe.id));
    room.message(cid, { t: 'ride', vehicle: mate.id });
    tick(0.5);
    assert.ok(!knows(told(cid), foe.id), 'not while the own tank lives');
    sim.destroy(dead.id, 'crew');
    room.message(cid, { t: 'ride', vehicle: foe.id });
    tick(0.5);
    assert.equal(eyeOf(sim.world, seat), dead, 'an enemy is refused');
    assert.ok(!knows(told(cid), foe.id));
    room.message(cid, { t: 'ride', vehicle: mate.id });
    tick(0.1);
    assert.equal(eyeOf(sim.world, seat), mate);
    assert.ok(knows(told(cid), foe.id), 'what is close to the teammate is there at once');
    room.message(cid, { t: 'ride', vehicle: null });
    tick(12);
    assert.ok(!knows(told(cid), foe.id));
  });

  test('a sighting tells the own team one place once, and the tank stays secret', async () => {
    const { room, sim, told, tick } = await setup(['One', 'Two', 'Three']);
    for (const cid of [1, 2, 3]) room.message(cid, { t: 'spawn', def: 'm18', opts: { point: 1 }, req: 1 });
    const ids = ['p1', 'p2', 'p3'], lone = ids.findIndex((id) => ids.every((o) => o === id || vehicleOf(sim, o).team !== vehicleOf(sim, id).team)), [one, two] = [0, 1, 2].filter((i) => i !== lone) as [number, number];
    const a = vehicleOf(sim, ids[one]), b = vehicleOf(sim, ids[lone]), c = vehicleOf(sim, ids[two]), marks = (cid: number) => told(cid).flatMap((m) => (m.t === 'ev' ? m.e : [])).filter((e) => (e as { t: string }).t === 'mark') as Extract<SimEvent, { t: 'mark' }>[];
    hide(sim, a, b, c, 40);
    tick(12);
    assert.ok(!knows(told(one + 1), b.id) && !knows(told(two + 1), b.id));
    const m = core(sim), was = b.pos.clone();
    b.spottedUntil = sim.world.time + 20;
    markFoe(m, m.vehs.get(b.id)!, 'spotted', a);
    for (let i = 0; i < 40; i++) { b.pos.x += 1; tick(0.25); }
    for (const cid of [one + 1, two + 1]) {
      assert.equal(marks(cid).length, 1, 'once, however long it is remembered');
      const e = marks(cid)[0];
      assert.deepEqual(Object.keys(e).sort(), ['by', 'def', 'foe', 'pos', 't', 'team', 'why']);
      assert.ok(Math.hypot(e.pos[0] - was.x, e.pos[2] - was.z) < 0.2, 'the place of the sighting, not where the tank is now');
      assert.ok(!knows(told(cid), b.id), 'and nothing else about it');
    }
    assert.equal(marks(lone + 1).length, 0, 'the enemy team hears nothing');
  });

  test('a second ready is ignored, a busy socket is forgotten on reconnect, and rejoining keeps the penalties', async () => {
    const { room, sim, told, bytes, tick } = await setup(['One', 'Two']);
    for (let i = 0; i < 5; i++) room.message(1, { t: 'ready', match: 1, map: printOf(room.sim!.map.id) });
    assert.equal(told(1).filter((m) => m.t === 'init').length, 1);
    for (const cid of [1, 2]) room.message(cid, { t: 'spawn', def: 'm18', opts: { point: 1 }, req: 1 });
    const token = told(1).flatMap((m) => (m.t === 'match' ? [m.token] : []))[0];
    room.setBusy(1, true);
    room.leave(1, false);
    room.join(3, 'One', token, 40, 'ip1');
    room.message(3, { t: 'ready', match: 1, map: printOf(room.sim!.map.id) });
    vehicleOf(sim, 'p2').loudUntil = 1e9;
    tick(0.5);
    assert.ok((bytes.get(3) ?? 0) > 100, 'snapshots flow again');
    sim.destroy(vehicleOf(sim, 'p2').id, 'crew');
    tick(TICK);
    const p = sim.world.players.get('p2')!, { respawnAt } = p, sp = p.sp;
    assert.ok(respawnAt > sim.world.time);
    room.leave(2, true);
    room.join(2, 'Two', null, 40, 'ip2');
    const q = [...sim.world.players.values()].find((x) => x.name === 'Two')!;
    assert.ok(q.id !== 'p2' && q.respawnAt === respawnAt && q.sp <= sp);
    room.message(2, { t: 'ready', match: 1, map: printOf(room.sim!.map.id) });
    tick(q.respawnAt - sim.world.time - 1);
    room.message(2, { t: 'spawn', def: 'm18', opts: { point: 1 }, req: 7 });
    assert.equal(q.vehicleId, null, 'a second early');
    tick(1.1);
    assert.ok(q.vehicleId !== null, 'a client whose clock runs ahead still gets its vehicle');
    assert.ok(!told(2).some((m) => m.t === 'spawnFail'));
  });

  test('a room too slow for its own tick rate still answers', async () => {
    const runner = runRoom(ROOM, () => {});
    let ticks = 0, beats = 0;
    runner.room.tick = () => { ticks++; const t = performance.now(); while (performance.now() - t < 25); };
    runner.receive({ k: 'join', cid: 1, name: 'One', token: null, ping: 0, who: 'ip1' });
    const beat = setInterval(() => beats++, 10);
    await until('the event loop to turn', () => ticks > 20 && beats > 2);
    clearInterval(beat);
    runner.stop();
  });

  test('an abandoned lobby is let go and starts again for the next player', async () => {
    const { room, sim, told, tick } = await setup(['One']);
    room.leave(1, false);
    tick(RESUME_S + 1);
    assert.ok(room.empty && room.sim === null);
    room.join(9, 'Late', null, 40, 'ip9');
    await until('a new battle', () => room.sim && room.sim !== sim);
    assert.equal(told(9).filter((m) => m.t === 'match').length, 1);
  });

  test('spent ERA and dropped stores reach the other screen', async () => {
    const srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, quiet: true }), lobby = 'official-2';
    const a = await new Bot(srv.port, 'Alpha').online(), b = await new Bot(srv.port, 'Bravo').online();
    try {
      await Promise.all([a.join(lobby), b.join(lobby)]);
      const def = getDef('t90m'), tile = def.plates.findIndex((p) => p.material === 'era'), sim = simOf(srv, lobby);
      for (const p of sim.world.players.values()) p.sp = 5000;
      assert.equal(a.session!.spawn('t90m', { point: 1 }), null);
      await until('the tank', () => a.me);
      const tank = sim.world.vehicles.get(a.me!.id)!;
      setEraSpent(tank, [tile]);
      tank.loudUntil = 1e9;
      await until('ERA on both screens', () => a.sees(a) && b.sees(a) && eraSpent(a.me!, def)[0] === def.plates[tile].id && eraSpent(b.sees(a)!, def)[0] === def.plates[tile].id);
      a.events.length = b.events.length = 0;
      core(sim).events.push({ t: 'lased', victimId: tank.id, bearing: 0 });
      await until('the laser warning', () => a.events.some((e) => e.t === 'lased'));
      await sleep(200);
      assert.ok(!b.events.some((e) => e.t === 'lased'), 'and nobody else hears of it');
      const jet = getDef('su25'), i = jet.weapons.findIndex((w) => w.kind === 'bombs' || w.kind === 'rockets');
      assert.equal(b.session!.spawn('su25', { point: 'air' }), null);
      await until('the aircraft', () => b.me && a.sees(b));
      const w = jet.weapons[i], st = sim.world.vehicles.get(b.me!.id)!.weapons[i], count = () => hung(w, a.sees(b)!.weapons[i]).filter(Boolean).length;
      assert.equal(count(), w.muzzles.length);
      st.ammo.fill(0);
      await until('empty rails on the other screen', () => a.sees(b) && count() === 0);
    } finally { await a.stop(); await b.stop(); await srv.close(); }
  });
});
