import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { Rng } from '../../src/core/math.ts';
import type { MapProp } from '../../src/world/types.ts';
import { ARID } from '../../src/world/props/arid.ts';
import { LARGE } from '../../src/world/terrain/grid.ts';
import { createMap } from '../../src/world/map.ts';
import { createMap as stored } from '../helpers/maps.ts';
import { bareGround, exactRays, fairWays, goodStarts, hiddenStarts, long, mapsOf, repeats, roadAt } from '../helpers/survey.ts';
import { Layout } from '../../src/world/maps/desert/layout.ts';
import { Plan, roadKind } from '../../src/world/design/plan.ts';

const SEEDS = [7, 42, 1234], get = mapsOf('desert');
const gap = (p: MapProp, x: number, z: number) => { const dx = x - p.x, dz = z - p.z, k = Math.cos(p.yaw), q = Math.sin(p.yaw); return Math.hypot(Math.max(0, Math.abs(dx * k - dz * q) - p.half[0]), Math.max(0, Math.abs(dx * q + dz * k) - p.half[2])); };

test('same seed gives the same desert, another seed does not', async () => {
  repeats(...await Promise.all([get(7), createMap('desert', 7), get(42)]));
});

test('it is built in time', { skip: !!process.env.CI }, async () => {
  let best = Infinity;
  for (let k = 0; k < 3 && best > 5000; k++) { const t = performance.now(); await createMap('desert', 99 + k); best = Math.min(best, performance.now() - t); }
  console.log(`createMap ${best.toFixed(0)} ms`);
  assert.ok(best < 6000, `${best} ms`);
});

test('sites run west to east, with everything the desert promises', async () => {
  for (const s of SEEDS) {
    const m = await get(s), [a, b, d] = m.zones;
    assert.equal(m.id, 'desert');
    assert.equal(m.climate, 'arid');
    assert.deepEqual([a.id, b.id, d.id], ['A', 'B', 'D']);
    assert.ok(a.x < b.x - 400 && b.x < d.x - 400);
    const cells = m.props.filter((p) => p.part).length;
    assert.ok(cells <= 15000, `building cells ${cells}`);
    assert.ok(m.props.length < 26000, `props ${m.props.length}`);
    const names = new Set(m.buildings!.map((q) => q.shape.name));
    for (const k of ['mosque', 'minaret', 'tomb', 'citadel', 'wall', 'gate_tower', 'range', 'tank', 'tank_burnt', 'shed', 'control', 'hangar', 'watch', 'post', 'bunker']) assert.ok(names.has(`q_${k}`), `${s}: no ${k}`);
    for (const k of [...Object.keys(ARID), 'awning', 'sabat', 'gatearch', 'piperack', 'palm', 'acacia', 'scrub', 'rock', 'hulk', 'lorry', 'well', 'grave', 'tent', 'pole', 'pylon']) assert.ok(m.props.some((p) => p.kind === k), `${s}: no ${k}`);
    assert.ok(m.props.filter((p) => p.kind === 'palm').length > 700);
    assert.ok(m.props.filter((p) => p.kind === 'flare').length >= 3);
    m.props.forEach((p, i) => assert.equal(p.id, i));
  }
});

test('starting areas are flat, dry and clear', async () => {
  for (const s of SEEDS) goodStarts(await get(s), `seed ${s}`);
});

test('nobody is shot at the start', async () => {
  for (const s of SEEDS) hiddenStarts(await get(s), `seed ${s}`);
});

test('every start reaches every site, and both teams take equally long', async () => {
  for (const s of SEEDS) fairWays(await get(s), `seed ${s}`, [0.92, 1.08], { pace: (r) => (!r.kind || r.edge >= 80 ? 7 : roadKind(r.kind) === 'sand' ? 8.4 : 11) });
});

test('the town can be entered by all four gates and four breaches, and its alleys let a tank through', async () => {
  for (const s of SEEDS) {
    const m = await get(s), L = new Layout(new Plan(s, LARGE)), b = m.zones[1], out: MapProp[] = [];
    for (const [name, u, v, most] of [['south', 8, 135, 160], ['north', -8, -135, 170], ['west', -175, 2, 210], ['east', 175, 0, 200], ['south-west', -97, 130, 330], ['north-east', 100, -125, 330], ['east breach', 172, -70, 330], ['west breach', -172, 73, 330]] as const) {
      const p = L.townPt(u, v), path = m.findPath(p.x, p.z, b.x, b.z);
      const l = long([p, ...path]);
      assert.ok(l < most, `seed ${s} ${name}: ${l.toFixed(0)} m`);
    }
    for (const v of [-54.5, 58.5]) {
      let run = 0, longest = 0;
      for (let u = -124; u <= 124; u += 1) {
        const p = L.townPt(u, v), wide = m.queryProps(p.x, p.z, 1.9, out).every((q) => q.deck || q.crushT <= 30 || q.y > m.height(p.x, p.z) + 3.8 || gap(q, p.x, p.z) > 1.85);
        run = wide ? run + 1 : 0;
        longest = Math.max(longest, run);
      }
      assert.ok(longest > 90, `seed ${s}: alley at ${v} is open for ${longest} m only`);
    }
  }
});

