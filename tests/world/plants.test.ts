import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Mesh, MeshStandardMaterial, Object3D } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { MapProp } from '../../src/world/types.ts';
import type { Field } from '../../src/view/env/props/field.ts';
import type { Blades } from '../../src/view/env/plants/blades.ts';
import { Grass } from '../../src/view/env/plants/grass.ts';
import type { Trample } from '../../src/view/env/plants/trample.ts';
import { TREE_KINDS, LEVELS, kindsOn, levels, shapeFor, type PlantSet, type Shape } from '../../src/view/env/plants/treeGeom.ts';
import { plantSquare, share, type Ground, type HerbKind } from '../../src/view/env/plants/undergrowth.ts';
import { QUALITY } from '../../src/view/gpu/quality.ts';
import { buildMap } from '../../src/world/make.ts';
import type { GameMap } from '../../src/world/map.ts';
import { recipe } from '../../src/world/maps/sample.ts';
import { PLANTS, isPlant, type PlantKind } from '../../src/world/props/plants.ts';

const DIR = 'public/assets/foliage';
interface Gltf { nodes: { name: string; mesh?: number; translation?: number[] }[]; meshes: { primitives: { indices: number; material: number }[] }[]; accessors: { count: number }[]; materials: { name: string }[]; }
const gltf = (kind: string) => {
  const b = readFileSync(`${DIR}/${kind}.glb`);
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as Gltf;
};
const flat = (o: Partial<Ground> = {}) => ({ crop: () => 0, rows: () => 0, grass: () => 1, forest: () => 0, shore: () => 500, height: () => 10, waterLevel: 0, surface: () => 'grass', road: () => false, ...o } as Ground);
const each = (s: Map<HerbKind, Float32Array>, f: (kind: HerbKind, x: number, z: number, rank: number) => void) => { for (const [k, d] of s) for (let o = 0; o < d.length; o += 8) f(k, d[o], d[o + 1], d[o + 2]); };

test('every plant has its model: all variants, three lighter and lighter levels, a stump below the break, and its pictures', () => {
  for (const kind of [...TREE_KINDS] as PlantKind[]) {
    const g = gltf(kind), p = PLANTS[kind], node = (name: string) => g.nodes.find((n) => n.name === name);
    const tris = (name: string) => { const n = node(name); assert.ok(n?.mesh !== undefined, `${kind}: ${name}`); return g.meshes[n.mesh].primitives.reduce((s, q) => s + g.accessors[q.indices].count / 3, 0); };
    for (let v = 0; v < p.variants; v++) {
      const name = 'abcdef'[v], t = Array.from({ length: LEVELS }, (_, l) => tris(`${name}_lod${l}`));
      assert.ok(t[0] <= 15000 && t[1] < t[0] * 0.55 && t[2] < t[1] * 0.55, `${kind} ${name}: ${t}`);
      if (p.shape !== 'tree') continue;
      assert.ok(tris(`${name}_stump`) > 20);
      const cut = node(`${name}_stump`)!.translation?.[1] ?? 0;
      assert.ok(cut > 0.2 && cut < p.height * 0.3, `${kind} ${name} breaks at ${cut} m`);
    }
    for (const m of g.materials) for (const e of ['', '_n']) assert.ok(existsSync(`${DIR}/${m.name}${e}.webp`), `${kind}: ${m.name}${e}`);
  }
});

test('near and far a plant is made of the same leaf cards: every step holds the first cards of the one before', async () => {
  const whole = new Set(['palm', 'agave', 'deadtree']), loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  for (const kind of ([...TREE_KINDS] as PlantKind[]).filter((k) => !whole.has(k))) {
    const b = readFileSync(`${DIR}/${kind}.glb`), { scene } = await loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, ''), meshes = (o: Object3D | undefined) => o ? [o, ...o.children].filter((c): c is Mesh => 'isMesh' in c) : [];
    const lods = Array.from({ length: LEVELS }, (_, l) => meshes(scene.getObjectByName(`a_lod${l}`)).map((m) => ({ geometry: m.geometry, material: m.material as MeshStandardMaterial })));
    const steps = levels(lods, new Map(lods[0].map((s, i) => [s.material.name, i]))), leaves = steps.map((g) => { const c = g.getAttribute('aCard'), i = [...g.index!.array], end = i.findIndex((v) => c.getW(v) < -0.95); return end < 0 ? i : i.slice(0, end); });
    assert.ok(leaves[0].length > 16 * 6 && leaves.at(-1)!.length < leaves[0].length * 0.25, `${kind}: ${leaves.map((l) => l.length)}`);
    for (let l = 1; l < leaves.length; l++) assert.deepEqual(leaves[l], leaves[0].slice(0, leaves[l].length), kind);
  }
});

test('a map loads only the plants it has, near and far', () => {
  const props = [{ kind: 'oak' }, { kind: 'oak' }, { kind: 'crate' }, { kind: 'vine' }] as MapProp[];
  assert.deepEqual(kindsOn({ props, sceneryKinds: ['pine', 'oak'] }), ['oak', 'pine', 'vine']);
  assert.equal(isPlant('crate'), false);
});

