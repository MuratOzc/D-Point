import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Quaternion, Vector3 } from 'three';
import type { VehicleId } from '../../src/core/types/ids.ts';
import { getDef } from '../../src/content/index.ts';
import { startServer } from '../../server/index.ts';
import { Bot, sleep, until } from '../helpers/netkit.ts';

describe('load', () => {
  test('16 players stay under 40 KB/s each and well inside the tick budget', { timeout: 120_000 }, async () => {
    const srv = await startServer({ port: 0, bots: 'off', countries: false, warmupS: 0, seeds: [7], quiet: true }), n = 16, bots: Bot[] = [];
    try {
      for (let i = 0; i < n; i++) bots.push(await new Bot(srv.port, `Player ${i + 1}`).online());
      await Promise.all(bots.map((b) => b.join('official-1')));
      await until('everyone listed', () => bots.every((b) => b.session!.world.players.size === n));
      const teams = bots.filter((b) => b.team === 'blue').length;
      assert.equal(teams, n / 2);
      for (const b of bots) srv.manager.post(srv.manager.lobbies.get('official-1')!, { k: 'test', o: { player: b.name, sp: 3000 } });
      await until('points for aircraft', () => bots.every((b) => [...b.session!.world.players.values()].some((p) => p.sp >= 3000)));
      const pick: VehicleId[] = ['t34_85', 'wirbelwind', 'tiger1', 'bf109k', 'sherman76', 'p51d', 'm18', 'panther_g'];
      bots.forEach((b, i) => {
        const id = pick[i % pick.length]!, air = getDef(id).kind === 'air';
        assert.equal(b.session!.spawn(id, { point: air ? 'air' : i % 3 }), null);
        b.input.throttle = 1;
        let t = i;
        const away = new Vector3(0, 0, 1), q = new Quaternion();
        b.onFrame = (dt) => {
          t += dt;
          b.input.steer = Math.sin(t * 0.5);
          b.input.aim.copy(away).applyQuaternion(q.setFromAxisAngle(new Vector3(0, 1, 0), (b.team === 'blue' ? Math.PI : 0) + Math.sin(t * 0.3))).setY(air ? 0.02 : 0.05).normalize();
          b.input.fire = b.input.fireSecondary = Math.sin(t * 2) > 0;
        };
      });
      await until('all deployed', () => bots.every((b) => b.me));
      await sleep(1500);
      const from = srv.stats().bytesOut, t0 = performance.now();
      await sleep(10_000);
      const s = srv.stats(), kbs = (s.bytesOut - from) / 1024 / ((performance.now() - t0) / 1000) / n, l = s.lobbies[0];
      console.log(`# ${n} players: ${kbs.toFixed(1)} KB/s per client, tick ${l.tickMs.toFixed(2)} ms average, ${l.tickMaxMs.toFixed(1)} ms peak, ${l.vehicles} vehicles, ${l.rejected} rejected poses`);
      assert.ok(kbs < 40, `${kbs.toFixed(1)} KB/s per client`);
      assert.ok(process.env.CI || l.tickMs < 6, `${l.tickMs.toFixed(2)} ms per tick`);
      assert.ok(bots.every((b) => b.session!.world.vehicles.size >= n / 2 && b.lost === null));
    } finally {
      for (const b of bots) await b.stop();
      await srv.close();
    }
  });
});
