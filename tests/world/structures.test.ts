import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Rng } from '../../src/core/math.ts';
import type { MapProp } from '../../src/world/types.ts';
import { PropGrid } from '../../src/world/props/proptree.ts';
import { classic, defineBuilding, loosened, raiseBuildings, toLocal, toWorld, type BuildingShape, type BuildingSpec, type Loose, type RoofId } from '../../src/world/structures/index.ts';

const ROOFS: RoofId[] = ['gable', 'hip', 'halfhip', 'flat', 'shed', 'mansard', 'sawtooth', 'barrel', 'dome', 'pyramid', 'spire', 'none'];
const zoo = (): BuildingShape[] => [
  ...ROOFS.map((roof) => defineBuilding({ name: `roof_${roof}`, size: [14, 10], storeys: 2, wall: 'brick', roof, front: { doors: ['door'], balcony: 0.5 } })),
  ...ROOFS.filter((r) => !['sawtooth', 'gable', 'hip', 'halfhip', 'shed', 'mansard', 'barrel'].includes(r)).map((roof) => defineBuilding({ name: `round_${roof}`, size: [8, 8], round: 10, storeys: 3, wall: 'stone', roof, front: { doors: ['door'] } })),
  defineBuilding({ name: 'block', size: [40, 14], storeys: 5, wall: 'stucco', roof: 'mansard', grain: 'coarse', front: { doors: ['passage'], balcony: 0.3, ground: { window: 'shop', bay: 3.4 } } }),
  defineBuilding({ name: 'corner', size: [18, 9], storeys: 3, wall: 'plaster', roof: 'hip', wings: [{ at: [-4.5, 10], size: [9, 11], storeys: 2, back: false }], front: { doors: ['door'] } }),
  ...([['house', [6, 4.6, 5]], ['house', [6.5, 5.2, 5.2]], ['barn', [9, 4.4, 6.2]], ['church', [6.8, 8.5, 14.5]], ['ruin', [6, 3, 5]], ['hangar', [17, 6.5, 14]], ['tower', [4, 9, 4]], ['silo', [3, 6, 3]], ['bunker', [4.6, 1.4, 3.6]]] as const)
    .flatMap(([k, half]) => [0, 1, 2, 3].map((v) => classic(k, k === 'tower' || k === 'silo' ? v % 3 : v, [...half]))),
];
const fall = (s: BuildingShape, alive: Uint8Array): number => {
  const out: Loose[] = [];
  let n = 0;
  while (loosened(s, alive, [0, 1], out).length) for (const q of out) { alive[q.cell] = 0; n++; }
  return n;
};
const whole = (s: BuildingShape): Uint8Array => new Uint8Array(s.cells.length).fill(1);

test('every building type stands by itself, and nothing hangs in the air', () => {
  for (const s of zoo()) {
    assert.ok(s.cells.length > 8, `${s.name}: ${s.cells.length} cells`);
    assert.equal(fall(s, whole(s)), 0, `${s.name} falls by itself`);
    for (const c of s.cells) {
      assert.ok([...c.c, ...c.h, c.hp, c.massT, c.yaw, c.slope].every(Number.isFinite) && c.h.every((v) => v > 0), `${s.name}.${c.name}`);
      if (c.sup.length) assert.ok(Math.abs(c.sup.reduce((a, [, w]) => a + w, 0) - 1) < 0.02, `${s.name}.${c.name}: support weights`);
      else assert.ok(c.c[1] - c.h[1] < 0.35, `${s.name}.${c.name} floats at ${(c.c[1] - c.h[1]).toFixed(2)} m`);
      for (const [i] of c.sup) assert.ok(i >= 0 && i < s.cells.length && s.cells[i] !== c, `${s.name}.${c.name}: support ${i}`);
    }
    assert.equal(new Set(s.cells.map((c) => c.name)).size, s.cells.length, `${s.name}: cell names repeat`);
  }
});

test('the same description gives the same building', () => {
  const spec: BuildingSpec = { name: 'twin', size: [11, 9], storeys: 2, ruin: 0.4, wall: 'fieldstone' };
  assert.deepEqual(defineBuilding(spec), defineBuilding(spec));
});

test('without its ground storey a house comes down, without one pier it stands', () => {
  for (const s of [classic('house', 0, [6, 4.9, 5]), classic('house', 3, [6, 4.9, 5]), defineBuilding({ name: 'tall', size: [16, 12], storeys: 4, wall: 'brick', roof: 'flat' })]) {
    const low = s.cells.flatMap((c, i) => (c.part === 'wall' && !c.sup.length ? [i] : [])), one = whole(s);
    one[low[0]] = 0;
    assert.ok(fall(s, one) < s.cells.length * 0.1, `${s.name}: one pier brings down too much`);
    const half = whole(s);
    for (const i of low.slice(0, Math.ceil(low.length * 0.7))) half[i] = 0;
    const down = fall(s, half);
    assert.ok(down > s.cells.length * 0.45, `${s.name}: only ${down} of ${s.cells.length} fall`);
  }
});

