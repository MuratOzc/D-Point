import * as THREE from 'three';
import { atOnce } from '../../../view/gpu/pieces.ts';
import { DEG } from '../../../core/math.ts';
import type { MapProp } from '../../../world/types.ts';
import { Houses } from '../../../view/env/houses/index.ts';
import { SkyView } from '../../../view/env/sky/index.ts';
import { QUALITY, at, type QualityTier } from '../../../view/gpu/quality.ts';
import { blankWeather, weatherAt, weatherFrom } from '../../../world/weather.ts';
import { classic, defineBuilding, legs, loosened, raiseBuildings, skinOf, type BuildingShape, type BuildingSpec, type Loose, type Placed } from '../../../world/structures/index.ts';
import type { Bench } from '../main.ts';

export const SPECS: Record<string, BuildingSpec> = {
  manor: { name: 'manor', size: [18, 11], storeys: 2, storey: 3, ground: 3.3, wall: 'stucco', roof: { type: 'mansard', cover: 'slate' }, facade: { window: 'tall', bay: 2.8 }, front: { window: 'tall', bay: 2.8, doors: ['portal'], balcony: 0.3 }, style: { quoins: true, wall: 0xf0dcb4, paint: 0x3f5a6b } },
  inn: { name: 'inn', size: [14, 10], storeys: 2, wall: 'stone', upper: 'halftimber', roof: { type: 'halfhip', cover: 'tile', pitch: 48, dormers: 2 }, front: { doors: [{ kind: 'double', at: 0.3 }], ground: { window: 'small', bay: 3 } }, wings: [{ at: [4, 8], size: [6, 7], storeys: 1, wall: 'stone', roof: { type: 'gable', cover: 'tile' }, back: false }] },
  town: { name: 'town', size: [22, 12], storeys: 4, storey: 3, ground: 3.8, wall: 'stucco', roof: { type: 'mansard', cover: 'zinc' }, front: { window: 'tall', bay: 2.7, balcony: 0.35, doors: [{ kind: 'passage', at: 0.5 }], ground: { window: 'shop', bay: 3.6 } }, style: { wall: 0xe9d6b8, paint: 0x6b7a72 } },
  block: { name: 'block', size: [40, 14], storeys: 6, storey: 2.9, wall: 'concrete', grain: 'coarse', roof: 'flat', facade: { window: 'casement', bay: 2.9, w: 1.5, balcony: 0.3, doors: ['double'] } },
  factory: { name: 'factory', size: [30, 21], storey: 5.4, wall: 'brick', roof: { type: 'sawtooth', cover: 'zinc' }, facade: { window: 'strip', bay: 4, w: 2.8, h: 2.6 }, front: { window: 'strip', bay: 4, w: 2.8, h: 2.6, doors: ['roller'] }, rooms: false, floors: false },
  adobe: { name: 'adobe', size: [11, 9], storeys: 2, storey: 2.8, wall: 'adobe', roof: { type: 'flat', cover: 'adobe', parapet: 0.7 }, facade: { window: 'small', bay: 3.4, skip: 0.2 }, front: { window: 'small', bay: 3.4, doors: ['door'] } },
  fort: { name: 'fort', size: [9, 9], storeys: 3, storey: 3.2, wall: 'ashlar', round: 14, taper: 0.88, roof: { type: 'flat', cover: 'concrete', parapet: 1.6, battlements: true }, facade: { window: 'slit' }, front: { doors: ['door'] }, floors: 'timber' },
  minaret: { name: 'minaret', size: [4.4, 4.4], storeys: 4, storey: 4, wall: 'adobe', round: 12, taper: 0.8, roof: { type: 'dome', cover: 'plaster' }, facade: { window: 'slit' }, front: { doors: ['door'] }, floors: false, rooms: false },
  chalet: { name: 'chalet', size: [12, 10], storeys: 2, wall: 'stone', upper: 'log', roof: { type: 'gable', cover: 'shingle', pitch: 32, over: 0.9 }, front: { doors: ['door'], balcony: 0.6 } },
  water: { name: 'water', at: [0, 0], base: 9, size: [5, 5], round: 12, storey: 4, wall: 'sheet_rust', facade: { window: 'none' }, floors: false, rooms: false, roof: { type: 'pyramid', cover: 'zinc', rise: 1 }, blocks: legs(3.2, 3.2, 9, 'sheet') },
};
const HALVES: Record<string, [number, number, number]> = { house: [6, 4.9, 5], barn: [9, 4.4, 6.2], church: [6.8, 8.5, 14.5], ruin: [6, 3.2, 5], hangar: [17, 6.5, 14], tower: [4, 9, 4], silo: [3, 6, 3], bunker: [4.6, 1.4, 3.6] };
export const shapeOf = (name: string, variant: number): BuildingShape => (SPECS[name] ? defineBuilding(SPECS[name]!) : classic(name as 'house', variant, HALVES[name]!));

