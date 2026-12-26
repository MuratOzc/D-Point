import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { MapId } from '../../src/core/types/ids.ts';
import { OUTDATED } from '../../src/world/made/outdated.ts';
import { startServer, type RunningServer } from '../../server/index.ts';
import { Bot, sharedMap } from '../helpers/netkit.ts';
import { simOf } from '../helpers/rooms.ts';

let srv: RunningServer;
before(async () => { srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, quiet: true }); });
after(() => srv.close());

test('server and browser hold the same city, and a browser with another one is sent away with the reason', async () => {
  const host = await new Bot(srv.port, 'Host').online(), late = await new Bot(srv.port, 'Late').online();
  const s = await host.enter(host.lobby.create({ name: 'City', era: 'ww2', max: 4, map: 'city', private: false, bots: 'off' }, sharedMap)), { id } = host.seat!;
  assert.ok(s.initialised);
  assert.ok(s.map.print);
  assert.equal(simOf(srv, id).map.print, s.map.print);
  const other = (print: string) => async (map: MapId) => Object.create(await sharedMap(map), { print: { value: print } });
  for (const print of ['another', '']) await assert.rejects(late.lobby.join(id, other(print)), { message: OUTDATED });
  assert.equal(simOf(srv, id).world.players.size, 1);
  assert.equal(host.lost, null);
  assert.ok((await late.join(id)).initialised, 'with the right map it may join');
  await host.stop();
  await late.stop();
});
