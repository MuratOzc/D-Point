import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Climate, V3 } from '../../src/core/types/ids.ts';
import type { MapProp, PropKind } from '../../src/world/types.ts';

import type { GameMap } from '../../src/world/map.ts';
import { MODELS, aboutFace, choose, fitRows, standMatrix } from '../../src/world/props/models.ts';
import { roadKind } from '../../src/world/design/plan.ts';
import { PLANTS, isPlant } from '../../src/world/props/plants.ts';

Object.assign(globalThis, { self: globalThis });
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), CELLS = 20, TOUCH = 0.1;

interface Print { x: Float32Array; z: Float32Array; low: Float32Array; top: Float32Array; touch: Uint8Array; high: number; }
function print(node: THREE.Object3D, only: (m: string) => boolean): Print {
  const box = new THREE.Box3().setFromObject(node), size = box.getSize(new THREE.Vector3()), step = Math.max(size.x, size.z) / CELLS, nx = Math.max(1, Math.ceil(size.x / step)), nz = Math.max(1, Math.ceil(size.z / step));
  const low = new Float32Array(nx * nz).fill(Infinity), top = new Float32Array(nx * nz).fill(-Infinity), t = [0, 1, 2].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
  node.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !only((o.material as THREE.Material).name)) return;
    const p = o.geometry.getAttribute('position'), ix = o.geometry.index!;
    for (let i = 0; i < ix.count; i += 3) {
      t.forEach((q, k) => q.fromBufferAttribute(p, ix.getX(i + k)).applyMatrix4(o.matrixWorld));
      const [a, b, c] = t, n = Math.max(1, Math.ceil((Math.max(Math.hypot(a.x - b.x, a.z - b.z), Math.hypot(b.x - c.x, b.z - c.z), Math.hypot(c.x - a.x, c.z - a.z)) / step) * 1.5));
      for (let j = 0; j <= n; j++) for (let k = 0; k <= n - j; k++) {
        const u = j / n, v = k / n, w = 1 - u - v, y = a.y * u + b.y * v + c.y * w;
        const q = Math.min(nz - 1, Math.floor((a.z * u + b.z * v + c.z * w - box.min.z) / step)) * nx + Math.min(nx - 1, Math.floor((a.x * u + b.x * v + c.x * w - box.min.x) / step));
        if (y < low[q]) low[q] = y;
        if (y > top[q]) top[q] = y;
      }
    }
  });
  const on = [...low.keys()].filter((q) => low[q] < Infinity), least = Math.max(0, Math.min(...on.map((q) => low[q])));
  const pick = (f: (q: number) => number): Float32Array => Float32Array.from(on, f);
  return { x: pick((q) => box.min.x + ((q % nx) + 0.5) * step), z: pick((q) => box.min.z + (Math.floor(q / nx) + 0.5) * step), low: pick((q) => low[q]), top: pick((q) => top[q]), touch: Uint8Array.from(on, (q) => (low[q] <= least + TOUCH ? 1 : 0)), high: box.max.y };
}
const known = new Map<PropKind, Promise<Print[]>>();
export function prints(kind: PropKind): Promise<Print[]> {
  let made = known.get(kind);
  if (!made) known.set(kind, (made = (async () => {
    const tree = isPlant(kind) && !MODELS[kind], b = readFileSync(new URL(`../../public/assets/${tree ? 'foliage' : 'props'}/${kind}.glb`, import.meta.url)), { scene } = await loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer, '');
    scene.updateMatrixWorld(true);
    return Array.from({ length: tree ? PLANTS[kind].variants : MODELS[kind]!.variants }, (_, v) => print(scene.getObjectByName(tree ? `${'abcdef'[v]}_lod0` : `v${v}_lod0`)!, (m) => !tree || PLANTS[kind].shape === 'mass' || m.startsWith('bark') || m === 'wood'));
  })()));
  return made;
}

