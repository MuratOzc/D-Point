import type { MapId } from '../../../core/types/ids.ts';
import * as THREE from 'three';
import { SkyView } from '../../../view/env/sky/index.ts';
import { PostFX } from '../../../view/post/index.ts';
import { loadLook, useLook } from '../../../view/env/maps/index.ts';
import { TerrainView } from '../../../view/env/terrain/index.ts';
import { QUALITY, type QualityTier } from '../../../view/gpu/quality.ts';
import { blankWeather, weatherAt, weatherFrom } from '../../../world/weather.ts';
import { buildMap, createMap } from '../../../world/map.ts';
import type { Bench } from '../main.ts';

const SPOTS: Record<string, [number, number, number, number, number]> = {
  A: [-600, 95, 2.5, 235, -2], B: [30, 118, 2.5, 355, 0], D: [610, 40, 2.5, 95, 2], river: [-742, 175, 2.6, 200, -5], ford: [-720, 205, 3, 268, -6],
  ridge: [40, 885, 2.6, 0, -2], field: [250, 640, 2.5, 40, -3], lane: [-268, 700, 2.4, 5, 0], hill: [1190, -10, 4, 275, -5], bridge: [-640, 640, 3, 270, -3],
  air: [-300, 1500, 800, 10, -24], high: [900, 1900, 2200, 330, -32], runway: [0, 6000, 6, 0, -4], mountains: [-1500, 2500, 350, 300, 2], spawn: [30, 1290, 2.5, 0, 0], quarry: [760, 40, 2.5, 80, 8], top: [0, 0, 2600, 0, -89.9],
};

export default async function run({ scene, camera, renderer, params, onFrame }: Bench): Promise<void> {
  const q = QUALITY[(params.get('q') ?? 'high') as QualityTier], t0 = performance.now();
  params.set('norender', '1');
  renderer.setPixelRatio(1);
  renderer.setSize(innerWidth, innerHeight, false);
  const id = params.get('map') ?? 'valley', seed = Number(params.get('seed') ?? 7);
  const map = id === 'sample' ? await buildMap('coast', (await import('../../../world/maps/sample.ts')).recipe, seed) : await createMap(id as MapId, seed), t1 = performance.now();
  if (id === 'sample') useLook('coast', (await import('../../../view/env/maps/sample.ts')).look); else await loadLook(map.id);
  const weatherPlan = weatherFrom(params.get('weather') ?? 'golden', map.climate, 1), sky = new SkyView(scene, renderer, camera, { weatherPlan, weather: weatherAt(weatherPlan, 0, blankWeather()) }, q, map);
  const terrain = new TerrainView(map, q), t2 = performance.now();
  scene.add(terrain.group);
  const adopt = (o: THREE.Object3D) => o.traverse((c) => { const m = (c as THREE.Mesh).material; for (const x of Array.isArray(m) ? m : m ? [m] : []) sky.setupMaterial(x); });
  adopt(terrain.group);
  const { PropsView } = await import('../../../view/env/props/index.ts');
  if (params.has('props')) await PropsView.load(map, q);
  const props = params.has('props') ? new PropsView(map, q) : null;
  if (props) { scene.add(props.group); adopt(props.group); }
  await terrain.ready;
  const post = new PostFX(renderer, scene, camera, q, sky.sunDir);
  post.setSize(innerWidth, innerHeight);
  console.log(`[lab] map ${(t1 - t0).toFixed(0)} ms, terrain ${(t2 - t1).toFixed(0)} ms, textures ${(performance.now() - t2).toFixed(0)} ms`);
  let x = 0, z = 0, h = 0;
  const dir = new THREE.Vector3();
  const go = (at: string, fov = 55): void => {
    const [a, b, c, bearing, pitch] = SPOTS[at] ?? (at.split(',').map(Number) as [number, number, number, number, number]), u = (bearing * Math.PI) / 180, v = (pitch * Math.PI) / 180;
    x = a;
    z = b;
    h = c;
    dir.set(Math.sin(u) * Math.cos(v), Math.sin(v), -Math.cos(u) * Math.cos(v));
    camera.fov = fov;
    camera.near = 0.25;
    camera.updateProjectionMatrix();
  };
  go(params.get('at') ?? params.get('spot') ?? 'A', Number(params.get('fov') ?? 55));
  if (params.has('crater')) for (let k = 0; k < 7; k++) {
    const c = { x: x + dir.x * (12 + k * 9) + ((k * 37) % 13) - 6, z: z + dir.z * (12 + k * 9) + ((k * 53) % 17) - 8, radius: 2.5 + (k % 3) * 2, depth: 0.9 + (k % 3) * 0.7 };
    map.applyCrater(c);
    terrain.applyCrater(c);
  }
  const speed = Number(params.get('fly') ?? 0), look = new THREE.Vector3();
  renderer.info.autoReset = false;
  let frames = 0, clock = performance.now();
  onFrame((dt) => {
    renderer.info.reset();
    x += dir.x * speed * dt;
    z += dir.z * speed * dt;
    camera.position.set(x, Math.max(map.height(x, z), 0) + h, z);
    camera.lookAt(look.copy(camera.position).add(dir));
    camera.updateMatrixWorld();
    sky.update(camera, dt);
    terrain.update(camera, dt);
    props?.update(camera, dt, renderer);
    post.render(dt, { thermal: 0, scope: 0, g: 0, hurt: 0, flash: 0, speed: 0, glass: 0 });
    if (++frames === 120) {
      console.log(`[lab] ${((performance.now() - clock) / 119).toFixed(1)} ms/frame, ${renderer.info.render.triangles} tris, ${renderer.info.render.calls} calls`);
      frames = 0;
      clock = performance.now();
    }
  });
  Object.assign(window, { map, terrain, props, camera, sky, go });
}
