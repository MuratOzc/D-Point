import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Quaternion, Vector3 } from 'three';
import type { MapProp } from '../../src/world/types.ts';
import type { SimEvent } from '../../src/core/types/events.ts';
import { LobbyManager } from '../../server/lobbies.ts';
import { startServer } from '../../server/index.ts';
import type { MatchSim } from '../../src/battle/match/index.ts';
import { destroyProp } from '../../src/battle/match/blast.ts';
import { ignite } from '../../src/battle/match/structures.ts';
import { core } from '../helpers/match-range.ts';
import { Bot, sleep, until } from '../helpers/netkit.ts';

const LOBBY = 'official-1';
const sorted = (s: Iterable<number>) => [...s].sort((a, b) => a - b).join();
const seen = (events: readonly SimEvent[]) => new Set(events.flatMap((e) => (e.t === 'prop' ? [e.propId] : e.t === 'ruins' ? e.props : [])));
const pits = (events: readonly SimEvent[]) => events.flatMap((e) => (e.t === 'crater' ? [e.crater] : e.t === 'ruins' ? e.craters : []));
const dig = (sim: MatchSim, x: number, z: number) => {
  const crater = { x, z, radius: 3, depth: 1 }, c = core(sim);
  c.world.craters.push(crater);
  c.map.applyCrater(crater);
  (c as unknown as { events: SimEvent[] }).events.push({ t: 'crater', crater });
};

describe('the picture', () => {
  test('what breaks while the tab is hidden or the line is down is shown afterwards', async () => {
    const srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, seeds: [7], quiet: true }), a = await new Bot(srv.port, 'Alpha', { ms: 20, jitter: 5 }).online();
    try {
      await a.join(LOBBY);
      const sim = srv.manager.lobbies.get(LOBBY)!.engine!.runner!.room.sim!, c = core(sim), s = a.session!, props = sim.map.props, draw = s.update.bind(s);
      await sleep(300);
      s.update = () => {};
      await sleep(1300);
      for (let i = 0; i < 40; i++) destroyProp(c, props[100 + i].id, [1, 0, 0]);
      dig(sim, 300, 300);
      await sleep(600);
      s.update = draw;
      await until('the ruins', () => sorted(s.world.destroyed) === sorted(sim.world.destroyed), 5000);
      await sleep(200);
      assert.equal(sorted(seen(a.events)), sorted(sim.world.destroyed), 'after a hidden tab');
      assert.equal(pits(a.events).length, 1);
      a.socket!.close();
      await until('the loss', () => s.reconnecting);
      for (let i = 0; i < 40; i++) destroyProp(c, props[200 + i].id, [1, 0, 0]);
      dig(sim, 340, 300);
      await until('the return', () => !s.reconnecting && a.session === s);
      await until('the ruins', () => sorted(s.world.destroyed) === sorted(sim.world.destroyed), 5000);
      await sleep(200);
      assert.equal(sorted(seen(a.events)), sorted(sim.world.destroyed), 'after a lost line');
      assert.equal(pits(a.events).length, 2);
    } finally { await a.stop(); await srv.close(); }
  });

  test('nothing burns on a screen that already shows it broken', async () => {
    const srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, seeds: [7], quiet: true }), a = await new Bot(srv.port, 'Alpha', { ms: 20, jitter: 5 }).online();
    try {
      await a.join(LOBBY);
      const sim = srv.manager.lobbies.get(LOBBY)!.engine!.runner!.room.sim!, c = core(sim), w = a.session!.world, id = sim.map.props.find((p) => p.kind === 'hay' || p.kind === 'fence' || p.kind === 'crate')!.id;
      w.destroyed.add(id);
      ignite(c, id);
      await sleep(300);
      destroyProp(c, id, [1, 0, 0]);
      await sleep(600);
      assert.deepEqual([sim.world.burning.has(id), w.burning.has(id)], [false, false]);
    } finally { await a.stop(); await srv.close(); }
  });

  test('a fence run down on a dead line stands again on return, for the driver as for the server', async () => {
    const srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, seeds: [7], quiet: true }), a = await new Bot(srv.port, 'Alpha').online();
    try {
      await a.join(LOBBY);
      const room = srv.manager.lobbies.get(LOBBY)!.engine!.runner!.room, sim = room.sim!, s = a.session!, n = new Vector3(), near: MapProp[] = [];
      assert.equal(s.spawn('tiger1', { point: 1 }), null);
      await until('the tank', () => a.me);
      const spot = sim.map.props.find((p) => p.crushT < 20 && p.solid && !p.part && !p.deck && Math.hypot(p.x, p.z) < 1500 && [-30, -20, -10, 0, 8].every((d) => sim.map.normal(p.x, p.z + d, n).y > 0.98 && sim.map.height(p.x, p.z + d) > sim.map.waterLevel + 1)
        && sim.map.queryProps(p.x, p.z - 16, 13, near).every((q) => !q.solid || q.crushT < 20))!;
      room.teleport(s.localPlayerId, spot.x, spot.z - 28, 0);
      await sleep(600);
      a.input.aim.set(0, 0, 1).applyQuaternion(new Quaternion());
      a.input.throttle = 1;
      const line = a.socket!;
      line.send = () => {};
      await until('something to fall on the screen alone', () => [...s.world.destroyed].some((id) => !sim.world.destroyed.has(id)), 12_000);
      a.input.throttle = 0;
      a.input.brake = true;
      line.close();
      await until('the loss', () => s.reconnecting);
      await until('the return', () => !s.reconnecting && a.session === s);
      await sleep(500);
      assert.equal(sorted(s.world.destroyed), sorted(sim.world.destroyed));
      assert.ok(a.events.some((e) => e.t === 'ruins' && e.redraw), 'the picture is drawn anew');
    } finally { await a.stop(); await srv.close(); }
  });
});

describe('lobbies', () => {
  test('a lobby everybody has left goes away, even when somebody the host removed knocks once more', async (t) => {
    t.mock.timers.enable({ apis: ['Date', 'setInterval'] });
    const dropped: string[] = [], m = new LobbyManager({ threads: false, maxCustom: 5, perIp: 5, seeds: [7], warmupS: 0 }, { out: () => {}, drop: (_l, _c, why) => { dropped.push(why); }, crashed: () => {}, note: () => {}, changed: () => {} });
    const l = m.create({ name: '', host: 'Host', hostIp: 'a', era: 'ww2', max: 8, map: 'valley', private: false });
    assert.ok(typeof l !== 'string');
    const settle = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
    const join = (cid: number, name: string, who: string): void => m.post(l, { k: 'join', cid, name, token: null, ping: 20, who });
    join(1, 'Host', 'a');
    join(2, 'Pest', 'b');
    m.post(l, { k: 'msg', cid: 1, m: { t: 'kick', player: 'p2' } });
    m.post(l, { k: 'leave', cid: 1, hard: true });
    await settle();
    t.mock.timers.tick(2000);
    join(3, 'Pest', 'b');
    await settle();
    assert.match(dropped.at(-1)!, /removed you/);
    t.mock.timers.tick(60_000);
    assert.ok(!m.lobbies.has(l.id), 'the empty lobby is still there after a minute');
    await m.close();
  });
});
