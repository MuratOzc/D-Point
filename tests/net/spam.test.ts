import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import type { PlayerAction, Spam } from '../../src/core/types/input.ts';
import type { SimEvent } from '../../src/core/types/events.ts';
import { Feeds } from '../../src/play/hud/feeds.ts';
import { Patience } from '../../src/battle/match/patience.ts';
import { startServer, type RunningServer } from '../../server/index.ts';
import { core, duel, field, of, run } from '../helpers/match-range.ts';
import { Bot, sleep, until } from '../helpers/netkit.ts';

const LOBBY = 'official-1';

describe('patience', () => {
  test('five in a row, then 5 s of silence, within the next minute 15 s, then 30 s, and 5 s again after a quiet minute', () => {
    const p = new Patience(), waits: number[] = [];
    let t = 0;
    for (let round = 0; round < 4; round++) {
      let n = 0;
      for (;;) {
        const { ok, waitS } = p.ask('radio', t);
        assert.ok(ok);
        n++;
        if (waitS) { waits.push(waitS); break; }
        t += 0.5;
      }
      assert.ok(n === 5 || n === 6, `${n} in round ${round}`);
      const early = p.ask('radio', t + 1);
      assert.deepEqual(early, { ok: false, waitS: waits.at(-1)! - 1 });
      t += waits.at(-1)!;
    }
    assert.deepEqual(waits, [5, 15, 30, 30]);
    for (let i = 0; i < 4; i++) assert.equal(p.ask('radio', t + 61 + i / 2).waitS, 0);
    assert.equal(p.ask('radio', t + 63).waitS, 5);
  });
  test('trying again does not make it longer, a double press neither counts nor waits, an ordinary talk never waits', () => {
    const p = new Patience();
    for (let i = 0; i < 5; i++) p.ask('chat', i * 0.3);
    for (let i = 0; i < 50; i++) assert.equal(p.ask('chat', 1.3 + i * 0.05).ok, false);
    assert.equal(p.ask('chat', 6.3).ok, true);
    const q = new Patience();
    for (let i = 0; i < 40; i++) { const { ok, waitS } = q.ask('mark', 100 + i * 4.1); assert.ok(ok && !waitS); assert.deepEqual(q.ask('mark', 100.1 + i * 4.1), { ok: false, waitS: 0 }); }
  });
});

describe('in the simulation', () => {
  const tried = (online: boolean, what: PlayerAction, n: number, bot = false) => {
    const { sim } = duel('ww2');
    field(sim, 'b', 'tiger1', 0, 900, Math.PI);
    core(sim).external = online;
    sim.world.players.get('b')!.bot = bot;
    let through = 0;
    const waits: number[] = [];
    for (let i = 0; i < n; i++) {
      sim.act('b', what);
      for (const e of run(sim, 0.4)) { if (e.t === what.type) through++; if (e.t === 'wait') waits.push(Math.ceil(e.s)); }
    }
    return { through, waits };
  };
  const radio: PlayerAction = { type: 'radio', msg: 'yes' }, ping: PlayerAction = { type: 'ping', x: 1, z: 2 }, chat: PlayerAction = { type: 'chat', text: 'hi', teamOnly: true };
  test('alone the radio and the marks have the limits of a battle online, the chat has none; bots have none at all', () => {
    for (const online of [false, true]) {
      assert.deepEqual([tried(online, radio, 10).through, tried(online, ping, 10).through], [5, 3]);
      assert.equal(tried(online, radio, 10).waits[0], 5);
    }
    assert.equal(tried(true, chat, 10).through, 5);
    assert.equal(tried(false, chat, 10).through, 10);
    assert.deepEqual(tried(true, radio, 10, true), { through: 10, waits: [] });
  });
  test('leaving vehicles in a row has to wait, repairing and smoke never', () => {
    const { sim } = duel('ww2'), waits: Spam[] = [];
    core(sim).external = true;
    for (let i = 0; i < 4; i++) {
      Object.assign(sim.world.players.get('b')!, { sp: 5000, respawnAt: 0 });
      const v = field(sim, 'b', 'm18', 0, 900, Math.PI);
      for (let k = 0; k < 20; k++) { sim.act('b', { type: 'repair' }); sim.act('b', { type: 'smoke' }); }
      sim.act('b', { type: 'bail' });
      waits.push(...of(run(sim, 1), 'wait').map((e) => e.what));
      assert.equal(v.alive, i > 1, `vehicle ${i + 1}`);
      if (v.alive) sim.destroy(v.id, 'crew');
    }
    assert.deepEqual([...new Set(waits)], ['bail']);
  });
});