export interface Drawn {
  p: MapProp;
  x: Float32Array; z: Float32Array; low: Float32Array; top: Float32Array; touch: Uint8Array;
  ground: Float32Array;
  rest: Float32Array;
  slope: number;
}
const _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), BURY = 0.06;
export async function drawn(m: GameMap): Promise<Drawn[]> {
  const fits = fitRows(m.props), out: Drawn[] = [];
  for (const p of m.props) {
    if (p.part || p.deck || Math.max(Math.abs(p.x), Math.abs(p.z)) > m.groundHalf || (!MODELS[p.kind] && !isPlant(p.kind))) continue;
    const row = MODELS[p.kind];
    let q: Print;
    if (row) {
      const { v, half, about } = choose(p), size: V3 = [p.half[0] / half[0], p.half[1] / half[1], p.half[2] / half[2]], fit = fits.get(p.id);
      q = (await prints(p.kind))[v]!;
      if (fit) _m.copy(fit).scale(_s.set(...size)); else standMatrix(about ? aboutFace(p) : p, size, 0, null, _m);
    } else {
      const info = PLANTS[p.kind as keyof typeof PLANTS], all = await prints(p.kind), k = p.half[1] / info.half[1], size: V3 = info.shape === 'tree' ? [k, k, k] : [p.half[0] / info.half[0], k, p.half[2] / info.half[2]];
      q = all[((p.variant % all.length) + all.length) % all.length]!;
      standMatrix(p, size, -BURY, null, _m);
    }
    const n = q.x.length, d: Drawn = { p, x: new Float32Array(n), z: new Float32Array(n), low: new Float32Array(n), top: new Float32Array(n), touch: q.touch, ground: new Float32Array(n), rest: new Float32Array(n), slope: 0 };
    for (let i = 0; i < n; i++) {
      _v.set(q.x[i], q.top[i], q.z[i]).applyMatrix4(_m);
      d.top[i] = _v.y;
      _v.set(q.x[i], q.low[i], q.z[i]).applyMatrix4(_m);
      d.x[i] = _v.x; d.z[i] = _v.z; d.low[i] = _v.y; d.rest[i] = Math.max(0, q.low[i]);
      d.ground[i] = m.height(_v.x, _v.z, Math.max(_v.y, p.y) + 1);
    }
    const e = Math.max(1, Math.min(4, Math.hypot(p.half[0], p.half[2]))), h = (a: number, b: number) => m.height(p.x + a, p.z + b, p.y + 1);
    d.slope = Math.hypot(h(e, 0) - h(-e, 0), h(0, e) - h(0, -e)) / (2 * e);
    out.push(d);
  }
  return out;
}

export type Fault = 'air' | 'edge' | 'sunk' | 'steep' | 'road' | 'rail' | 'deck' | 'water' | 'runway' | 'spawn' | 'inside' | 'wall' | 'climate' | 'grid';
export interface Finding { fault: Fault; p: MapProp; much: number; with?: MapProp; }

const at = (list: string): ReadonlySet<string> => new Set(list.split(' '));
const BLOCKS = at('barricade hedgehog teeth gate car lorry cart tram hulk sandbags barrel wagon'), ROLLING = at('wagon tram loco steamer bufferstop signal orecart railtunnel'), AFLOAT = at('buoy barge trawler lander tetrapod boat quayside pillar stonepier pier ship');
const SHORE = at('rock crag'), BRINK = at('quayside railtunnel tunnel');
const HUNG = at('rug'), COVERS = at('camonet parasol blacktent'), HEAPS = at('rock spoil clods rebar crag snowbank tetrapod');
const ROWS = at('wall fence hedge mudwall palmfence vine avfence snowbank gate sandbags pipe barricade wire trench terrace stubwall shard quayside mgnest');
const DUG = at('rock crag stump log iceblock terrace trench clods spoil tetrapod rebar stubwall shard'), LEAFY = at('bush scrub agave hedge vine'), POSTS = at('snowpole pole sign fieldsign');
const LOOSE: Readonly<Record<string, number>> = { avfence: 1, gate: 0.5, wall: 0.3, mudwall: 0.3, fence: 0.3, scrub: 0.35, bush: 0.35, agave: 0.35 };
const TOUCHES = at('ladder stall');
const STEEPEST: Readonly<Record<string, number>> = Object.fromEntries([
  ['grave', 0.12], ['tent blacktent parasol stall cafe cabin container radio statue', 0.3], ['jars wares', 0.6], ['bench kitchen ammo fuel camonet vessel pumpjack derrick flare adpillar', 0.36], ['dustbin', 0.6], ['bicycle churns laundry ladder doghouse flowerbox newsstand mgnest', 0.45],
  ['car lorry cart tractor implement sledge fieldgun haystack hay woodpile logstack boards barrel crate well trough', 0.5], ['shrine sign lamp hulk', 0.7], ['linden poplar willow apple acacia', 0.75], ['palm olive oak birch', 0.95], ['spruce pine baretree deadtree cypress stonepine', 1.25],
].flatMap(([list, most]) => (list as string).split(' ').map((k) => [k, most as number])));
const FOREIGN: Readonly<Record<Climate, ReadonlySet<string>>> = {
  temperate: at('palm acacia olive cypress stonepine agave snowbank snowpole avfence iceblock icesheet sledge blacktent rug jars mudwall palmfence grave:4 grave:5 grave:6'),
  coastal: at('birch spruce poplar acacia snowbank snowpole avfence iceblock icesheet sledge blacktent rug mudwall grave:4 grave:5 grave:6'),
  arid: at('pine spruce oak birch poplar willow linden apple baretree cypress stonepine hedge stump log snowbank snowpole avfence iceblock icesheet sledge churns doghouse terrace grave:0 grave:1 grave:2 grave:3 shrine:0'),
  snow: at('palm acacia olive cypress stonepine agave vine hedge bush scrub oak parasol blacktent rug jars mudwall palmfence cafe flowerbox grave:4 grave:5 grave:6'),
};
const WILD = at('rock scrub bush pine spruce birch oak baretree deadtree stump log acacia agave stonepine');

