import * as THREE from 'three';
import { DEG, Rng, smooth } from '../../../core/math.ts';
import type { MapProp, PropKind } from '../../../world/types.ts';
import type { SurfaceKind } from '../../../core/types/events.ts';
import type { V3, MapId } from '../../../core/types/ids.ts';
import { PropsView } from '../../../view/env/props/index.ts';
import { USUAL } from '../../../world/props/models.ts';
import { SkyView } from '../../../view/env/sky/index.ts';
import { loadLook } from '../../../view/env/maps/index.ts';
import { TerrainView } from '../../../view/env/terrain/index.ts';
import { QUALITY, type QualityTier } from '../../../view/gpu/quality.ts';
import { blankWeather, weatherAt, weatherFrom } from '../../../world/weather.ts';
import { createMap } from '../../../world/make.ts';
import type { GameMap } from '../../../world/map.ts';
import { PLANTS, isPlant } from '../../../world/props/plants.ts';
import type { Bench } from '../main.ts';

type Add = (kind: PropKind, x: number, z: number, half: V3, o?: { yaw?: number; variant?: number }) => void;
class TestMap {
  readonly id = 'valley';
  readonly waterLevel = -3;
  readonly props: MapProp[] = [];
  readonly scenery = new Float32Array(0);
  readonly bridges = [];
  readonly buildings = [];
  readonly core = { n: 0, cell: 1, half: 0, data: new Float32Array(0) };
  readonly splat = { n: 0, cell: 1, data: new Uint8Array(0) };
  readonly sceneryKinds = [];
  readonly origin = (p: MapProp) => p;
  private readonly flat: boolean;
  constructor(flat: boolean, fill: (add: Add, rng: Rng) => void) {
    this.flat = flat;
    fill((kind, x, z, half, o = {}) => {
      this.props.push({ id: this.props.length, kind, x, y: this.height(x, z), z, yaw: o.yaw ?? 0, scale: 1, half, crushT: 5, hp: 1, solid: true, variant: o.variant ?? 0 });
    }, new Rng(9));
  }
  height(x: number, z: number) {
    if (this.flat) return 0;
    const h = Math.sin(x * 0.011) * 5 + Math.cos(z * 0.009 + x * 0.004) * 6 + Math.sin(x * 0.05 + z * 0.04) * 0.5 + smooth(150, 900, Math.hypot(x, z)) * 35;
    const bank = smooth(10, 45, Math.abs(x + 170));
    return h * (0.35 + 0.65 * smooth(3, 16, Math.abs(z))) * (0.2 + 0.8 * bank) - 7 * (1 - bank);
  }
  surface(x: number, z: number): SurfaceKind { return !this.flat && Math.abs(z) < 3.6 ? 'road' : this.height(x, z) < this.waterLevel ? 'water' : 'grass'; }
  road(x: number, z: number) { return this.surface(x, z) === 'road'; }
  grass(x: number, z: number): number { return this.surface(x, z) === 'grass' ? 1 : 0; }
  forest() { return 0; }
  crop() { return 0; }
  rows() { return 0; }
  shore() { return Infinity; }
}
const HALVES: Partial<Record<PropKind, V3>> = {
  rock: [1.6, 1.1, 1.4], wall: [2.25, 0.8, 0.22], fence: [3, 0.6, 0.08],
  crate: [0.8, 0.8, 0.8], hay: [0.8, 0.75, 0.7], pole: [0.16, 4, 0.16], bridge: [26, 0.55, 3.7], hedgehog: [0.85, 0.7, 0.85],
};
const halfOf = (kind: PropKind): V3 => (isPlant(kind) ? PLANTS[kind].half : [...(HALVES[kind] ?? USUAL[kind]?.half ?? [1, 1, 1])] as V3);
const scatter = (add: Add, rng: Rng, n: number, cx: number, cz: number, r: number, keep: (x: number, z: number) => boolean, mix: (rng: Rng) => PropKind) => {
  const used = new Set<string>();
  for (let i = 0, tries = 0; i < n && tries < n * 30; tries++) {
    const a = rng.range(0, 6.283), d = Math.sqrt(rng.next()) * r, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, k = `${Math.floor(x / 3.8)},${Math.floor(z / 3.8)}`;
    if (used.has(k) || !keep(x, z)) continue;
    used.add(k);
    i++;
    const kind = mix(rng), s = rng.range(0.72, 1.25), [a0, b0, c0] = halfOf(kind);
    add(kind, x, z, [a0 * s, b0 * s, c0 * s], { yaw: rng.range(0, 6.283), variant: kind === 'bush' ? rng.int(3) : rng.int(12) });
  }
};
const scenes: Record<string, (add: Add, rng: Rng, p: URLSearchParams) => void> = {
  one(add, _rng, p) {
    const kind = (p.get('kind') ?? 'oak') as PropKind, half = (p.get('half') ?? '').split(',').map(Number), n = Number(p.get('n') ?? 1), gap = Number(p.get('gap') ?? 14), v = Number(p.get('variant') ?? 0);
    for (let i = 0; i < n; i++) add(kind, (i - (n - 1) / 2) * gap, -14, half.length === 3 ? (half as unknown as V3) : halfOf(kind), { variant: v + i, yaw: Number(p.get('yaw') ?? 0) * DEG });
  },
  forest(add, rng) {
    scatter(add, rng, 2600, 60, -160, 190, (x, z) => Math.abs(z) > 9 && Math.hypot(x, z - 10) > 16, (r) => { const k = r.next(); return k < 0.42 ? 'pine' : k < 0.62 ? 'birch' : k < 0.84 ? 'oak' : 'bush'; });
    scatter(add, rng, 260, -40, 130, 120, (_x, z) => z > 14, (r) => (r.chance(0.5) ? 'oak' : r.chance(0.5) ? 'birch' : 'bush'));
  },
  stress(add, rng) { scatter(add, rng, 8000, 0, 0, 900, (x, z) => Math.abs(z) > 9 && Math.sin(x * 0.012) + Math.cos(z * 0.014 + 1) > -0.35, (r) => (r.chance(0.2) ? 'bush' : r.pick(['pine', 'oak', 'birch'] as const))); },
  village(add, rng) {
    for (const s of [1, -1]) {
      let x = -95;
      for (let k = 0; x < 95; k++) {
        const w = rng.range(4.6, 7), d = rng.range(4, 5.6), z = s * (6 + d + rng.range(0, 1.4));
        x += w;
        for (let i = 0; i < 3; i++) if (rng.chance(0.75)) add('wall', x + (i - 1) * 4.5, z + s * (d + 7), [2.25, 0.8, 0.22], { variant: k % 3 });
        x += w + rng.range(0.8, 4.5);
      }
    }
    for (let k = 0; k < 7; k++) add('pole', -105 + k * 38, 6, [0.16, 4, 0.16], { yaw: Math.PI / 2 });
    for (let k = 0; k < 20; k++) { const q = rng.range(0.55, 0.95); add('crate', rng.range(-90, 90), rng.pick([-1, 1]) * rng.range(4.6, 5.4), [q, q, q], { variant: k, yaw: rng.range(0, 3) }); }
    add('hedgehog', 100, 1.5, halfOf('hedgehog')); add('hedgehog', 101, -1.6, halfOf('hedgehog'), { variant: 1, yaw: 1 });
    for (let k = 0; k < 24; k++) add('fence', -120 + k * 6, 46, halfOf('fence'), { variant: k < 12 ? 0 : 1 });
    for (let k = 0; k < 30; k++) add('bush', -110 + k * 3, -58, [1.7, rng.range(0.8, 1.35), 1.1], { variant: 3 });
    for (let k = 0; k < 14; k++) add('hay', rng.range(-100, 60), rng.range(56, 95), halfOf('hay'), { variant: k, yaw: rng.range(0, 6) });
    for (let k = 0; k < 16; k++) add('rock', rng.range(60, 120), rng.range(50, 95), [rng.range(0.5, 2.4), rng.range(0.5, 1.6), rng.range(0.5, 2)], { variant: k, yaw: rng.range(0, 6) });
    scatter(add, rng, 420, 0, 0, 260, (x, z) => Math.abs(z) > 62 || (Math.abs(x) > 150 && Math.abs(z) > 10), (r) => (r.chance(0.3) ? 'bush' : r.pick(['pine', 'oak', 'oak', 'birch'] as const)));
  },
};

