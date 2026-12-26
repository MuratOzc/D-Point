import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Quaternion, Vector3 } from 'three';
import type { MapProp } from '../../src/world/types.ts';
import type { VehicleId } from '../../src/core/types/ids.ts';
import { DEG } from '../../src/core/math.ts';
import { getDef } from '../../src/content/index.ts';
import { STAMP_HZ } from '../../src/net/wire.ts';
import { encodeInput, parseClientMsg } from '../../src/net/protocol.ts';
import { TICK, neutralInput } from '../../src/battle/match/index.ts';
import { startServer } from '../../server/index.ts';
import { core } from '../helpers/match-range.ts';
import { Bot, until } from '../helpers/netkit.ts';
import { UP, table, plain, block, type Table } from '../helpers/table.ts';

async function liar(def: VehicleId, props: MapProp[], from: [number, number], y = 10): Promise<Table & { put(x: number, z: number, yaw?: number, gapS?: number): boolean }> {
  const t = await table(1), air = getDef(def).kind === 'air';
  assert.equal(t.spawn(0, def), null);
  plain(t.sim, props);
  const v = t.tank(0);
  let fix = 0;
  v.pos.set(from[0], y, from[1]);
  v.quat.identity();
  v.vel.set(0, 0, air ? 120 : 0);
  if (!air) t.tick(1);
  return {
    ...t,
    put: (x, z, yaw = 0, gapS = TICK) => {
      t.tick(gapS);
      t.told[0].length = 0;
      const pose = { ...v, pos: new Vector3(x, y, z), quat: new Quaternion().setFromAxisAngle(UP, yaw), vel: new Vector3(0, 0, air ? 120 : 0), spread: 1 };
      t.room.input(1, encodeInput({ fix, vehicle: v.id, view: t.sim.world.time, stamp: Math.round(t.sim.world.time * STAMP_HZ), input: neutralInput(), pose, fate: null, shot: false }, air));
      const no = t.told[0]!.find((m) => m.t === 'fix');
      if (no?.t === 'fix') fix = no.n;
      return !no;
    },
  };
}

describe('turning', () => {
  test('a hull turns as fast as its tracks allow, not at once', async () => {
    const t = await liar('tiger1', [], [0, 0]), def = getDef('tiger1'), rate = def.kind === 'ground' ? def.hullTraverseDegS * DEG : 0;
    let yaw = 0;
    for (let i = 0; i < 180; i++) assert.ok(t.put(0, 0, yaw += rate * TICK * 1.4), `after ${i} ticks of honest turning`);
    assert.ok(!t.put(0, 0, yaw + 2), 'the front swung round in one step');
    for (let i = 0; i < 60; i++) t.put(0, 0, yaw);
    assert.ok(t.put(0, 0, yaw + rate * 2, 2), 'two seconds of turning in one packet after a silent line');
    assert.ok(!t.put(0, 0, yaw + rate * 2 + Math.PI));
  });
  test('an aircraft cannot point its guns anywhere in an instant', async () => {
    const t = await liar('p51d', [], [0, 0], 800);
    let z = 0, yaw = 0;
    for (let i = 0; i < 120; i++) assert.ok(t.put(0, z += 120 * TICK, yaw += 40 * DEG * TICK), `after ${i} ticks of a hard turn`);
    assert.ok(!t.put(0, z + 2, yaw + 1));
  });
});

