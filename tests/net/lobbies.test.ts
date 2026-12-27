import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import type { IncomingMessage } from 'node:http';
import type { MapId } from '../../src/core/types/ids.ts';
import { DATA_HASH, PROTOCOL, type ServerMsg } from '../../src/net/protocol.ts';
import { MAPS } from '../../src/world/maps/list.ts';
import { inviteQuery, invitedTo } from '../../src/net/client.ts';
import { startServer, type RunningServer } from '../../server/index.ts';
import { clientIp } from '../../server/limits.ts';
import { Room } from '../../server/room.ts';
import type { MapVote } from '../../server/room/map-vote.ts';
import type { RoomOptions } from '../../server/roomTypes.ts';
import { printOf } from '../helpers/maps.ts';
import { Bot, sharedMap, sleep, until } from '../helpers/netkit.ts';
import { ROOM } from '../helpers/rooms.ts';

describe('maps', () => {
  test('a lobby keeps its map, or goes through all of them before one comes back', () => {
    const next = (o: Partial<RoomOptions>, n: number): string[] => {
      const r = new Room({ ...ROOM, ...o }, { send() {}, drop() {}, info() {} }) as unknown as { vote: MapVote; stage: { map: MapId } };
      return Array.from({ length: n }, () => (r.stage.map = r.vote.next(r.stage.map)));
    };
    assert.deepEqual(next({ map: 'snow' }, 3), ['snow', 'snow', 'snow']);
    const order = next({ map: null, first: 'coast' }, 41);
    assert.equal(order[0], 'coast');
    assert.ok(order.every((m, i) => m !== order[i - 1]));
    assert.equal(new Set(order).size, MAPS.length);
  });
});

