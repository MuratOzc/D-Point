import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { destroyProp } from '../../src/battle/match/blast.ts';
import { ignite } from '../../src/battle/match/structures.ts';
import { startServer } from '../../server/index.ts';
import { core } from '../helpers/match-range.ts';
import { Bot, sleep, until } from '../helpers/netkit.ts';

describe('ruins', () => {
  test('whoever arrives or returns while a town falls ends up in the same ruins', async () => {
    const srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, seeds: [7], quiet: true }), lobby = 'official-1';
    const bots = await Promise.all(['Alpha', 'Bravo', 'Late'].map((n) => new Bot(srv.port, n, { ms: 40, jitter: 15 }).online())), [a, b, late] = bots as [Bot, Bot, Bot];
    let falling: ReturnType<typeof setInterval> | undefined;
    try {
      await Promise.all([a.join(lobby), b.join(lobby)]);
      const sim = srv.manager.lobbies.get(lobby)!.engine!.runner!.room.sim!, c = core(sim), w = sim.world, props = sim.map.props;
      let next = 0;
      const fall = (n: number) => { for (const end = Math.min(props.length - 60, next + n); next < end; next++) destroyProp(c, props[next].id, [3, -1, 2]); };
      fall(3000);
      let lit = 0;
      falling = setInterval(() => { fall(25); if (lit < 60) ignite(c, props[props.length - 60 + lit++].id); }, 40);
      await sleep(300);
      const back = a.session;
      a.socket!.close();
      await late.join(lobby);
      await until('the return', () => a.lost === null && a.session === back && a.session!.initialised && !a.session!.reconnecting);
      await sleep(500);
      clearInterval(falling);
      const list = (s: Iterable<number>) => [...s].sort((x, y) => x - y).join();
      for (const x of bots) {
        await until(`the same ruins for ${x.name}`, () => list(x.session!.world.destroyed) === list(w.destroyed), 5000);
        await until(`the same fires for ${x.name}`, () => list(x.session!.world.burning.keys()) === list(w.burning.keys()), 5000);
      }
      assert.ok(w.destroyed.size > 3100 && w.burning.size > 5, `${w.destroyed.size} broken, ${w.burning.size} on fire`);
    } finally { clearInterval(falling); await Promise.all(bots.map((x) => x.stop())); await srv.close(); }
  });
});
