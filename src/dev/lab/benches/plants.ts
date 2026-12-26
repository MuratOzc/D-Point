import type * as THREE from 'three';
import { DEG } from '../../../core/math.ts';
import type { MapId } from '../../../core/types/ids.ts';
import type { MapProp } from '../../../world/types.ts';
import { air } from '../../../view/env/air.ts';
import { loadLook } from '../../../view/env/maps/index.ts';
import { PropsView } from '../../../view/env/props/index.ts';
import { SkyView } from '../../../view/env/sky/index.ts';
import { TerrainView } from '../../../view/env/terrain/index.ts';
import { PostFX } from '../../../view/post/index.ts';
import { QUALITY, type QualityTier } from '../../../view/gpu/quality.ts';
import { createMap } from '../../../world/make.ts';
import type { GameMap } from '../../../world/map.ts';
import { PLANTS, isPlant, type PlantKind } from '../../../world/props/plants.ts';
import { blankWeather, weatherAt, weatherFrom } from '../../../world/weather.ts';
import type { Bench } from '../main.ts';

export default async function run({ scene, camera, renderer, params, onFrame }: Bench): Promise<void> {
  const q = QUALITY[(params.get('q') ?? 'high') as QualityTier], id = (params.get('map') ?? 'valley') as MapId, base = await createMap(id);
  await loadLook(id);
  const own = params.get('kinds') === 'map', kinds = own ? [] : (params.get('kinds') ?? Object.keys(PLANTS).join()).split(',') as PlantKind[], [ox, oz] = (params.get('at') ?? '0,0').split(',').map(Number) as [number, number], props: MapProp[] = [];
  const add = (kind: PlantKind, x: number, z: number, variant: number, scale: number, yaw: number) => {
    const p = PLANTS[kind], [hx, hy, hz] = p.half;
    props.push({ id: props.length, kind, x: ox + x, y: base.height(ox + x, oz + z), z: oz + z, yaw, scale, half: [hx * scale, hy * scale, hz * scale], crushT: p.crushT, hp: 1, solid: true, variant } as MapProp);
  };
  let z = 0;
  const rows: Record<string, number> = {};
  for (const k of kinds) {
    const p = PLANTS[k], gap = p.shape === 'tree' ? Math.max(5, p.height * 0.85) : p.half[0] * 2 + 1.4;
    z -= Math.max(gap, p.height * 2) + 2;
    rows[k] = z;
    for (let v = 0; v < p.variants; v++) add(k, (v - (p.variants - 1) / 2) * gap, z, v, 1, 0);
  }
  const wood = Number(params.get('wood') ?? 0);
  for (let i = 0; i < wood; i++) {
    const a = i * 2.39996, r = Math.sqrt(i / wood) * Math.sqrt(wood) * 3.1;
    add(kinds[(i * 7) % kinds.length], Math.cos(a) * r, z - 40 - Math.sqrt(wood) * 3.1 + Math.sin(a) * r, i, 0.8 + ((i * 37) % 40) / 100, i * 1.7);
  }
  const map = own ? base : Object.create(base, { props: { value: props }, buildings: { value: [] } }) as GameMap;
  const weatherPlan = weatherFrom(params.get('weather') ?? 'clear', base.climate, 1), weather = weatherAt(weatherPlan, 0, blankWeather());
  const sky = new SkyView(scene, renderer, camera, { weatherPlan, weather }, q, map), terrain = new TerrainView(map, q);
  await Promise.all([PropsView.load(map, q), terrain.ready]);
  const view = new PropsView(map, q), cam = [0, 3, 14, 0, 0, 55];
  scene.add(terrain.group, view.group);
  scene.traverse((o) => { const m = (o as THREE.Mesh).material; for (const x of Array.isArray(m) ? m : m ? [m] : []) sky.setupMaterial(x); });
  const fell = (n = 1) => { for (const p of map.props) if (isPlant(p.kind) && p.id % n === 0) view.onEvent({ t: 'prop', propId: p.id, dir: [0.8, 0, 0.6] }); };
  const post = new PostFX(renderer, scene, camera, q, sky.sunDir);
  post.setSize(innerWidth, innerHeight);
  const draw = (dt: number, hide: readonly string[] = []) => {
    const [x, h, cz, yaw, pitch, fov] = (window as unknown as { cam: number[] }).cam as [number, number, number, number, number, number];
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.position.set(ox + x, base.height(ox + x, oz + cz) + h, oz + cz);
    camera.rotation.set(pitch * DEG, yaw * DEG, 0, 'YXZ');
    camera.updateMatrixWorld();
    sky.update(camera, dt);
    terrain.update(camera, dt);
    view.update(camera, dt, renderer);
    const off = hide.map((k) => (view as unknown as Record<string, { group: THREE.Group }>)[k].group), on = off.map((g) => g.visible);
    for (const g of off) g.visible = false;
    post.render(dt, { thermal: 0, scope: 0, g: 0, hurt: 0, flash: 0, speed: 0, glass: 0 });
    off.forEach((g, i) => { g.visible = on[i]; });
  };
  const gl = renderer.getContext(), px = new Uint8Array(4), timed = (hide: readonly string[]) => { const t = performance.now(); draw(1 / 60, hide); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
  Object.assign(window, { cam, rows, fell, view, air, weather, scene, renderer, timed });
  onFrame((dt) => draw(dt));
}
