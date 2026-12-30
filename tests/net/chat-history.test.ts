import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startServer } from '../../server/index.ts';
import type { SimEvent } from '../../src/core/types/events.ts';
import { Bot, sleep, until } from '../helpers/netkit.ts';

type ChatSync = Extract<SimEvent, { t: 'chatSync' }>;

test('online match chat history is sent on mid-match join and reconnect, filtered by team, and resets on a new match', async () => {
  const srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, tickets: 400, quiet: true }), LOBBY = 'official-1';
  const a = await new Bot(srv.port, 'Alpha', { ms: 25, jitter: 5 }).online();
  const b = await new Bot(srv.port, 'Bravo', { ms: 25, jitter: 5 }).online();
  let late: Bot | null = null;
  try {
    await a.join(LOBBY);
    await b.join(LOBBY);
    const room = srv.manager.lobbies.get(LOBBY)!.engine!.runner!.room;
    await until('battle', () => room.sim?.world.phase === 'battle' && a.session!.world.phase === 'battle' && b.session!.world.phase === 'battle');
    const teamOf = (bot: Bot) => bot.session!.world.players.get(bot.session!.localPlayerId)!.team;
    assert.notEqual(teamOf(a), teamOf(b));

    a.session!.act({ type: 'chat', text: 'gl hf all', teamOnly: false });
    await until('all chat delivered', () => b.events.some((e) => e.t === 'chat' && e.text === 'gl hf all'));
    await sleep(300);
    a.session!.act({ type: 'chat', text: 'alpha team secret', teamOnly: true });
    await until('alpha team chat delivered', () => a.events.some((e) => e.t === 'chat' && e.text === 'alpha team secret'));
    await sleep(300);
    b.session!.act({ type: 'chat', text: 'bravo team secret', teamOnly: true });
    await until('bravo team chat delivered', () => b.events.some((e) => e.t === 'chat' && e.text === 'bravo team secret'));

    // Mid-match joiner sees all-chat and own-team chat, never the other team's secret.
    late = await new Bot(srv.port, 'Latecomer', { ms: 25, jitter: 5 }).online();
    await late.join(LOBBY);
    await until('mid-match chat sync', () => late!.events.some((e) => e.t === 'chatSync'));
    const lateTeam = teamOf(late), firstSync = late.events.find((e): e is ChatSync => e.t === 'chatSync')!;
    const expectedTeamMsg = lateTeam === teamOf(a) ? ['Alpha', 'alpha team secret', true] : ['Bravo', 'bravo team secret', true];
    assert.deepEqual(firstSync.list.map((c) => [c.by, c.text, c.teamOnly]), [
      ['Alpha', 'gl hf all', false],
      expectedTeamMsg,
    ]);

    // Disconnect Alpha, send a message while offline, and verify reconnect restores it.
    a.events.length = 0;
    a.socket!.close();
    a.socket!.onclose?.(undefined as never);
    await sleep(300);
    b.session!.act({ type: 'chat', text: 'while you dropped', teamOnly: false });
    await until('late saw message', () => late!.events.some((e) => e.t === 'chat' && e.text === 'while you dropped'));
    await until('alpha reconnected with chat sync', () => !a.session!.reconnecting && a.events.some((e) => e.t === 'chatSync'), 10_000);
    const reSync = a.events.find((e): e is ChatSync => e.t === 'chatSync')!;
    assert.ok(reSync.list.some((c) => c.text === 'while you dropped' && !c.teamOnly));
    assert.ok(reSync.list.some((c) => c.text === 'alpha team secret' && c.teamOnly));
    assert.ok(!reSync.list.some((c) => c.text === 'bravo team secret'));

    // End the match and verify the next match starts with an empty chat history.
    const oldMatch = a.session!.match;
    room.sim!.world.tickets.red = 0;
    await until('match ended', () => room.sim?.world.phase === 'ended');
    room.sim!.world.clock = 0.05;
    await until('next match started', () => a.session!.match > oldMatch && a.session!.initialised, 15_000);
    await sleep(300);
    const freshRoom = srv.manager.lobbies.get(LOBBY)!.engine!.runner!.room;
    assert.equal((freshRoom as unknown as { battle: { chatLog: unknown[] } }).battle.chatLog.length, 0);
    const freshJoiner = await new Bot(srv.port, 'Fresh', { ms: 25, jitter: 5 }).online();
    try {
      await freshJoiner.join(LOBBY);
      await sleep(300);
      assert.ok(!freshJoiner.events.some((e) => e.t === 'chatSync'), 'new match sends no chat history from previous match');
    } finally {
      await freshJoiner.stop();
    }
  } finally {
    await Promise.all([a, b, ...(late ? [late] : [])].map((x) => x.stop()));
    await srv.close();
  }
});