describe('walls', () => {
  const wall = [block(1, 0, 20, 12, 0.2)];
  test('the nose cannot poke through a thin wall, and nobody hops over it', async () => {
    const t = await liar('tiger1', wall, [0, 10]), half = getDef('tiger1').dims[2] / 2;
    assert.ok(t.put(0, 20 - half - 0.3), 'up to the wall');
    assert.ok(t.put(0, 20 - half + 0.4), 'physics settles a little inside');
    assert.ok(!t.put(0, 20 - half + 2), 'nose through the wall');
    assert.ok(!t.put(0, 20 + half + 0.5), 'over to the other side in one step');
    assert.ok(t.tank(0).pos.z < 20 - half + 0.5);
  });
  test('a side street is open, and a wall that has fallen is no wall', async () => {
    const t = await liar('tiger1', [block(1, -4, 20, 2, 8), block(2, 4, 20, 2, 8), block(3, 0, 40, 12, 0.2)], [0, 5]);
    for (let z = 5; z < 34; z += 0.4) assert.ok(t.put(0, z), `between two houses at ${z.toFixed(1)}`);
    assert.ok(!t.put(0, 40));
    t.sim.world.destroyed.add(3);
    for (let z = 34; z < 44; z += 0.4) assert.ok(t.put(0, z), `over the rubble at ${z.toFixed(1)}`);
  });
  test('whoever stands in a wall after all can still get out', async () => {
    const t = await liar('tiger1', wall, [0, 19]), gone = t.sim.world.destroyed;
    gone.add(1);
    assert.ok(t.put(0, 19.5));
    gone.delete(1);
    for (let z = 19.2; z > 12; z -= 0.3) assert.ok(t.put(0, z), `backing out at ${z.toFixed(1)}`);
  });
});

describe('running things down', () => {
  test('a wall clipped at its end breaks for everyone, but only within reach and only what the tank can crush', async () => {
    const weak = { crushT: 10, kind: 'fence', part: undefined } as const;
    const t = await table(2);
    assert.equal(t.spawn(0, 'tiger1'), null);
    plain(t.sim, [block(1, 6, 0, 5, 0.2, weak), block(2, 30, 0, 5, 0.2, weak), block(3, -3, 0, 1, 1)]);
    const v = t.tank(0), gone = t.sim.world.destroyed;
    v.pos.set(0, 10, 0); v.vel.set(0, 0, 0);
    t.room.message(1, { t: 'crush', ids: [1, 2, 3, 999_999] });
    assert.deepEqual([...gone], [1]);
    t.room.message(2, { t: 'crush', ids: [2] });
    assert.ok(!gone.has(2), 'nobody without a tank crushes anything');
    for (const ids of ['1', [], [1.5], [-1], Array(65).fill(1), [null]]) assert.equal(parseClientMsg(JSON.stringify({ t: 'crush', ids })), null);
  });
  test('only what the hull really meets goes down: no thin ice beside it, nothing under the bridge it drives on', async () => {
    const t = await table(1), ice = { crushT: 42, kind: 'icesheet', part: undefined, deck: true, y: 9.7, half: [7, 0.15, 7] } as unknown as Partial<MapProp>, weak = { crushT: 10, kind: 'fence', part: undefined } as const;
    assert.equal(t.spawn(0, 'tiger1'), null);
    plain(t.sim, [block(1, 8.6, 0, 7, 7, ice), block(2, 0, 0, 2, 0.2, { ...weak, y: 2 }), block(3, 0, 40, 7, 7, ice), block(4, 0, 60, 2, 0.2, weak)]);
    const v = t.tank(0), gone = t.sim.world.destroyed;
    const at = (z: number): number[] => {
      v.quat.identity();
      t.sim.applyPose('p1', { pos: new Vector3(0, 10, z), quat: v.quat, vel: new Vector3(0, 0, 5) });
      v.pos.set(0, 10, z); v.vel.set(0, 0, 5);
      t.sim.step(TICK);
      return [...gone];
    };
    assert.deepEqual(at(0), []);
    assert.deepEqual(at(40), [3], 'ice breaks under the tank');
    assert.deepEqual(at(60), [3, 4], 'a fence at its own height');
  });
  test('after a drive through the woods every screen and the server agree on what fell', async () => {
    const srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, seeds: [7], quiet: true }), lobby = 'official-1';
    const bots = await Promise.all(['Alpha', 'Bravo'].map((n) => new Bot(srv.port, n, { ms: 30, jitter: 10 }).online()));
    try {
      await Promise.all(bots.map((b) => b.join(lobby)));
      const room = srv.manager.lobbies.get(lobby)!.engine!.runner!.room, sim = room.sim!, near: MapProp[] = [], n = new Vector3();
      for (const b of bots) assert.equal(b.session!.spawn('tiger1', { point: 1 }), null);
      await until('the tanks', () => bots.every((b) => b.me));
      const lanes: { x: number; z: number; yaw: number; trees: number }[] = [];
      for (let x = -1500; x <= 1500; x += 60) for (let z = -1100; z <= 1100; z += 60) for (let yaw = 0; yaw < 6; yaw += 0.8) {
        const hit = new Set<number>();
        let open = true;
        for (let d = 0; d <= 50 && open; d += 5) {
          const px = x + Math.sin(yaw) * d, pz = z + Math.cos(yaw) * d;
          open = sim.map.normal(px, pz, n).y > 0.97 && sim.map.height(px, pz) > sim.map.waterLevel + 1 && sim.map.queryProps(px, pz, 4, near).every((p) => p.crushT < 50 && (d > 8 || !p.solid));
          for (const p of sim.map.queryProps(px, pz, 1.6, near)) hit.add(p.id);
        }
        if (open) lanes.push({ x, z, yaw, trees: hit.size });
      }
      lanes.sort((a, b) => b.trees - a.trees);
      const first = lanes[0], picks = [first, lanes.find((l) => Math.hypot(l.x - first.x, l.z - first.z) > 150)!];
      assert.ok(picks[1].trees >= 5, 'no woods');
      bots.forEach((b, i) => {
        room.teleport(b.session!.localPlayerId, picks[i].x, picks[i].z, picks[i].yaw);
        b.input.throttle = 1;
      });
      await until('trees to fall', () => sim.world.destroyed.size >= 8, 25_000).catch(() => assert.fail(`${sim.world.destroyed.size} fell`));
      for (const b of bots) { b.input.throttle = b.input.steer = 0; b.input.brake = true; }
      const list = (s: ReadonlySet<number>) => [...s].sort((a, b) => a - b).join();
      await until('agreement', () => bots.every((b) => list(b.session!.world.destroyed) === list(sim.world.destroyed)), 4000)
        .catch(() => assert.fail(JSON.stringify(bots.map((b) => ({ onlyHere: [...b.session!.world.destroyed].filter((x) => !sim.world.destroyed.has(x)), missing: [...sim.world.destroyed].filter((x) => !b.session!.world.destroyed.has(x)) })))));
    } finally { await Promise.all(bots.map((b) => b.stop())); await srv.close(); }
  });
});