test('whatever hangs over a street leaves room for a tank below', async () => {
  for (const s of SEEDS) {
    const m = await get(s);
    for (const d of m.props) if (d.deck) for (const f of [-0.35, 0, 0.35]) { const x = d.x + Math.cos(d.yaw) * d.half[0] * f * 2, z = d.z - Math.sin(d.yaw) * d.half[0] * f * 2; assert.ok(d.y - bareGround(m, x, z) > 3.9, `${d.kind} at ${d.x | 0},${d.z | 0}: ${(d.y - bareGround(m, x, z)).toFixed(2)} m`); }
  }
});

test('nothing stands in water or on a road', async () => {
  for (const s of SEEDS) {
    const m = await get(s);
    for (const p of m.props) {
      if (p.deck || p.kind === 'barricade' || p.kind === 'car' || Math.abs(p.x) > 2174 || Math.abs(p.z) > 2174) continue;
      const { kind, edge } = roadAt(m, p.x, p.z);
      assert.ok(m.height(p.x, p.z) > m.waterLevel, `${p.kind} in water at ${p.x},${p.z}`);
      assert.ok(kind === 0 || edge / 16 - 4 > 0.3, `seed ${s}: ${p.kind} on road at ${p.x.toFixed(0)},${p.z.toFixed(0)}`);
    }
  }
});

test('rays over the dunes are exact', async () => {
  exactRays(await get(7), 2500, 600);
});

test('dunes hide and reveal: crests to stand behind between the sites', async () => {
  for (const s of SEEDS) {
    const m = await get(s), rng = new Rng(8), up = (x: number, z: number) => new Vector3(x, m.height(x, z) + 2.3, z);
    let seen = 0, n = 0, most = 0, least = 1;
    for (let k = 0; k < 24; k++) {
      const x = rng.range(150, 640), z = rng.range(-620, 700);
      let here = 0;
      for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283, r = 250 + 40 * (i % 7); if (m.raycastTerrain(up(x, z), up(x + Math.cos(a) * r, z + Math.sin(a) * r).sub(up(x, z)).normalize(), r - 3) < 0) here++; }
      seen += here; n += 24; most = Math.max(most, here / 24); least = Math.min(least, here / 24);
    }
    console.log(`seed ${s}: ${((100 * seen) / n).toFixed(0)} % of vehicles 250 to 490 m away in view, best place ${(most * 100).toFixed(0)} %, worst ${(least * 100).toFixed(0)} %`);
    assert.ok(seen / n > 0.12 && seen / n < 0.75 && most > 0.4 && least < 0.2);
  }
});

test('something to see and to hide behind along every road', async () => {
  for (const s of SEEDS) {
    const m = await get(s), out: MapProp[] = [];
    let bare = 0, n = 0;
    const where: string[] = [];
    for (const r of m.roads) {
      let run = 150;
      for (let i = 1; i < r.pts.length; i++) {
        const a = r.pts[i - 1], b = r.pts[i];
        if (Math.max(Math.abs(b.x), Math.abs(b.z)) > 1450) continue;
        run += Math.hypot(b.x - a.x, b.z - a.z);
        if (run < 150) continue;
        run = 0;
        n++;
        const near = m.queryProps(b.x, b.z, 75, out), h = m.height(b.x, b.z);
        let crest = 0;
        for (let q = 0; q < 24; q++) crest = Math.max(crest, Math.abs(m.height(b.x + Math.cos(q * 0.785) * (20 + 18 * (q >> 3)), b.z + Math.sin(q * 0.785) * (20 + 18 * (q >> 3))) - h));
        if (new Set(near.map((p) => p.kind)).size < 2 || (crest < 2.2 && !near.some((p) => p.half[1] > 0.9 && p.solid))) { bare++; where.push(`${b.x | 0},${b.z | 0}`); }
      }
    }
    console.log(`seed ${s}: ${n} stretches of 150 m, ${bare} bare ${where.join(' ')}`);
    assert.ok(bare / n < 0.05, `${bare} of ${n} bare`);
  }
});

test('craters lower the ground and routes are found quickly', async () => {
  const m = await stored('desert', 11), x = -300, z = 330, before = m.height(x, z);
  m.applyCrater({ x, z, radius: 6, depth: 2 });
  assert.ok(m.height(x, z) < before - 1.2);
  const t = m.raycastTerrain(new Vector3(x, before + 50, z), new Vector3(0, -1, 0), 200);
  assert.ok(Math.abs(before + 50 - t - m.height(x, z)) < 0.01);
  const rng = new Rng(9), p = Array.from({ length: 80 }, () => [rng.range(-1500, 1500), rng.range(-1500, 1500)] as const), t0 = performance.now();
  for (let k = 1; k < p.length; k++) m.findPath(p[k - 1][0], p[k - 1][1], p[k][0], p[k][1]);
  const us = ((performance.now() - t0) * 1000) / 79;
  console.log(`findPath: ${us.toFixed(0)} us`);
  assert.ok(us < 40000);
});
