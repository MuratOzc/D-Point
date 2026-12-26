import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startServer } from '../../server/index.ts';
import type { Seat } from '../../server/room/seat.ts';
import { Bot, sleep, until } from '../helpers/netkit.ts';
import { roomOf } from '../helpers/rooms.ts';

const LOBBY = 'official-1';

test('a dead player gets the teammate he watches as smoothly as his own surroundings, also after a lost line', async () => {
  const srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, quiet: true }), all: Bot[] = [];
  try {
    for (const n of ['Alpha', 'Bravo', 'Charlie']) { const b = await new Bot(srv.port, n, { ms: 20, jitter: 5 }).online(); all.push(b); await b.join(LOBBY); }
    const room = roomOf(srv, LOBBY), sim = room.sim!, seats = (room as unknown as { seats: Map<string, Seat> }).seats;
    for (const b of all) assert.equal(b.session!.spawn('m18', { point: 1 }), null);
    await until('three tanks', () => all.every((b) => b.me?.alive));
    const dead = all.find((b) => all.some((o) => o !== b && o.team === b.team))!, mate = all.find((o) => o !== dead && o.team === dead.team)!, s = dead.session!, seat = seats.get(s.localPlayerId)!, id = mate.me!.id;
    sim.destroy(dead.me!.id, 'crew');
    await until('the loss', () => dead.me?.alive === false);
    s.watch(id);
    await until('the ride', () => seat.riding === id);
    mate.input.throttle = 1;
    await sleep(1500);
    const v = s.world.vehicles.get(id)!, seen = new Set<number>(), end = performance.now() + 1000;
    while (performance.now() < end) { seen.add(v.pos.z * 1e4 + v.pos.x); await sleep(14); }
    assert.ok(seen.size > 25, `${seen.size} places in a second`);
    assert.ok(v.pos.distanceTo(sim.world.vehicles.get(id)!.pos) < 6);
    dead.socket!.close();
    await until('the lost line', () => s.reconnecting);
    await until('the way back', () => !s.reconnecting && seat.riding === id, 20_000);
    assert.equal(s.world.vehicles.get(id)!.alive, true);
    s.watch(null);
    await until('the end of it', () => seat.riding === null);
  } finally {
    await Promise.all(all.map((b) => b.stop()));
    await srv.close();
  }
});