test('the notice runs down in seconds and a second try does not stack another one', () => {
  const fd = new Feeds(), s = { localPlayerId: 'b', world: { players: new Map(), zones: [] }, map: {} } as never, wait = (sec: number): SimEvent => ({ t: 'wait', to: 'b', what: 'mark', s: sec });
  fd.onEvent(wait(5), s);
  fd.tick(1.5);
  fd.onEvent(wait(3.5), s);
  assert.equal(fd.notices.length, 1);
  assert.equal(Math.ceil(fd.notices[0]!.until! - fd.clock), 4);
});

describe('on a real server', () => {
  let srv: RunningServer, a: Bot, b: Bot;
  before(async () => {
    srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, seeds: [7], quiet: true });
    [a, b] = await Promise.all(['Ashdown', 'Birch'].map((n) => new Bot(srv.port, n).online())) as [Bot, Bot];
  });
  after(async () => { await a.stop(); await b.stop(); await srv.close(); });

  test('others read five lines, the writer is told how long to wait, then it goes on', async () => {
    await a.join(LOBBY);
    await b.join(LOBBY);
    await until('both', () => b.session!.world.players.size === 2 && a.session!.world.players.size === 2);
    a.events.length = b.events.length = 0;
    const say = (i: number) => a.session!.act({ type: 'chat', text: `line ${i}`, teamOnly: false }), read = () => of(b.events, 'chat').length, waits = () => of(a.events, 'wait').filter((e) => e.what === 'chat').map((e) => e.s);
    for (let i = 0; i < 9; i++) { say(i); await sleep(300); }
    assert.equal(read(), 5);
    assert.equal(waits()[0], 5);
    assert.ok(waits().length > 2 && waits().every((s, i, l) => !i || s < l[i - 1]), waits().join());
    assert.equal(of(b.events, 'wait').length, 0, 'nobody else hears of it');
    await sleep(waits().at(-1)! * 1000);
    say(9);
    await until('the next line', () => read() === 6);
  });
  test('leaving and joining again does not end the silence, and changing the name, joining and creating have their own', async () => {
    const waits: [Spam, number][] = [];
    a.lobby.onWait = (what, s) => waits.push([what, s]);
    a.events.length = 0;
    for (let i = 0; i < 6; i++) { a.session!.act({ type: 'chat', text: `more ${i}`, teamOnly: false }); await sleep(300); }
    assert.ok(of(a.events, 'wait').some((e) => e.s === 15), 'the second time within a minute');
    a.session!.dispose();
    await a.join(LOBBY);
    a.events.length = 0;
    a.session!.act({ type: 'chat', text: 'back again', teamOnly: false });
    const left = await until('the rest of the 15 s', () => of(a.events, 'wait')[0]);
    assert.ok(left.s > 5 && left.s < 15, `${left.s}`);
    let refused = '';
    for (let i = 0; i < 6 && !refused; i++) { a.session!.dispose(); await sleep(260); await a.join(LOBBY).catch((e: Error) => { refused = e.message; }); }
    assert.match(refused, /^You joined too often\. Again in [1-5] s$/);
    assert.equal(waits[0]![0], 'join');
    waits.length = 0;
    for (let i = 0; i < 4; i++) { a.lobby.connect(`Ash ${i}`); await sleep(280); }
    assert.deepEqual(waits, [['name', 5]]);
    a.lobby.connect('Ashdown 9');
    await sleep(100);
    assert.equal(waits.at(-1)![0], 'name');
  });
});
