import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Quaternion, Vector3 } from 'three';
import type { SimEvent } from '../../src/core/types/events.ts';
import { TICK } from '../../src/battle/match/index.ts';
import { startServer } from '../../server/index.ts';
import { Bot, sleep, until } from '../helpers/netkit.ts';
import { UP, table, plain } from '../helpers/table.ts';

describe('gunnery', () => {
  test('a round leaves the way the gun pointed on the shooter\'s screen, not the way the recoil threw it', async () => {
    const srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, seeds: [7], quiet: true }), a = await new Bot(srv.port, 'Alpha', { ms: 40, jitter: 10 }).online();
    try {
      await a.join('official-1');
      const sim = srv.manager.lobbies.get('official-1')!.engine!.runner!.room.sim!, off: number[] = [], drain = sim.drainEvents.bind(sim);
      sim.drainEvents = () => {
        const events = drain();
        for (const e of events) if (e.t === 'shot' && e.weapon === 0) off.push((Math.asin(e.dir[1]) - Math.asin(a.input.aim.y)) * 1000);
        return events;
      };
      assert.equal(a.session!.spawn('m18', { point: 1 }), null);
      await until('the tank', () => a.me);
      a.input.zeroM = 0;
      a.input.aim.set(0, 0.03, 1).applyQuaternion(new Quaternion().setFromAxisAngle(UP, 2 * Math.atan2(a.me!.quat.y, a.me!.quat.w))).normalize();
      await sleep(3500);
      a.input.fire = true;
      await until('four rounds', () => off.length >= 4, 40_000);
      a.input.fire = false;
      assert.ok(off.every((x) => Math.abs(x) < 2.5), `mrad above the line of aim: ${off.map((x) => x.toFixed(1)).join(', ')}`);
    } finally { await a.stop(); await srv.close(); }
  });
  test('a shot is seen once on the shooter\'s screen, however late the server answers', async () => {
    const srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, seeds: [7], quiet: true }), a = await new Bot(srv.port, 'Alpha', { ms: 20, jitter: 5 }).online();
    try {
      await a.join('official-1');
      const sim = srv.manager.lobbies.get('official-1')!.engine!.runner!.room.sim!, drain = sim.drainEvents.bind(sim), main = (e: SimEvent) => e.t === 'shot' && e.weapon === 0;
      let fired = 0;
      sim.drainEvents = () => { const events = drain(); fired += events.filter(main).length; return events; };
      assert.equal(a.session!.spawn('m18', { point: 1 }), null);
      await until('the tank', () => a.me);
      const line = a.socket!, send = line.send.bind(line), left = () => a.me!.weapons[0].reload, shown = () => a.events.filter(main).length;
      await sleep(2500);
      await until('a loaded gun', () => left() === 0);
      line.send = (d) => { setTimeout(() => send(d), 900); };
      a.input.fire = true;
      await until('the shot on the screen', shown, 5000);
      assert.equal(fired, 0);
      sim.world.vehicles.get(a.me!.id)!.smoke--;
      await until('the shot', () => fired, 5000);
      await sleep(1000);
      assert.deepEqual([shown(), fired], [1, 1], 'shown and fired');
      assert.ok(left() > 1, `the gun reloads, ${left().toFixed(1)} s to go`);
    } finally { await a.stop(); await srv.close(); }
  });
  test('a server that stalls for a moment makes up the lost time, so guns stay in step', async () => {
    const srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, seeds: [7], quiet: true }), a = await new Bot(srv.port, 'Alpha').online();
    try {
      await a.join('official-1');
      const w = srv.manager.lobbies.get('official-1')!.engine!.runner!.room.sim!.world;
      await sleep(1000);
      const t0 = performance.now(), w0 = w.time;
      for (let i = 0; i < 3; i++) { for (const end = performance.now() + 350; performance.now() < end;); await sleep(400); }
      await until('the lost time', () => (performance.now() - t0) / 1000 - (w.time - w0) < 0.1, 3000);
    } finally { await a.stop(); await srv.close(); }
  });
  test('nobody fires on the move as if standing still', async () => {
    const t = await table(1);
    t.spawn(0, 'tiger1');
    plain(t.sim, []);
    const v = t.tank(0), quat = new Quaternion();
    let z = 0;
    for (let i = 0; i < 180; i++) {
      z += 8 * TICK;
      t.sim.applyPose('p1', { pos: new Vector3(v.pos.x, 10, z), quat, vel: new Vector3(0, 0, 8), spread: 0.05 });
      if (i === 0) z = v.pos.z;
      t.sim.step(TICK);
    }
    assert.ok(v.spread > 2, `spread ${v.spread.toFixed(2)} at 8 m/s`);
  });
});
