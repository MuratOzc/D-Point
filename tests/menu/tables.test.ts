import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startServer } from '../../server/index.ts';
import { pingText, pingTone } from '../../src/menu/war/ping.ts';
import { Bot, until } from '../helpers/netkit.ts';

test('pingText hides bot and unmeasured ping and rounds measured human ping', () => {
  assert.equal(pingText({ bot: true, ping: 40 }), '—');
  assert.equal(pingText({ bot: false, ping: 0 }), '—');
  assert.equal(pingText({ bot: false, ping: 1 }), '1');
  assert.equal(pingText({ bot: false, ping: 45 }), '45');
  assert.equal(pingText({ bot: false, ping: 124.6 }), '125');
  assert.equal(pingTone({ bot: false, ping: 200 }, false), undefined);
  assert.equal(pingTone({ bot: false, ping: 205 }, false), 'amber');
  assert.equal(pingTone({ bot: false, ping: 350 }, false), 'amber');
  assert.equal(pingTone({ bot: false, ping: 355 }, false), 'them');
  assert.equal(pingTone({ bot: false, ping: 355 }, true), undefined);
  assert.equal(pingTone({ bot: true, ping: 355 }, false), undefined);
});

test('online players receive each other’s measured ping for the scoreboard', async () => {
  const srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, tickets: 400, quiet: true }), LOBBY = 'official-1';
  const a = await new Bot(srv.port, 'Alpha', { ms: 35, jitter: 5 }).online();
  const b = await new Bot(srv.port, 'Bravo', { ms: 60, jitter: 5 }).online();
  try {
    await a.join(LOBBY);
    await b.join(LOBBY);
    const players = () => [...a.session!.world.players.values()].filter((p) => !p.bot);
    await until('both pings received', () => players().length === 2 && players().every((p) => p.ping > 0), 8000);
    for (const p of players()) assert.ok(p.ping >= 1 && p.ping < 1000, `unexpected ping for ${p.name}: ${p.ping}`);
  } finally {
    await Promise.all([a.stop(), b.stop()]);
    await srv.close();
  }
});