function onRunway(m: GameMap, x: number, z: number) {
  return m.runways.some((r) => { const dx = x - r.x, dz = z - r.z, s = Math.sin(r.yaw), c = Math.cos(r.yaw); return Math.abs(dx * c - dz * s) < r.width / 2 && Math.abs(dx * s + dz * c) < r.length / 2; });
}
function lane(m: GameMap, x: number, z: number): { kind: string; track: boolean } | null {
  const { n, cell, half } = m.core, i = Math.round((x + half) / cell), j = Math.round((z + half) / cell), o = (j * n + i) * 4;
  if (i < 0 || j < 0 || i >= n || j >= n || !m.roadMap[o + 2] || m.roadMap[o + 1] >= 62) return null;
  const cls = m.roadMap[o + 2], lateral = Math.abs(m.roadMap[o] - 128) / 15.9;
  return { kind: roadKind(cls)!, track: (roadKind(cls) === 'rail' || (cls & 2) > 0) && lateral < 1.5 };
}
const share = (n: number, f: (i: number) => boolean) => { let k = 0; for (let i = 0; i < n; i++) if (f(i)) k++; return k / n; };

export function faults(m: GameMap, all: readonly Drawn[]): Finding[] {
  const out: Finding[] = [], near: MapProp[] = [], by = new Map(all.map((d) => [d.p.id, d]));
  const add = (fault: Fault, p: MapProp, much: number, other?: MapProp) => { out.push({ fault, p, much, ...(other ? { with: other } : {}) }); };
  for (const d of all) {
    const { p, x, z, low, top, touch, ground, rest } = d, n = x.length, feet = [...touch.keys()].filter((i) => touch[i]);
    m.queryProps(p.x, p.z, Math.hypot(p.half[0], p.half[2]) + 3, near);
    const others = near.filter((q) => q !== p);
    if (!HUNG.has(p.kind) && !DUG.has(p.kind) && !BRINK.has(p.kind)) {
      const held = (i: number): boolean => others.some((q) => { const c = Math.cos(q.yaw), s = Math.sin(q.yaw), dx = x[i] - q.x, dz = z[i] - q.z; return low[i] > q.y - 0.1 && low[i] < q.y + 2 * q.half[1] + 0.15 && Math.abs(dx * c - dz * s) < q.half[0] + 0.1 && Math.abs(dx * s + dz * c) < q.half[2] + 0.1; });
      let air = 0;
      for (const i of feet) { const g = low[i] - rest[i] - Math.max(ground[i], AFLOAT.has(p.kind) ? m.waterLevel : -Infinity); if (g > air && !held(i)) air = g; }
      if (air > 0.8 && share(feet.length, (k) => low[feet[k]!]! - ground[feet[k]!]! < 0.12) > 0.2) add('edge', p, air); else if (air > (LOOSE[p.kind] ?? 0.25)) add('air', p, air);
    }
    if (!DUG.has(p.kind) && !BRINK.has(p.kind) && p.kind !== 'pipe') {
      let hid = 0, whole = 0;
      for (let i = 0; i < n; i++) { const from = Math.max(low[i], p.y - 0.1), h = top[i] - from; if (h > 0) { whole += h; hid += Math.min(h, Math.max(0, ground[i] - from)); } }
      if (whole > 0 && hid / whole > 0.6) add('sunk', p, hid / whole);
    }
    if (d.slope > (STEEPEST[p.kind] ?? Infinity)) add('steep', p, d.slope);
    if (FOREIGN[m.climate].has(p.kind) || FOREIGN[m.climate].has(`${p.kind}:${p.variant}`)) add('climate', p, 1);
    if (!BLOCKS.has(p.kind)) {
      const lanes = feet.map((i) => lane(m, x[i], z[i])), track = share(feet.length, (i) => !!lanes[i]?.track), road = share(feet.length, (i) => !!lanes[i] && !lanes[i].track), level = Math.abs(m.height(p.x, p.z, p.y + 1) - m.height(p.x, p.z, -Infinity)) < 0.1;
      if (level && track > 0.05 && !ROLLING.has(p.kind) && !BLOCKS.has(p.kind)) add('rail', p, track);
      else if (level && road > 0.2 && !(ROLLING.has(p.kind) && lanes.some((l) => l?.kind === 'rail'))) add('road', p, road);
    }
    for (const { prop: q, x: qx, z: qz, yaw, length, width, deckY } of m.decks) {
      if (q === p || Math.hypot(qx - p.x, qz - p.z) > length / 2 + width / 2 + 12 || AFLOAT.has(p.kind) || BRINK.has(p.kind)) continue;
      const c = Math.cos(yaw), s = Math.sin(yaw), hit = share(n, (i) => Math.abs((x[i] - qx) * c - (z[i] - qz) * s) < length / 2 && Math.abs((x[i] - qx) * s + (z[i] - qz) * c) < width / 2 && top[i] > q.y && low[i] < deckY + 0.6);
      if (hit > 0.02) { add('deck', p, hit, q); break; }
    }
    if (!AFLOAT.has(p.kind) && !SHORE.has(p.kind)) { const wet = share(feet.length, (i) => ground[feet[i]] < m.waterLevel - 0.05); if (wet > 0.2) add('water', p, wet); }
    if (feet.some((i) => onRunway(m, x[i], z[i]))) add('runway', p, 1);
    for (const g of [...m.spawns.blue.ground, ...m.spawns.red.ground]) if (Math.hypot(p.x - g.x, p.z - g.z) < 38) add('spawn', p, Math.hypot(p.x - g.x, p.z - g.z));
    if (HUNG.has(p.kind)) continue;
    for (const q of others) {
      if (q.deck || (q.part ? q.y > p.y + 2 * p.half[1] : q.id < p.id) || (!q.part && !by.has(q.id)) || HUNG.has(q.kind) || ((ROWS.has(p.kind) || HEAPS.has(p.kind)) && (ROWS.has(q.kind) || HEAPS.has(q.kind))) || (LEAFY.has(p.kind) && LEAFY.has(q.kind)) || (POSTS.has(p.kind) && HEAPS.has(q.kind)) || (HEAPS.has(p.kind) && POSTS.has(q.kind)) || (AFLOAT.has(p.kind) && AFLOAT.has(q.kind)) || (HEAPS.has(p.kind) && q.part) || (COVERS.has(p.kind) !== COVERS.has(q.kind) && !q.part)) continue;
      const [a, b] = !q.part && area(q) < area(p) ? [by.get(q.id)!, p] : [d, q], c = Math.cos(b.yaw), s = Math.sin(b.yaw), hit = share(a.x.length, (i) => { const dx = a.x[i] - b.x, dz = a.z[i] - b.z; return a.top[i] > b.y + 0.12 && Math.max(a.low[i], a.ground[i]) < b.y + 2 * b.half[1] - 0.12 && Math.abs(dx * c - dz * s) < b.half[0] - 0.03 && Math.abs(dx * s + dz * c) < b.half[2] - 0.03; });
      if (hit > (isPlant(a.p.kind) && PLANTS[a.p.kind].shape === 'tree' ? 0.3 : !q.part ? 0.2 : TOUCHES.has(a.p.kind) ? 0.3 : 0.12)) add(q.part ? 'wall' : 'inside', a.p, hit, a === d ? q : p);
    }
  }
  for (const p of grids(all)) add('grid', p, 1);
  return out;
}
function grids(all: readonly Drawn[]): MapProp[] {
  const wild = all.filter((d) => WILD.has(d.p.kind)).map((d) => d.p), cells = new Map<string, MapProp[]>(), R = 14, key = (x: number, z: number) => `${Math.floor(x / R)},${Math.floor(z / R)}`;
  for (const p of wild) { const k = key(p.x, p.z), list = cells.get(k); if (list) list.push(p); else cells.set(k, [p]); }
  const even = wild.filter((p) => {
    const near: [number, number][] = [];
    for (const i of [-R, 0, R]) for (const j of [-R, 0, R]) for (const q of cells.get(key(p.x + i, p.z + j)) ?? []) { const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (q !== p && q.kind === p.kind && d < R && d > 1) near.push([dx, dz]); }
    const lines = near.filter(([x, z]) => x > 0 && near.some(([a, b]) => Math.hypot(a + x, b + z) < 0.06 * Math.hypot(x, z)));
    return lines.some(([x, z]) => lines.some(([a, b]) => Math.abs(x * a + z * b) < 0.15 * Math.hypot(x, z) * Math.hypot(a, b)));
  });
  return even.length > wild.length / 200 ? even : [];
}
const area = (p: MapProp) => p.half[0] * p.half[2];