test('trees keep their shape and hedges fill the box they are given', () => {
  const set = { shapes: new Map((['oak', 'hedge'] as const).map((k) => [k, ['a', 'b'].map((v) => ({ key: k + v }) as Shape)])) } as unknown as PlantSet;
  const oak = shapeFor(set, 'oak', 3, [0.17, 3.125, 0.17]), hedge = shapeFor(set, 'hedge', -2, [4.5, 1.05, 0.45]);
  assert.equal(oak.shape.key, 'oakb');
  assert.deepEqual(oak.scale, [0.5, 0.5, 0.5]);
  assert.equal(hedge.shape.key, 'hedgea');
  assert.deepEqual(hedge.scale, [2, 1, 0.5]);
});

test('far grass is the first part of near grass, so no blade changes its place when the distance step changes', () => {
  const field = { reach: 130, uniforms: {}, changed: [], cell: 1, stands: (_x: number, _z: number, seed: number) => seed < 0.8 } as unknown as Field;
  const drawn = (d: number) => {
    const grass = new Grass({} as GameMap, QUALITY.high, field, { uniforms: {} } as unknown as Trample), { blades } = grass as unknown as { blades: Blades };
    blades.begin();
    blades.put(4, 16, -24, 12345, d, d);
    assert.equal(blades.end(), 1);
    const { counts } = blades as unknown as { counts: Int32Array }, [at] = blades.sheet.image.data as unknown as Uint32Array, n = counts[0] / 3;
    grass.dispose();
    return Array.from((blades.sheet.image.data as unknown as Uint32Array).subarray(at * 2, (at + n) * 2));
  };
  const all = [18, 30, 50, 85, 115].map(drawn);
  assert.ok(all.at(-1)!.length > 0 && all.at(-1)!.length < all[0].length * 0.2);
  for (const far of all) assert.deepEqual(far, all[0].slice(0, far.length));
});

test('a square grows the same plants every time, all inside it, evenly thinned', () => {
  const a = plantSquare(flat(), 'meadow', true, 1, 3, -7), b = plantSquare(flat(), 'meadow', true, 1, 3, -7);
  assert.deepEqual(a, b);
  let n = 0;
  for (let i = 0; i < 12; i++) each(plantSquare(flat(), 'meadow', true, 1, i, 4), (_, x, z, rank) => { n++; assert.ok(x >= i * 16 && x <= i * 16 + 16 && z >= 64 && z <= 80 && rank > 0 && rank < 1); });
  assert.ok(n > 200, `${n} plants on 12 squares of meadow`);
  for (let d = 1; d < 80; d++) assert.ok(share(d + 1, 80) <= share(d, 80) && share(d, 80) <= 1);
});

test('crops stand in straight rows that go on across the squares, and nothing grows between them', () => {
  const yaw = 0.4, field = flat({ crop: () => 4, rows: () => yaw, forest: () => 1 }), seen = new Set<number>();
  for (const [i, j] of [[0, 0], [1, 0], [0, 1], [-1, -1]] as const) each(plantSquare(field, 'meadow', true, 1, i, j), (kind, x, z) => {
    assert.equal(kind, 'maize');
    const v = (z * Math.cos(yaw) - x * Math.sin(yaw)) / 0.75;
    assert.ok(Math.abs(v - Math.round(v)) < 0.07, `${v}`);
    seen.add(Math.round(v));
  });
  const rows = [...seen].sort((p, q) => p - q);
  assert.equal(rows.at(-1)! - rows[0] + 1, rows.length);
});

test('nothing grows in water, on paving or in rock; reeds line fresh water only', () => {
  const none = (o: Partial<Ground>, reeds = false) => assert.equal([...plantSquare(flat(o), 'meadow', reeds, 1, 2, 2).values()].reduce((s, d) => s + d.length, 0), 0);
  none({ height: () => -1 });
  none({ grass: () => 0, forest: () => 0, surface: () => 'road' });
  const bank: Partial<Ground> = { shore: () => 0, height: () => 0.05, grass: () => 0 };
  none(bank);
  let reeds = 0;
  for (let i = 0; i < 20; i++) each(plantSquare(flat(bank), 'meadow', true, 1, i, 0), (kind) => { assert.equal(kind, 'reed'); reeds++; });
  assert.ok(reeds > 500, `${reeds}`);
});

test('undergrowth of a real map keeps off its runways and roads and is quick to plant', async () => {
  const m = await buildMap('coast', recipe), h = Math.floor(recipe.size.ground / 16);
  let n = 0, onRoad = 0, squares = 0, t = 0;
  for (let j = -h; j < h; j += 5) for (let i = -h; i < h; i += 5) {
    const t0 = performance.now(), s = plantSquare(m, 'meadow', false, 1, i, j);
    t += performance.now() - t0;
    squares++;
    each(s, (_, x, z) => { n++; if (m.surface(x, z) === 'road') onRoad++; });
  }
  console.log(`${n} plants on ${squares} squares, ${(t / squares).toFixed(2)} ms a square, ${onRoad} on roads`);
  assert.ok(n > 0);
  assert.equal(onRoad, 0);
  assert.ok(t / squares < 6);
});
