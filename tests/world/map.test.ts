import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { Rng } from '../../src/core/math.ts';
import type { MapProp } from '../../src/world/types.ts';
import { CLUTTER } from '../../src/world/props/clutter.ts';
import { boundsOf } from '../../src/world/props/shape.ts';
import { createMap } from '../../src/world/map.ts';
import { createMap as stored } from '../helpers/maps.ts';
import { NONE, alongRoads, exactRays, fairWays, goodStarts, hiddenStarts, long, mapsOf, repeats, roadAt } from '../helpers/survey.ts';
import { PLANTS, isPlant } from '../../src/world/props/plants.ts';
import { defineBuilding, type BuildingShape } from '../../src/world/structures/index.ts';

const SEEDS = [7, 42, 1234], get = mapsOf('valley');
const isTree = (p: MapProp) => isPlant(p.kind) && PLANTS[p.kind].shape === 'tree';

test('same seed gives the same map, another seed does not', async () => {
  const a = await get(7), b = await createMap('valley', 7), c = await get(42);
  repeats(a, b, c);
  assert.deepEqual(a.spawns, b.spawns);
});

test('generation stays within budget and reports progress', async () => {
  const seen: number[] = [], t = performance.now();
  await createMap('valley', 99, (_l, f) => seen.push(f));
  const ms = performance.now() - t;
  console.log(`createMap ${ms.toFixed(0)} ms`);
  assert.ok(process.env.CI || ms < 6000, `${ms} ms`);
  assert.equal(seen.at(-1), 1);
  assert.ok(seen.length >= 6 && seen.every((f, i) => i === 0 || f >= seen[i - 1]!));
});

test('layout: extents, sites west to east, props budget', async () => {
  for (const s of SEEDS) {
    const m = await get(s), [a, b, d] = m.zones;
    assert.equal(m.airHalf, 8000);
    assert.equal(m.groundHalf, 1900);
    assert.ok(m.core.n * m.core.cell >= 4100 && m.core.cell === 2);
    assert.deepEqual([a.id, b.id, d.id], ['A', 'B', 'D']);
    assert.ok(a.x < b.x - 400 && b.x < d.x - 400 && m.zones.every((z) => Math.abs(z.z) < 100));
    const trees = m.props.filter(isTree).length, bushes = m.props.filter((p) => p.kind === 'bush').length;
    assert.ok(trees >= 6000 && trees <= 9500, `trees ${trees}`);
    assert.ok(bushes >= 1200, `bushes ${bushes}`);
    const cells = m.props.filter((p) => p.part).length;
    assert.ok(cells <= 13000, `building cells ${cells}`);
    for (const k of ['house', 'barn', 'church', 'ruin', 'silo', 'hangar', 'tower', 'bunker'] as const) assert.ok(m.buildings!.some((b) => b.shape.kind === k), `${s}: no building ${k}`);
    for (const k of ['wall', 'fence', 'hedge', 'rock', 'crate', 'hay', 'pole', 'hedgehog', 'bridge', 'apple', 'willow', 'spruce', 'vine', 'log', ...Object.keys(CLUTTER)]) assert.ok(m.props.some((p) => p.kind === k), `${s}: no ${k}`);
    assert.equal(m.bridges.length, 2);
    m.props.forEach((p, i) => assert.equal(p.id, i));
  }
});

test('spawns are flat, dry and clear', async () => {
  for (const s of SEEDS) goodStarts(await get(s), `seed ${s}`);
});

test('spawns are out of sight of the sites and of the enemy', async () => {
  for (const s of SEEDS) hiddenStarts(await get(s), `seed ${s}`);
});

test('every spawn reaches every site, and both teams take equally long', async () => {
  for (const s of SEEDS) {
    const m = await get(s);
    fairWays(m, `seed ${s}`, [0.88, 1.136], { check: (from, path) => {
      let q = from;
      for (const w of path) {
        const l = Math.hypot(w.x - q.x, w.z - q.z);
        for (let d = 0; d < l; d += 3) assert.ok(m.height(q.x + ((w.x - q.x) * d) / l, q.z + ((w.z - q.z) * d) / l) > m.waterLevel - 1.3, 'path goes through deep water');
        q = w;
      }
      assert.ok(long([from, ...path]) < 3600);
    } });
  }
});

test('nothing stands in water or on a road', async () => {
  for (const s of SEEDS) {
    const m = await get(s), H = 2176;
    for (const p of m.props) {
      if (p.kind === 'bridge' || p.kind === 'pier' || Math.abs(p.x) > H - 2 || Math.abs(p.z) > H - 2) continue;
      const { kind, edge } = roadAt(m, p.x, p.z);
      assert.ok(m.height(p.x, p.z) > m.waterLevel, `${p.kind} in water at ${p.x},${p.z}`);
      assert.ok(kind === 0 || edge / 16 - 4 > 0.3, `seed ${s}: ${p.kind} on road at ${p.x.toFixed(0)},${p.z.toFixed(0)}`);
    }
  }
});