export default async function run({ scene, camera, renderer, params, onFrame }: Bench): Promise<void> {
  const name = params.get('scene') ?? 'one', q = QUALITY[(params.get('q') ?? 'high') as QualityTier];
  const real = name === 'map' ? await createMap((params.get('map') ?? 'valley') as MapId) : null;
  const map = real ?? (new TestMap(name === 'one', (add, rng) => (scenes[name] ?? scenes.one!)(add, rng, params)) as unknown as GameMap);
  const weatherPlan = weatherFrom(params.get('weather') ?? 'clear', 'temperate', 1), weather = weatherAt(weatherPlan, 0, blankWeather());
  const sky = new SkyView(scene, renderer, camera, { weatherPlan, weather }, q);
  let terrain: TerrainView | null = null;
  if (real) await loadLook(real.id);
  if (real) scene.add((terrain = new TerrainView(real, q)).group);
  else {
    const g = new THREE.PlaneGeometry(2400, 2400, 600, 600).rotateX(-Math.PI / 2), p = g.getAttribute('position') as THREE.BufferAttribute, col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), s = map.surface(x, z);
      p.setY(i, map.height(x, z));
      c.set(s === 'road' ? 0x6d6455 : s === 'water' ? 0x2c3a38 : 0x4d5530).multiplyScalar(0.92 + 0.16 * Math.sin(x * 0.3 + Math.sin(z * 0.21) * 2)).toArray(col, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    ground.receiveShadow = true;
    scene.add(ground);
  }
  await PropsView.load(map, q);
  const t0 = performance.now(), view = new PropsView(map, q);
  console.log(`[lab] props ${map.props.length}, built in ${(performance.now() - t0).toFixed(0)} ms`);
  scene.add(view.group);
  scene.traverse((o) => { const m = (o as THREE.Mesh).material; for (const x of Array.isArray(m) ? m : m ? [m] : []) sky.setupMaterial(x); });
  const cam = (params.get('cam') ?? '0,3,8,0,0').split(',').map(Number) as [number, number, number, number, number], fly = params.has('fly');
  camera.fov = Number(params.get('fov') ?? 55);
  camera.updateProjectionMatrix();
  Object.assign(window, { view, map, camera, renderer, scene, cam });
  if (params.has('break')) setTimeout(() => { for (const p of map.props) view.onEvent({ t: 'prop', propId: p.id, dir: [0.6, 0, -0.8] }); }, Number(params.get('break')));
  let time = 0, n = 0, acc = 0, worst = 0, cpu = 0, calls = 0, tris = 0;
  renderer.info.autoReset = false;
  onFrame((dt) => {
    time += dt;
    const x = cam[0] + (fly ? Math.sin(time * 0.25) * 260 : 0), z = cam[2] + (fly ? Math.cos(time * 0.2) * 260 : 0);
    camera.position.set(x, map.height(x, z) + cam[1], z);
    camera.rotation.set(cam[4] * DEG, cam[3] * DEG + (fly ? time * 0.3 : 0), 0, 'YXZ');
    camera.updateMatrixWorld();
    calls += renderer.info.render.calls; tris += renderer.info.render.triangles;
    renderer.info.reset();
    sky.update(camera, dt);
    terrain?.update(camera, dt);
    const a = performance.now();
    view.update(camera, dt, renderer);
    cpu += performance.now() - a;
    n++; acc += dt; worst = Math.max(worst, dt);
    if (acc > 2) {
      console.log(`[lab] ${(n / acc).toFixed(0)} fps, worst ${(worst * 1000).toFixed(1)} ms, props cpu ${(cpu / n).toFixed(2)} ms, ${(calls / n).toFixed(0)} calls, ${(tris / n / 1e6).toFixed(2)} M tris, ${JSON.stringify(view.stats)}`);
      n = acc = worst = cpu = calls = tris = 0;
    }
  });
}
