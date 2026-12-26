import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { startServer } from '../../server/index.ts';
import { Bot, until } from '../helpers/netkit.ts';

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