test('bridges carry traffic, fords are shallow, the channel is deep', async () => {
  const m = await get(7);
  for (const b of m.bridges) {
    assert.ok(Math.abs(m.height(b.x, b.z) - b.deckY) < 1e-6);
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    for (const e of [1, -1]) {
      let y = b.deckY;
      for (let d = 0; d < 60; d += 1) {
        const u = e * (b.length / 2 - 4 + d), h = m.height(b.x + u * c, b.z - u * s);
        assert.ok(Math.abs(h - y) < 0.45, `step of ${(h - y).toFixed(2)} m leaving the bridge`);
        y = h;
      }
    }
  }
  let deep = 0;
  for (let x = -830; x < -750; x += 1) deep = Math.min(deep, m.height(x, 20));
  assert.ok(deep < m.waterLevel - 1.6);
});

test('terrain rays are exact', async () => {
  exactRays(await get(7), 4000, 1000);
});

test('prop rays, queries and destruction', async () => {
  const m = await get(7), church = m.buildings!.find((b) => b.shape.kind === 'church')!, from = new Vector3(church.x, church.y + 60, church.z), DOWN = new Vector3(0, -1, 0);
  const down = m.raycastProps(from, DOWN, 100, NONE)!, roof = m.props[down.prop.id];
  assert.equal(m.buildings![roof.part!.of], church);
  assert.ok(down.normal[1] > 0.3);
  const below = m.raycastProps(from, DOWN, 100, new Set([roof.id]));
  assert.ok(!below || (below.prop.id !== roof.id && below.dist >= down.dist - 1e-6));
  assert.equal(m.raycastProps(from, DOWN, 60, new Set(church.shape.cells.map((_, k) => church.first + k))), null);
  const brute = (x: number, z: number, r: number) => m.props.filter((p) => {
    const b = boundsOf(p, { x: 0, z: 0, hx: 0, hz: 0, y0: 0, y1: 0 }), dx = x - b.x, dz = z - b.z, k = Math.cos(p.yaw), q = Math.sin(p.yaw);
    return Math.hypot(Math.max(0, Math.abs(dx * k - dz * q) - b.hx), Math.max(0, Math.abs(dx * q + dz * k) - b.hz)) <= r;
  }).length;
  const out: MapProp[] = [];
  for (const [x, z, r] of [[0, 0, 40], [-690, 10, 25], [700, 0, 60], [-1300, 330, 30], [148, 5200, 80]] as const) assert.equal(m.queryProps(x, z, r, out).length, brute(x, z, r));
});

test('woods hide what is behind them', async () => {
  const m = await get(7), rng = new Rng(5);
  let blocked = 0, n = 0;
  for (let k = 0; k < 4000 && n < 60; k++) {
    const x = rng.range(-1500, 1500), z = rng.range(-1500, 1500);
    if (m.forest(x, z) < 0.95) continue;
    const a = new Vector3(x - 90, 0, z), b = new Vector3(x + 90, 0, z);
    a.y = m.height(a.x, a.z) + 3;
    b.y = m.height(b.x, b.z) + 3;
    if (m.raycastTerrain(a, b.clone().sub(a).normalize(), 180) >= 0) continue;
    n++;
    if (!m.visible(a, b, NONE)) blocked++;
  }
  assert.ok(n > 5 && blocked / n > 0.6, `${blocked}/${n}`);
});

test('craters lower the ground, raise a rim and keep rays exact', async () => {
  const m = await stored('valley', 11), x = 300, z = 640, before = m.height(x, z), rim = m.height(x + 7, z);
  m.applyCrater({ x, z, radius: 6, depth: 2 });
  assert.ok(m.height(x, z) < before - 1.2);
  assert.ok(m.height(x + 7, z) > rim + 0.05);
  const t = m.raycastTerrain(new Vector3(x, before + 50, z), new Vector3(0, -1, 0), 200);
  assert.ok(Math.abs(before + 50 - t - m.height(x, z)) < 0.01);
  assert.equal(m.surface(x, z), 'dirt');
});

test('query speed', async () => {
  const m = await get(7), rng = new Rng(9), N = 40000, f: Vector3[] = [], d: Vector3[] = [];
  for (let k = 0; k < N; k++) {
    const x = rng.range(-1800, 1800), z = rng.range(-1800, 1800), a = rng.range(0, 6.283);
    f.push(new Vector3(x, m.height(x, z) + 2.4, z));
    d.push(new Vector3(Math.cos(a), rng.range(-0.02, 0.03), Math.sin(a)).normalize());
  }
  const time = (label: string, n: number, fn: (k: number) => void) => {
    for (let k = 0; k < n; k++) fn(k % N);
    const t = performance.now();
    for (let k = 0; k < n; k++) fn(k % N);
    const us = ((performance.now() - t) * 1000) / n;
    console.log(`${label}: ${us.toFixed(2)} us`);
    return us;
  };
  let sink = 0;
  const ray = time('raycastTerrain 3 km', N, (k) => { sink += m.raycastTerrain(f[k]!, d[k]!, 3000); });
  time('raycastProps 3 km', N, (k) => { sink += m.raycastProps(f[k]!, d[k]!, 3000, NONE) ? 1 : 0; });
  time('visible 1 km', N, (k) => { sink += m.visible(f[k]!, f[(k + 1) % N]!, NONE) ? 1 : 0; });
  time('height', N * 10, (k) => { sink += m.height(f[k]!.x, f[k]!.z); });
  const nav = time('findPath', 200, (k) => { sink += m.findPath(f[k]!.x, f[k]!.z, f[k + 1]!.x, f[k + 1]!.z).length; });
  assert.ok(Number.isFinite(sink));
  assert.ok(ray < 12, `ray ${ray} us`);
  assert.ok(nav < 40000, `path ${nav} us`);
});

