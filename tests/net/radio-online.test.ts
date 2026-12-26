import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Speaker } from '../../src/sound/radio/desk.ts';
import { mateVoice, type LineId } from '../../src/sound/radio/lines.ts';
import { Watch } from '../../src/sound/radio/watch.ts';
import { RADIO_MSGS } from '../../src/core/types/input.ts';
import { parseClientMsg } from '../../src/net/protocol.ts';
import { startServer } from '../../server/index.ts';
import { Patience } from '../../src/battle/match/patience.ts';
import { core } from '../helpers/match-range.ts';
import { Bot, sleep, until } from '../helpers/netkit.ts';

const LOBBY = 'official-1';

test('online a message reaches the own team only, in the voice of its sender on every screen', async () => {
  const srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, seeds: [7], quiet: true }), people = await Promise.all(['Ashdown', 'Birch', 'Corrigan'].map((n) => new Bot(srv.port, n, { ms: 20, jitter: 5 }).online()));
  try {
    for (const p of people) await p.join(LOBBY);
    await until('all three on every screen', () => people.every((p) => p.session!.world.players.size === 3));
    const a = people.find((p) => people.some((q) => q !== p && q.team === p.team))!, b = people.find((p) => p !== a && p.team === a.team)!, c = people.find((p) => p.team !== a.team)!;
    const hear = (p: Bot): { line: LineId; by: Speaker }[] => {
      const out: { line: LineId; by: Speaker }[] = [], watch = new Watch((line, by) => { out.push({ line, by }); return true; }), { world, localPlayerId } = p.session!;
      for (const e of p.events.splice(0)) watch.onEvent(e, world, localPlayerId, world.time);
      return out;
    };
    const sim = srv.manager.lobbies.get(LOBBY)!.engine!.runner!.room.sim!, id = a.session!.localPlayerId;
    for (const p of people) p.events.length = 0;
    for (const [i, msg] of RADIO_MSGS.entries()) {
      const text = JSON.stringify({ t: 'act', a: { type: 'radio', msg } });
      assert.deepEqual(parseClientMsg(text), JSON.parse(text));
      core(sim).players.get(id)!.patience = new Patience();
      if (i < 3) a.session!.act({ type: 'radio', msg }); else sim.act(id, { type: 'radio', msg });
      await until(msg, () => [a, b].every((p) => p.events.some((e) => e.t === 'radio' && e.msg === msg)));
    }
    await sleep(200);
    const own = hear(a), ally = hear(b), foe = hear(c);
    assert.deepEqual(own.map((x) => x.line), [...RADIO_MSGS]);
    assert.deepEqual(ally.map((x) => x.line), [...RADIO_MSGS]);
    assert.deepEqual(foe, []);
    for (const x of [...own, ...ally]) assert.equal(x.by.voice, mateVoice(a.name));
    assert.ok(own.every((x) => x.by.sent === 'self') && ally.every((x) => x.by.sent === 'mate'));

    core(sim).events.push({ t: 'zone', zone: 'D', team: a.team as 'blue', by: [], state: 'captured' });
    await sleep(500);
    const [one, two] = [hear(a), hear(b)];
    assert.deepEqual([one, two].map((l) => l.map((x) => x.line)), [['tookD'], ['tookD']]);
    assert.equal(one[0].by.voice, two[0].by.voice);
  } finally { await Promise.all(people.map((p) => p.stop())); await srv.close(); }
});