test('a corner can be shot off while the rest stays', () => {
  const s = classic('house', 0, [6, 4.9, 5]), alive = whole(s);
  s.cells.forEach((c, i) => { if (Math.hypot(c.c[0] - s.half[0], c.c[1] - 1.6, c.c[2] - s.half[2]) < 2.6) alive[i] = 0; });
  const gone = alive.reduce((a, v) => a + 1 - v, 0), down = fall(s, alive);
  assert.ok(gone >= 4 && down >= 2, `${gone} shot, ${down} fell`);
  assert.ok(alive.reduce((a, v) => a + v, 0) > s.cells.length * 0.6, 'most of the house is left');
});

test('ruins have lost about what was asked for, and stand', () => {
  for (const ruin of [0.2, 0.5, 0.8]) {
    const s = defineBuilding({ name: `ruin${ruin}`, size: [12, 10], storeys: 2, wall: 'brick', ruin }), share = s.lost.length / (s.lost.length + s.cells.length);
    assert.ok(share > ruin * 0.6 && share < Math.min(0.97, ruin + 0.25), `${ruin}: ${share.toFixed(2)} lost`);
    assert.equal(fall(s, whole(s)), 0);
  }
});

test('cells become ordinary props at the right place', () => {
  const props: MapProp[] = [{ id: 0, kind: 'rock', x: 0, y: 0, z: 0, yaw: 0, scale: 1, half: [1, 1, 1], crushT: 9, hp: 9, solid: true, variant: 0 }], a = classic('house', 0, [6, 4.9, 5]), b = classic('barn', 0, [9, 4.4, 6.2]);
  const made = raiseBuildings(props, [{ shape: a, x: 40, y: 3, z: -20, yaw: 0.7 }, { shape: b, x: -60, y: 1, z: 10, yaw: -2 }]);
  props.forEach((p, i) => assert.equal(p.id, i));
  assert.deepEqual(made.map((m) => [m.first, m.count]), [[1, a.cells.length], [1 + a.cells.length, b.cells.length]]);
  for (const m of made) m.shape.cells.forEach((c, k) => {
    const p = props[m.first + k]!, [x, z] = toLocal(m, p.x, p.z), [wx, wz] = toWorld(m, c.c[0], c.c[2]);
    assert.deepEqual(p.part, { of: m.index, cell: k });
    assert.ok(Math.hypot(x - c.c[0], z - c.c[2], wx - p.x, wz - p.z) < 1e-9 && Math.abs(p.y + p.half[1] - m.y - c.c[1]) < 1e-9);
  });
});

test('a shot at the roof meets the slope, not a box around it', () => {
  const props: MapProp[] = [], s = classic('house', 0, [6, 4.9, 5]), [h] = raiseBuildings(props, [{ shape: s, x: 100, y: 5, z: 50, yaw: 0.6 }]), grid = new PropGrid(props), none = new Set<number>(), rng = new Rng(4);
  const p = s.planes[0]!;
  for (let i = 0; i < 200; i++) {
    const t = rng.range(0.08, 0.92), q = rng.range(0.08, 0.92), lx = p.o[0] + p.u[0] * p.length * t - p.n[0] * p.run * q, lz = p.o[2] + p.u[1] * p.length * t - p.n[1] * p.run * q, [x, z] = toWorld(h!, lx, lz);
    const d = grid.cast(x, 60, z, 0, -1, 0, 100, none, 0), hit = props[grid.hit]!;
    if (s.cells[hit.part!.cell]!.part !== 'roof') continue;
    const y = 5 + p.o[1] + p.rise * q;
    assert.ok(Math.abs(60 - d - y) < 0.3, `roof met at ${(60 - d).toFixed(2)} instead of ${y.toFixed(2)}`);
    const n = grid.normal();
    assert.ok(Math.abs(Math.hypot(...n) - 1) < 1e-9 && n[1] > 0.5 && Math.abs(n[1] - Math.cos(Math.atan2(p.rise, p.run))) < 0.02, `normal ${n}`);
  }
});

test('a mansard roof has a top, however coarse its pieces are', () => {
  for (const grain of ['fine', 'coarse', 'bulk'] as const) for (const size of [[15, 10.4], [17, 10.4], [24, 13]] as const) {
    const s = defineBuilding({ name: 'mansard', size, storeys: 2, grain, roof: { type: 'mansard', rise: 3 } }), top = s.cells.reduce((a, { form: f }) => (f.t === 'floor' && f.deck ? a + (f.x1 - f.x0) * (f.z1 - f.z0) : a), 0);
    assert.ok(top > 0.98 * (size[0] - 2.14) * (size[1] - 2.14), `${grain} ${size}: ${top.toFixed(1)} m2 of top`);
    assert.equal(fall(s, whole(s)), 0, `${grain} ${size} falls by itself`);
  }
});