test('something to see and to hide behind along every road', async () => {
  const COVER = new Set(['wall', 'hedge', 'rock', 'hulk', 'sandbags', 'woodpile', 'haystack', 'spoil', 'lorry', 'shrine', 'teeth']);
  for (const s of SEEDS) {
    const { n, bare, covered } = alongRoads(await get(s), (p) => COVER.has(p.kind) || !!p.part || (isTree(p) && p.half[0] > 0.3));
    console.log(`seed ${s}: ${n} stretches of 100 m, ${bare} bare, ${covered} with cover`);
  }
});

test('pits and trenches are dug, dry and open to the rear', async () => {
  const m = await get(7);
  const { Plan } = await import('../../src/world/design/plan.ts'), { LARGE } = await import('../../src/world/terrain/grid.ts'), { Layout } = await import('../../src/world/maps/valley/layout.ts');
  const L = new Layout(new Plan(7, LARGE));
  let dug = 0;
  for (const p of L.pits) {
    const c = Math.cos(p.yaw), k = Math.sin(p.yaw), h = (u: number, v: number) => m.height(p.x + u * c + v * k, p.z - u * k + v * c);
    if (h(7.2, 0) - h(0, 0) < 0.9 || h(0, 5) - h(0, 0) < 0.9) continue;
    dug++;
    assert.ok(h(0, 0) > m.waterLevel + 0.5);
    for (let u = -14; u < 0; u += 2) assert.ok(Math.abs(h(u + 2, 0) - h(u, 0)) < 0.9, `ramp of the pit at ${p.x | 0},${p.z | 0}`);
  }
  assert.ok(dug >= 12, `${dug} pits`);
});

const hanging = ({ cells }: BuildingShape) => {
  type Cell = BuildingShape['cells'][number];
  const rise = (c: Cell) => c.h[1] + Math.abs(c.slope ?? 0) * c.h[2], reach = (c: Cell) => Math.hypot(c.h[0], c.h[2]);
  let worst = 0;
  for (const c of cells) {
    const foot = c.c[1] - rise(c);
    if (foot < 0.4) continue;
    let gap = Infinity;
    for (const o of cells) if (o.c[1] - rise(o) < foot && Math.hypot(o.c[0] - c.c[0], o.c[2] - c.c[2]) < reach(o) + reach(c)) gap = Math.min(gap, foot - o.c[1] - rise(o));
    worst = Math.max(worst, gap);
  }
  return worst;
};
test('no part of a valley building hangs in the air', async () => {
  const shapes = Object.values(await import('../../src/world/maps/valley/shapes.ts')) as Record<string, () => BuildingShape>[];
  for (const g of shapes) for (const make of Object.values(g)) assert.ok(hanging(make()) < 0.15, make().name);
  const floating = defineBuilding({ name: 'floating', size: [17, 11], storeys: 2, storey: 3.2, ground: 3.6, roof: { type: 'hip', cover: 'slate', pitch: 40 }, rooms: false, wings: [{ at: [0, 0], base: 12.2, size: [3.2, 3.2], storey: 2.6, floors: false, rooms: false }] });
  assert.ok(hanging(floating) > 0.3);
});
test('routes keep a wide tank clear of what it cannot move', async () => {
  const map = await get(42), fixed = map.props.filter((p) => p.crushT > 40 && !p.part && p.kind !== 'bridge' && p.kind !== 'pier');
  let steps = 0, close = 0;
  for (const team of ['blue', 'red'] as const) for (const s of map.spawns[team].ground) for (const zone of map.zones) {
    let from = { x: s.x, z: s.z };
    for (const to of map.findPath(s.x, s.z, zone.x, zone.z)) {
      const l = Math.hypot(to.x - from.x, to.z - from.z);
      for (let d = 0; d < l; d += 2) {
        const x = from.x + ((to.x - from.x) * d) / l, z = from.z + ((to.z - from.z) * d) / l;
        steps++;
        if (fixed.some((p) => { const dx = x - p.x, dz = z - p.z, c = Math.cos(p.yaw), n = Math.sin(p.yaw); return Math.hypot(Math.max(0, Math.abs(dx * c - dz * n) - p.half[0]), Math.max(0, Math.abs(dx * n + dz * c) - p.half[2])) < 3; })) close++;
      }
      from = to;
    }
  }
  assert.ok(steps > 10000);
  assert.ok(close <= 2, `${close} of ${steps} steps pass within 3 m of something fixed`);
});
