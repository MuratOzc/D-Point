import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { createMap, type GameMap } from '../../src/world/map.ts';
import { fairWays, goodStarts, hiddenStarts, long, mapsOf, repeats, type Pt } from '../helpers/survey.ts';
import { Canal } from '../../src/world/maps/city/layout.ts';
import { runBattle } from '../helpers/battle.ts';

const SEEDS = [7, 42, 1234], get = mapsOf('city');

test('same seed gives the same city; the streets do not change with the seed', async () => {
  const a = await get(7), b = await createMap('city', 7), c = await get(42), town = (m: GameMap): unknown => m.buildings!.map((h) => [h.shape.name, h.x, h.z, h.yaw]);
  repeats(a, b, c);
  assert.deepEqual(town(a), town(c));
});

test('layout: sites west to east, landmarks, the load of the buildings', async () => {
  for (const s of SEEDS) {
    const m = await get(s), [a, b, d] = m.zones;
    assert.deepEqual([a.id, b.id, d.id], ['A', 'B', 'D']);
    assert.ok(a.x < b.x - 350 && b.x < d.x - 350 && m.zones.every((z) => Math.abs(z.z) < 60));
    assert.ok(m.airHalf >= 7000 && m.groundHalf === 660);
    for (const k of ['shedD', 'clock', 'steeple', 'bazaar', 'hotel', 'casting', 'rolling', 'chimneyA', 'watertower']) assert.ok(m.buildings!.some((h) => h.shape.name === k), `${s}: no ${k}`);
    for (const k of ['shard', 'stubwall', 'tram', 'mast', 'adpillar', 'barge', 'quaycrane', 'steamer', 'statue', 'bufferstop', 'signal', 'rebar', 'wagon', 'car', 'lamp', 'barricade'] as const) assert.ok(m.props.some((p) => p.kind === k), `${s}: no ${k}`);
    const cells = m.props.filter((p) => p.part).length;
    assert.ok(cells <= 18000, `building cells ${cells}`);
    assert.equal(m.bridges.length, 5);
  }
});

test('spawns are flat, dry, clear and out of sight', async () => {
  for (const s of SEEDS) {
    const m = await get(s);
    goodStarts(m, `seed ${s}`, m.waterLevel + 1.5, 18);
    hiddenStarts(m, `seed ${s}`);
  }
});

test('both teams reach every site, and equally fast', async () => {
  for (const s of SEEDS) fairWays(await get(s), `seed ${s}`, [0.92, 1.087], { of: (times) => times.reduce((a, b) => a + b) / 3 });
});

test('every street is open from end to end', async () => {
  const m = await get(7);
  for (const r of m.roads) {
    if (r.kind === 'rail') continue;
    for (let i = 0; i + 12 < r.pts.length; i += 6) {
      const part = r.pts.slice(i, i + 13), a = part[0], b = part.at(-1)!, p = m.findPath(a.x, a.z, b.x, b.z);
      assert.ok(p.length && long(p) < long(part) * 1.35 + 10, `${r.kind} of ${r.width} m blocked near ${part[6].x.toFixed(0)},${part[6].z.toFixed(0)}`);
    }
  }
});

test('both ways over the canal: five bridges, and two slipways once they are down', async () => {
  const m = await get(7), n = new Vector3();
  for (const p of m.bridges) assert.ok(m.height(p.x, p.z) > 5, 'deck');
  for (const r of m.roads.filter((q) => q.width === 6 && q.kind === 'street')) for (const p of r.pts) {
    assert.ok(m.height(p.x, p.z) > m.waterLevel - 1.1, `slipway too deep at ${p.x.toFixed(0)},${p.z.toFixed(0)}`);
    assert.ok(m.normal(p.x, p.z, n).y > 0.93, `slipway too steep at ${p.x.toFixed(0)},${p.z.toFixed(0)}`);
  }
});

test('bots fight in the streets without getting stuck', async () => {
  const m = await get(7), s = runBattle({ map: m, era: 'modern', seed: 3, seconds: 240 });
  console.log(`shooters ${s.shooters}/${s.bots}, kills ${s.kills.blue}:${s.kills.red}, worst stuck ${s.worstStuck.toFixed(0)} s, step ${s.stepMs.toFixed(3)} ms, think ${s.thinkMs.toFixed(3)} ms`);
  assert.ok(s.shooters >= 14);
  assert.equal(s.stuckBots, 0);
  assert.ok(process.env.CI || s.stepMs + s.thinkMs < 1.5);
});

test('whoever lands in the canal finds a way out', async () => {
  const m = await get(7), canal = new Canal(), goal = m.zones[1];
  for (let z = -600; z <= 600; z += 15) {
    const from = canal.beside(z, 0), path = m.findPath(from.x, from.z, goal.x, goal.z), end = path.at(-1);
    let p = from, way = 0;
    for (const q of path) for (let left = Math.hypot(q.x - p.x, q.z - p.z); left > 0 && m.height(p.x, p.z) <= 4; left = Math.hypot(q.x - p.x, q.z - p.z)) { const k = Math.min(1, 1 / left); p = { x: p.x + (q.x - p.x) * k, z: p.z + (q.z - p.z) * k }; way += Math.min(1, left); }
    assert.ok(end && Math.hypot(end.x - goal.x, end.z - goal.z) < 30, `no way out at z ${z}`);
    assert.ok(way < 220, `a long way out at z ${z}`);
  }
});

test('under a bridge the route starts in the canal, not on the deck above', async () => {
  const m = await get(7), goal = m.zones[1];
  const wall = (from: Pt, y0: number, path: readonly Pt[]) => {
    let p = from, y = y0;
    for (const q of path) {
      const k = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.z - p.z)));
      for (let i = 1; i <= k; i++) {
        const x = p.x + ((q.x - p.x) * i) / k, z = p.z + ((q.z - p.z) * i) / k, h = m.height(x, z, y);
        if (Math.abs(h - y) > 1.5) return `${x.toFixed(0)},${z.toFixed(0)}`;
        y = h;
      }
      p = q;
      if (y > 4) return null;
    }
    return 'never up';
  };
  for (const b of m.bridges) for (const u of [-6, 0, 6]) for (const v of [-4, 0, 4]) {
    const at = { x: b.x + u, z: b.z + v }, y = m.height(at.x, at.z, 0);
    assert.ok(y < 0, 'starts on the bed');
    assert.equal(wall(at, y, m.findPath(at.x, at.z, goal.x, goal.z, y)), null, `from under the bridge at ${b.x.toFixed(0)},${b.z.toFixed(0)}`);
  }
});
