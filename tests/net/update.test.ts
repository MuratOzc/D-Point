import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { startServer } from '../../server/index.ts';
import { Archive } from '../../server/stats/digest.ts';
import type { Happening } from '../../server/stats/lines.ts';
import { Bot, sharedMap, sleep, until } from '../helpers/netkit.ts';
import { simOf } from '../helpers/rooms.ts';

const start = () => startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, quiet: true });
const settled = async (p: Promise<void>, ms: number) => Promise.race([p.then(() => true), sleep(ms).then(() => false)]);
const watched = (b: Bot) => { const to: string[] = []; b.lobby.onMoved = (id) => { to.push(id); }; return to; };

describe('an update of the running game', () => {
  test('a battle goes on to its end, survives a lost line, and then its players move to the new version', async () => {
    const old = await start(), a = await new Bot(old.port, 'Alpha').online(), idle = await new Bot(old.port, 'Idle').online(), moved = watched(a), away = watched(idle);
    try {
      await a.join('official-1');
      const first = idle.socket, { lobbies, empty } = old.retire(), s = a.session!;
      assert.deepEqual(lobbies, []);
      await until('the one without a battle to connect anew', () => idle.socket !== first);
      await idle.stop();
      await until('the news', () => a.events.some((e) => e.t === 'notice' && /was updated/.test(e.text)));
      a.socket!.close();
      await until('the loss', () => s.reconnecting);
      await until('the return', () => !s.reconnecting && a.session === s);
      assert.equal(await settled(empty, 2500), false, 'not empty while a battle goes on');
      assert.deepEqual([moved, away, a.lost], [[], [], null]);

      const { world } = simOf(old, 'official-1');
      world.tickets.blue = 0;
      await until('the end', () => world.phase === 'ended');
      world.clock = 0.2;
      await until('the move', () => moved.length);
      assert.deepEqual([moved, a.lost, a.restarts], [['official-1'], null, 0]);
      assert.equal(await settled(empty, 10_000), true);
    } finally { await a.stop(); await idle.stop(); await old.close(); }
  });

  test('a private lobby waits on the new version under the same link, with the same host', async () => {
    const old = await start(), next = await start(), host = await new Bot(old.port, 'Host').online(), bots = [host];
    try {
      await host.enter(host.lobby.create({ name: 'Secret', era: 'ww2', max: 4, map: 'valley', private: true, bots: 'off' }, sharedMap));
      const { id } = host.seat!, { lobbies } = old.retire();
      next.adopt(JSON.parse(JSON.stringify(lobbies)) as typeof lobbies);
      const l = next.manager.lobbies.get(id)!;
      assert.deepEqual([l.name, l.private, l.max, l.map], ['Secret', true, 4, 'valley']);
      l.emptyAt = 0;
      await sleep(1500);
      assert.ok(next.manager.lobbies.has(id), 'it waits although nobody is there yet');
      l.hostIp = 'somebody else';
      const early = await new Bot(next.port, 'Early').online();
      bots.push(early);
      await early.join(id);
      assert.equal(early.seat!.host, true);
      const moved = watched(host);
      await old.close();
      await until('the move', () => moved.length);
      assert.deepEqual([moved, host.lost], [[id], null], 'even when the old version has to stop in the middle of a battle');
    } finally { for (const b of bots) await b.stop(); await old.close(); await next.close(); }
  });

  test('whoever made the lobby is its host again, whoever comes first', async () => {
    const { Room } = await import('../../server/room.ts'), { ROOM } = await import('../helpers/rooms.ts');
    const hosts = new Map<number, boolean>(), room = new Room({ ...ROOM, official: false, owner: 'ip-host' }, {
      send: (cids, d) => { if (typeof d !== 'string') return; const m = JSON.parse(d) as { t: string; l: { host: boolean } }; if (m.t === 'lobby') for (const c of cids) hosts.set(c, m.l.host); }, drop() {}, info() {},
    });
    room.join(1, 'Early', null, 20, 'ip-early');
    assert.equal(hosts.get(1), true);
    room.join(2, 'Host', null, 20, 'ip-host');
    assert.deepEqual([hosts.get(1), hosts.get(2)], [false, true]);
    room.join(3, 'Brother', null, 20, 'ip-host');
    assert.deepEqual([hosts.get(2), hosts.get(3)], [true, false]);
    await until('the map', () => room.sim);
  });

  test('the statistics know that the old version still runs', () => {
    const a = new Archive(), take = (time: string, h: Happening, run: string) => { a.take(JSON.stringify({ at: `2026-12-01T10:${time}:00.000Z`, run, ...h })); };
    take('00', { what: 'start', node: 'v22' }, 'old');
    take('01', { what: 'came', visit: 1, who: 'ann', name: 'Ann' }, 'old');
    take('05', { what: 'start', node: 'v22' }, 'new');
    take('05', { what: 'retired' }, 'old');
    take('09', { what: 'alive', online: 1 }, 'old');
    const at = (minute: string) => a.sum({ from: 0, now: Date.parse(`2026-12-01T10:${minute}:00Z`), zone: 'UTC', run: 'new', people: 9, visits: 9, battles: 9, log: 9 });
    assert.deepEqual([at('10').people.rows[0]!.here, at('10').log.rows.some((r) => r.kind === 'lost')], [true, false]);
    assert.deepEqual([at('20').people.rows[0]!.here, at('20').log.rows.some((r) => r.kind === 'lost')], [false, true]);
  });
});