describe('lobbies and abuse', () => {
  let srv: RunningServer;
  before(async () => { srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, quiet: true }); });
  after(() => srv.close());

  test('the list is pushed live as lobbies appear, fill and disappear', async () => {
    const watcher = await new Bot(srv.port, 'Watcher').online(), host = await new Bot(srv.port, 'Host').online();
    let list: { id: string; name: string; players: number; official: boolean; era: string; max: number; host: string }[] = [];
    watcher.lobby.onLobbies = (l) => { list = l; };
    watcher.lobby.refresh();
    await until('official lobbies', () => list.filter((l) => l.official).length >= 2);
    assert.deepEqual([...new Set(list.map((l) => l.era))].sort(), ['modern', 'ww2']);
    const sizes: number[] = [];
    watcher.lobby.onLobbies = (l) => { list = l; const x = l.find((y) => !y.official); if (x) sizes.push(x.players); };
    await host.enter(host.lobby.create({ name: 'Friday <b>night</b>', era: 'modern', max: 2, map: 'valley', private: false, bots: 'off' }, sharedMap));
    const mine = await until('the new lobby', () => list.find((l) => !l.official && l.players === 1));
    assert.equal(mine.name, 'Friday <b>night</b>');
    assert.equal(mine.host, 'Host');
    assert.ok(sizes.every((n) => n === 1), `the host counts from the first moment: ${sizes}`);
    const guest = await new Bot(srv.port, 'Host').online(), third = await new Bot(srv.port, 'Third').online();
    await guest.join(mine.id);
    assert.equal(guest.session!.world.players.get(guest.session!.localPlayerId)!.name, 'Host 2');
    await assert.rejects(third.join(mine.id), /full/);
    await assert.rejects(third.join('missing'), /no longer exists/);
    await guest.stop();
    await host.stop();
    await until('the empty lobby to vanish', () => !list.some((l) => l.id === mine.id), 15_000);
    await watcher.stop();
    await third.stop();
  });

  test('a private lobby is entered by its link only, and the host can remove a player for a while', async () => {
    const host = await new Bot(srv.port, 'Host').online(), friend = await new Bot(srv.port, 'Friend').online(), pest = await new Bot(srv.port, 'Pest').online();
    const seen: string[] = [];
    pest.lobby.onLobbies = (l) => { seen.push(...l.map((x) => x.id)); };
    await host.enter(host.lobby.create({ name: 'Secret', era: 'ww2', max: 4, map: 'valley', private: true, bots: 'off' }, sharedMap));
    const id = host.seat!.id;
    assert.deepEqual(host.seat, { id, name: 'Secret', host: true, private: true, origin: null, me: 'p1', max: 4, bots: 'off', side: host.team, choosing: true });
    assert.deepEqual(invitedTo(`?join=${id}`), { lobby: id, by: null });
    assert.deepEqual(invitedTo(inviteQuery({ lobby: id, by: 'p1' }).slice(1)), { lobby: id, by: 'p1' });
    assert.deepEqual(invitedTo(`?join=${id}&by=<b>`), { lobby: id, by: null });
    assert.equal(invitedTo('?join=../../x'), null);
    await friend.join(id);
    await pest.join(id);
    assert.equal(friend.seat!.host, false);
    pest.lobby.refresh();
    await sleep(700);
    assert.ok(!seen.includes(id), 'not in the list');
    assert.ok(!(await (await fetch(`http://127.0.0.1:${srv.port}/healthz`)).text()).includes(id), 'nor on the health page');

    const them = pest.session!.localPlayerId;
    friend.lobby.kick(them);
    await sleep(300);
    assert.equal(pest.lost, null, 'only the host may do that');
    host.lobby.kick(host.session!.localPlayerId);
    host.lobby.kick(them);
    await until('the pest to be gone', () => pest.lost);
    assert.match(pest.lost!, /host removed you/);
    assert.equal(pest.seat, null);
    await until('an empty chair', () => host.session!.world.players.size === 2);
    await assert.rejects(pest.join(id), /again in 5 min/);

    await host.stop();
    await until('a new host', () => friend.seat?.host);
    await until('the news', () => friend.events.some((e) => e.t === 'notice' && /now the host/.test(e.text)));
    await friend.stop();
    await until('the room to stop', () => srv.manager.lobbies.get(id)?.engine === null, 15_000);
    const late = await new Bot(srv.port, 'Late').online();
    await late.join(id);
    assert.equal(late.seat!.host, true, 'the link still works, and whoever comes first is the host');
    for (const b of [late, pest]) await b.stop();
  });

  test('an invite waits for the connection, or says why there is none', async () => {
    const a = new Bot(srv.port, 'Fast'), dead = new Bot(1, 'Nobody');
    a.lobby.connect('Fast');
    await a.lobby.whenOnline();
    await assert.rejects(a.join('gone'), /no longer exists/);
    for (let i = 0; i < 2; i++) { dead.lobby.connect('Nobody'); await assert.rejects(dead.lobby.whenOnline(), /did not answer/); }
    await a.stop();
    await dead.stop();
  });

  test('a proxy names the player, a player cannot name another', () => {
    const from = (remoteAddress: string, headers: Record<string, string>) => clientIp({ socket: { remoteAddress }, headers } as unknown as IncomingMessage);
    assert.deepEqual(from('203.0.113.5', { 'x-forwarded-for': '8.8.8.8' }), { ip: '203.0.113.5', shared: false });
    assert.deepEqual(from('127.0.0.1', { 'x-forwarded-for': '8.8.8.8, 203.0.113.9' }), { ip: '203.0.113.9', shared: false });
    assert.deepEqual(from('::ffff:127.0.0.1', { 'cf-connecting-ip': '8.8.8.8' }), { ip: '127.0.0.1', shared: true });
  });

  test('garbage never takes the server down', async () => {
    const open = async () => { const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`); await new Promise((ok) => { ws.onopen = ok; }); return ws; };
    const hello = JSON.stringify({ t: 'hello', v: PROTOCOL, data: DATA_HASH, name: 'Evil' });
    const ws = await open();
    ws.send(hello);
    const met = new Promise<MapId>((ok) => { ws.addEventListener('message', (e) => { const m = typeof e.data === 'string' ? JSON.parse(e.data) as ServerMsg : null; if (m?.t === 'match') ok(m.map); }); });
    ws.send(JSON.stringify({ t: 'join', lobby: 'official-1', token: null }));
    ws.send(JSON.stringify({ t: 'ready', match: 1, map: printOf(await met) }));
    for (const bad of ['', '{', '{"t":"spawn"}', '{"t":"spawn","req":1,"def":"tiger1","opts":null}', '{"t":"act","a":{"type":"chat","text":{"toString":1}}}', '{"t":"ready","match":-5}', '{"t":"hello"}', '[[[[']) ws.send(bad);
    for (let i = 0; i < 40; i++) ws.send(crypto.getRandomValues(new Uint8Array(1 + (i % 70))));
    await sleep(300);
    const big = await open(), closed = new Promise((ok) => { big.onclose = ok; });
    big.send('x'.repeat(200_000));
    await closed;
    const old = await open();
    const refused = new Promise<string>((ok) => { old.onmessage = (e) => ok(String(e.data)); });
    old.send(JSON.stringify({ t: 'hello', v: 1, data: 0, name: 'Old' }));
    assert.match(await refused, /Reload the page/);
    const stale = await open(), told = new Promise<string>((ok) => { stale.onmessage = (e) => ok(String(e.data)); });
    stale.send(JSON.stringify({ t: 'hello', v: PROTOCOL, data: DATA_HASH ^ 1, name: 'Another roster' }));
    assert.match(await told, /Reload the page/);
    ws.close();
    const good = await new Bot(srv.port, 'Fine').online();
    await good.join('official-2');
    assert.ok(good.session!.initialised);
    await good.stop();
  });

  test('static files: friendly page without a build, no path traversal', async () => {
    const base = `http://127.0.0.1:${srv.port}`;
    const page = await fetch(base);
    assert.ok([200, 503].includes(page.status));
    assert.match(page.headers.get('content-type') ?? '', /text\/html/);
    for (const p of ['/..%2f..%2fpackage.json', '/%2e%2e/package.json', '/..%5cpackage.json', '/.git/config']) assert.ok([400, 403, 404].includes((await fetch(base + p)).status), p);
    assert.equal((await fetch(`${base}/assets/none.js`)).status, 404);
    const health = (await (await fetch(`${base}/healthz`)).json()) as { ok: boolean };
    assert.equal(health.ok, true);
  });
});
