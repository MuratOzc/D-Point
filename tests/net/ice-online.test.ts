import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { explode } from '../../src/battle/match/blast.ts';
import { createMap, type GameMap } from '../helpers/maps.ts';
import { ICE, THIN } from '../../src/world/maps/snow/layout.ts';
import { startServer } from '../../server/index.ts';
import { core } from '../helpers/match-range.ts';
import { Bot, sleep, until } from '../helpers/netkit.ts';

test('online: a tank and shells break the ice alike for the driver, the server and whoever joins later', async () => {
  const srv = await startServer({ port: 0, bots: 'off', threads: false, warmupS: 0, seeds: [7], quiet: true }), bots = await Promise.all(['Driver', 'Late'].map((n) => new Bot(srv.port, n, { ms: 40, jitter: 12 }).online())), [driver, late] = bots as [Bot, Bot];
  try {
    await driver.enter(driver.lobby.create({ name: 'Ice', era: 'ww2', max: 4, map: 'snow', private: false, bots: 'off' }, (id, seed) => createMap(id, seed)));
    const lobby = [...srv.manager.lobbies.values()].find((l) => l.engine?.runner?.room.sim?.map.id === 'snow')!, room = lobby.engine!.runner!.room, sim = room.sim!, map = sim.map as GameMap, t = THIN[1];
    assert.equal(driver.session!.spawn('tiger1', { point: 1 }), null);
    await until('the tank', () => driver.me);
    room.teleport(driver.session!.localPlayerId, t.x, t.z + 14, Math.PI);
    driver.input.throttle = 1;
    const from = performance.now();
    await until('the ice to break', () => sim.world.destroyed.size > 2, 12_000);
    const after = (performance.now() - from) / 1000;
    for (const [dx, dz, tntKg] of [[-14, -8, 2], [-11.5, -8, 2], [12, -14, 60]] as const) explode(core(sim), new Vector3(t.x + dx, ICE, t.z + dz), { tntKg, surface: map.surface(t.x + dx, t.z + dz, 1), by: { vehicleId: -1, playerId: 'x', team: 'red', name: 'x', weapon: 'x' } as never, shell: null, skip: -1, dist: 0 });
    await sleep(1500);
    await late.enter(late.lobby.join(lobby.id, (id, seed) => createMap(id, seed)));
    const list = (s: Iterable<number>) => [...s].sort((a, b) => a - b).join();
    for (const b of bots) await until(`the same floes for ${b.name}`, () => b.session!.world.craters.length === 3 && list(b.session!.world.destroyed) === list(sim.world.destroyed), 6000);
    let water = 0, n = 0;
    for (let x = t.x - 30; x < t.x + 30; x += 0.4) for (let z = t.z - 30; z < t.z + 30; z += 0.4) {
      const on = map.surface(x, z, 1);
      if (on === 'water') water++;
      n++;
      for (const b of bots) assert.equal((b.session!.map as GameMap).surface(x, z, 1), on, `${b.name} at ${x},${z}`);
    }
    console.log(`broke ${after.toFixed(2)} s after the start, ${sim.world.destroyed.size} floes, ${water} of ${n} points open water, the same three times; tank at ${driver.me?.pos.y.toFixed(2)} m`);
    assert.ok(water > 200);
  } finally { await Promise.all(bots.map((b) => b.stop())); await srv.close(); }
});