describe('ramming', () => {
  const chase = async (ping: number) => {
    const t = await table(2);
    assert.equal(t.spawn(0, 'tiger1'), null);
    assert.equal(t.spawn(1, 't34_85'), null);
    plain(t.sim, []);
    const a = t.tank(0), b = t.tank(1), len = (getDef('tiger1').dims[2] + getDef('t34_85').dims[2]) / 2, c = core(t.sim), trail: number[] = [];
    const slow = 5, fast = 13, quat = new Quaternion();
    a.invulnerableUntil = b.invulnerableUntil = 0;
    a.pos.set(0, 10, -30); b.pos.set(0, 10, 0);
    let za = -30, zb = 0, va = fast, gap = Infinity;
    for (let i = 0; i < 360; i++) {
      zb += slow * TICK;
      trail.push(zb);
      const shown = trail[Math.max(0, trail.length - 1 - Math.round(ping / 1000 / TICK))];
      za += va * TICK;
      if (za > shown - len) { za = shown - len; va = Math.min(va, slow); }
      t.sim.setPing('p1', ping);
      t.sim.applyPose('p1', { pos: new Vector3(0, 10, za), quat, vel: new Vector3(0, 0, va) });
      t.sim.applyPose('p2', { pos: new Vector3(0, 10, zb), quat, vel: new Vector3(0, 0, slow) });
      t.sim.step(TICK);
      gap = Math.min(gap, zb - za - len);
    }
    assert.ok(c.vehs.get(a.id)!.rammedAt === undefined || c.vehs.get(b.id)!.rammedAt !== undefined);
    return { hurt: b.modules.some((m) => m.hp < m.max), gap };
  };
  test('a hit from behind counts on a slow line too', async () => {
    const near = await chase(0), late = await chase(250);
    assert.ok(late.gap > 1, `the server never saw them touch: ${late.gap.toFixed(2)} m`);
    assert.ok(near.hurt && late.hurt, JSON.stringify({ near, late }));
  });
});