export default function run({ scene, camera, renderer, params, onFrame }: Bench): void {
  const names = (params.get('name') ?? 'house').split(','), v = Number(params.get('variant') ?? 0), gap = Number(params.get('gap') ?? 26), q = QUALITY[(params.get('q') ?? 'high') as QualityTier], yaw = Number(params.get('yaw') ?? 0) * DEG;
  const plan = weatherFrom(params.get('weather') ?? 'clear', 'temperate', 1), sky = new SkyView(scene, renderer, camera, { weatherPlan: plan, weather: weatherAt(plan, 0, blankWeather()) }, q);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5a5236, roughness: 1 }));
  ground.receiveShadow = true;
  scene.add(ground);
  const placed: Placed[] = names.map((n, i) => ({ shape: shapeOf(n, v + (SPECS[n] ? 0 : names.slice(0, i).filter((x) => x === n).length)), x: (i - (names.length - 1) / 2) * gap, y: 0, z: 0, yaw, skin: SPECS[n] ? undefined : skinOf(i + v) })), props: MapProp[] = [], buildings = raiseBuildings(props, placed);
  const t0 = performance.now(), houses = new Houses(buildings, at(q, 'distance'), () => 0);
  console.log(`[lab] ${buildings.length} houses, ${props.length} cells, ${houses.stats.houseVerts} vertices, ${(performance.now() - t0).toFixed(0)} ms`);
  scene.add(houses.group);
  scene.traverse((o) => { const m = (o as THREE.Mesh).material; for (const x of Array.isArray(m) ? m : m ? [m] : []) sky.setupMaterial(x); });
  const share = Number(params.get('break') ?? 0), shots = (params.get('shots') ?? '').split(';').filter(Boolean).map((s) => s.split(':').map(Number));
  for (const b of buildings) {
    const alive = new Uint8Array(b.count).fill(1), out: Loose[] = [], half = b.shape.half;
    const list = share ? Array.from({ length: 1 + Math.round(share * 6) }, (_, i) => [half[0] * Math.sin(i * 2.4 + b.index), 1.4 + i * 0.9, half[2] * Math.cos(i * 2.4 + b.index), 1.6 + share]) : shots;
    b.shape.cells.forEach((c, k) => { if (list.some(([x, y, z, r]) => Math.hypot(Math.max(0, Math.abs(c.c[0] - x) - c.h[0] * 0.5), Math.max(0, Math.abs(c.c[1] - y!) - c.h[1] * 0.5), Math.max(0, Math.abs(c.c[2] - z!) - c.h[2] * 0.5)) < r!)) alive[k] = 0; });
    while (loosened(b.shape, alive, [0, 1], out).length) for (const o of out) alive[o.cell] = 0;
    alive.forEach((on, k) => { if (!on) houses.destroy(props[b.first + k]!, null); });
  }
  const cam = (params.get('cam') ?? '-10,2.4,18,-28,4').split(',').map(Number) as [number, number, number, number, number];
  camera.fov = Number(params.get('fov') ?? 60);
  camera.updateProjectionMatrix();
  Object.assign(window, { houses, buildings, props, cam, renderer });
  let n = 0, acc = 0, tris = 0, calls = 0;
  renderer.info.autoReset = false;
  onFrame((dt) => {
    camera.position.set(cam[0], cam[1], cam[2]);
    camera.rotation.set(cam[4] * DEG, cam[3] * DEG, 0, 'YXZ');
    camera.updateMatrixWorld();
    tris += renderer.info.render.triangles; calls += renderer.info.render.calls;
    renderer.info.reset();
    sky.update(camera, dt);
    atOnce(houses.uploads(renderer));
    houses.update(camera, dt);
    n++; acc += dt;
    if (acc > 2) { console.log(`[lab] ${(n / acc).toFixed(0)} fps, ${(tris / n / 1000).toFixed(0)} k tris, ${(calls / n).toFixed(0)} calls, ${JSON.stringify(houses.stats)}`); n = acc = tris = calls = 0; }
  });
}
