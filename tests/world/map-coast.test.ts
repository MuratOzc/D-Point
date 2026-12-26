import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MapProp } from '../../src/world/types.ts';
import { createMap } from '../../src/world/map.ts';
import { fairWays, goodStarts, hiddenStarts, mapsOf, repeats, roadAt, type Pt } from '../helpers/survey.ts';
import { TUNNEL, VIADUCT } from '../../src/world/maps/coast/layout.ts';
import { isPlant } from '../../src/world/props/plants.ts';

const SEEDS = [7, 42], get = mapsOf('coast');
const onRoad = (r: { kind: number; edge: number }) => r.kind > 0 && r.edge < 64;

test('coast: the same seed gives the same map within the time allowed', async () => {
  const a = await get(7), t = performance.now(), b = await createMap('coast', 7), ms = performance.now() - t;
  repeats(a, b);
  console.log(`createMap ${ms.toFixed(0)} ms, ${a.props.filter((p) => !p.part).length} props, ${a.props.filter((p) => p.part).length} cells`);
  assert.ok(process.env.CI || ms < 6000, `${ms} ms`);
});

test('coast: harbour, town and monastery hold what they are named for', async () => {
  for (const s of SEEDS) {
    const m = await get(s), [a, b, d] = m.zones, near = (z: Pt, r: number, f: (p: MapProp) => boolean) => m.props.filter((p) => f(p) && Math.hypot(p.x - z.x, p.z - z.z) < r).length;
    assert.ok(a.x < b.x - 400 && b.x < d.x - 400);
    assert.ok(m.height(a.x, a.z) < 4 && m.height(b.x, b.z) > 35 && m.height(d.x, d.z) > 100, 'the bay rises from the harbour to the monastery');
    assert.ok(near(a, 220, (p) => p.kind === 'container') > 60 && m.props.filter((p) => p.kind === 'ship').length === 6);
    assert.ok(m.props.filter((p) => p.kind === 'terrace').length > 1500 && m.props.filter((p) => p.kind === 'olive').length > 1500);
    assert.ok(m.props.filter((p) => p.kind === 'lander').length >= 7);
    for (const n of ['duomo', 'abbey', 'faro', 'torrione', 'gru', 'capitaneria']) assert.ok(m.buildings!.some((q) => q.shape.name === n), `${s}: no ${n}`);
    assert.ok(m.props.filter((p) => !p.part).length < 20000 && m.props.filter((p) => p.part).length < 31000);
    m.props.forEach((p, i) => assert.equal(p.id, i));
  }
});

test('coast: spawns are flat, dry, clear and out of sight', async () => {
  for (const s of SEEDS) {
    const m = await get(s);
    goodStarts(m, `seed ${s}`, 2);
    hiddenStarts(m, `seed ${s}`);
  }
});

test('coast: every spawn reaches every site, and both teams take equally long', async () => {
  for (const s of SEEDS) fairWays(await get(s), `seed ${s}`, [0.92, 1.08], { pace: (r) => (onRoad(r) ? 11 : 7) });
});

test('coast: tunnel and viaduct carry the coast road', async () => {
  for (const s of SEEDS) {
    const m = await get(s), T = TUNNEL, V = VIADUCT;
    let y = m.height(T.x, T.z + 90, 40);
    for (let z = T.z + 90; z > T.z - 90; z -= 2) {
      const h = m.height(T.x, z, y + 1);
      assert.ok(Math.abs(h - y) < 0.5, `seed ${s}: step of ${(h - y).toFixed(2)} m in the tunnel at z ${z}`);
      y = h;
    }
    assert.ok(m.height(T.x, T.z) > T.y + 10, 'the hill goes on above the tunnel');
    for (let d = -V.length / 2 - 12; d <= V.length / 2 + 12; d += 2) assert.ok(Math.abs(m.height(V.x, V.z + d) - V.y) < 1.4, `seed ${s}: viaduct at ${d}: ${m.height(V.x, V.z + d).toFixed(1)}`);
    const p = m.findPath(T.x, T.z + 80, T.x, T.z - 80);
    assert.ok(p.length > 0 && p.every((q) => Math.abs(q.x - T.x) < 12), `seed ${s}: bots do not use the tunnel`);
  }
});

test('coast: nothing grows on roads or in the sea, and the sea is deep enough to float the ships', async () => {
  for (const s of SEEDS) {
    const m = await get(s);
    for (const p of m.props) {
      if (isPlant(p.kind)) assert.ok(!onRoad(roadAt(m, p.x, p.z)) && m.height(p.x, p.z) > 0.5, `seed ${s}: ${p.kind} at ${p.x.toFixed(0)},${p.z.toFixed(0)}`);
      if (p.kind === 'ship' && p.variant < 2) for (const u of [-1, 0, 1]) assert.ok(m.height(p.x + Math.cos(p.yaw) * u * p.half[0] * 0.9, p.z - Math.sin(p.yaw) * u * p.half[0] * 0.9) < -4.5);
    }
  }
});

test('who stands on a cliff top or in the ravine under the viaduct gets a route out', async () => {
  const m = await get(7);
  for (const [x, z] of [[-866, 577], [-902, 667], [-866, -577], [-836, -569]]) {
    const s = m.zones[0], end = m.findPath(x, z, s.x, s.z, m.height(x, z)).at(-1)!;
    assert.ok(Math.hypot(end.x - s.x, end.z - s.z) < 30, `no way out from ${x},${z}`);
  }
});
