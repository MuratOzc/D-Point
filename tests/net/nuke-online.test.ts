import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startServer } from '../../server/index.ts';
import type { SimEvent } from '../../src/core/types/events.ts';
import { NUKE, RESTART_S } from '../../src/battle/match/consts.ts';
import { releaseNuke } from '../../src/battle/match/nuke.ts';
import { core } from '../helpers/match-range.ts';
import { Bot, until } from '../helpers/netkit.ts';

test('online every player gets the warning, the place of the flash and the time to watch it, with or without a vehicle', async () => {
  const srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, tickets: 400, seeds: [7], quiet: true }), LOBBY = 'official-1';
  const bots = await Promise.all(['Alpha', 'Bravo', 'Choosing'].map((n) => new Bot(srv.port, n, { ms: 40, jitter: 10 }).online())), [tank, bomber] = bots as [Bot, Bot, Bot];
  try {
    for (const b of bots) await b.join(LOBBY);
    const sim = srv.manager.lobbies.get(LOBBY)!.engine!.runner!.room.sim!, w = sim.world;
    await until('the battle', () => w.phase === 'battle' && bots.every((b) => b.session!.world.phase === 'battle'));
    assert.equal(tank.session!.spawn('t34_85', { point: 0 }), null);
    const p = w.players.get(bomber.session!.localPlayerId)!;
    p.nukeReady = true;
    await until('the reward', () => bomber.session!.world.players.get(p.id)!.nukeReady);
    assert.equal(bomber.session!.spawn('b29', { point: 'air', nuke: true }), null);
    await until('the bomber', () => bomber.me?.alive);
    const rt = core(sim).vehs.get(p.vehicleId!)!;
    rt.v.pos.set(0, 900, 0);
    assert.ok(releaseNuke(core(sim), rt));
    const of = (b: Bot, stage: string) => b.events.find((e) => e.t === 'nuke' && e.stage === stage) as Extract<SimEvent, { t: 'nuke' }> | undefined;
    await until('the release', () => bots.every((b) => of(b, 'released')));
    for (const s of w.shells.values()) if (s.def.type === 'NUKE') s.pos.y = NUKE.burstAglM + 80;
    await until('the flash', () => bots.every((b) => of(b, 'detonated') && b.session!.world.endReason === 'nuke'));
    for (const b of bots) {
      const clock = b.session!.world.clock, at = of(b, 'detonated')!.pos;
      assert.ok(at && at.every(Number.isFinite), `${b.name} does not know where`);
      assert.ok(clock > RESTART_S + NUKE.viewS - 1 && clock <= RESTART_S + NUKE.viewS + 0.1, `${b.name}: ${clock.toFixed(1)} s left`);
    }
  } finally {
    await Promise.all(bots.map((b) => b.stop()));
    await srv.close();
  }
});
