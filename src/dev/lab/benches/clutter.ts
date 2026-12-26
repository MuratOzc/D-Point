import * as THREE from 'three';
import { CLUTTER, type ClutterKind } from '../../../world/props/clutter.ts';
import { URBAN, type UrbanKind } from '../../../world/props/urban.ts';
import { loadPropAssets, uploadPropAssets } from '../../../view/env/props/assets.ts';
import { PROP_ART } from '../../../view/env/props/registry.ts';
import { makeStructMaterial } from '../../../view/env/props/structMaterial.ts';
import { QUALITY } from '../../../view/gpu/quality.ts';
import type { Bench } from '../main.ts';

export default async function run({ scene, camera, renderer, params }: Bench): Promise<void> {
  const kinds = (params.get('kinds')?.split(',') ?? Object.keys(CLUTTER)) as (ClutterKind | UrbanKind)[], lod = Number(params.get('lod') ?? 0), m = makeStructMaterial();
  await loadPropAssets(QUALITY.high);
  uploadPropAssets(renderer);
  scene.background = new THREE.Color(0x9fb4c4);
  const sun = new THREE.DirectionalLight(0xfff0dc, 4.2);
  sun.position.set(20, 30, 25);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, far: 120 });
  scene.add(sun, new THREE.HemisphereLight(0xbcd4ee, 0x7a6a50, 1.5));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(300, 300).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x7d7a5c, roughness: 1 }));
  floor.receiveShadow = true;
  scene.add(floor);
  let z = 0;
  const tris: string[] = [];
  for (const kind of kinds) {
    if (!PROP_ART[kind]) continue;
    const c = { ...CLUTTER, ...URBAN }[kind], art = PROP_ART[kind], make = params.has('wreck') && art.wreck ? art.wreck : art.make;
    let x = 0;
    z += c.half[2] + 0.8;
    for (let v = 0; v < c.variants; v++) {
      x += c.half[0] + 0.6;
      const kit = make([...c.half], v, v * 7 + 3, lod, { ground: () => 0, water: -100 }), mesh = new THREE.Mesh(kit.geometry(), m);
      mesh.position.set(x, 0, -z);
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
      if (!v) tris.push(`${kind} ${kit.tris}/${make([...c.half], v, 3, 1, { ground: () => 0, water: -100 }).tris}`);
      x += c.half[0] + 0.6;
    }
    z += c.half[2] + 0.8;
  }
  console.log(`[lab] ${tris.join(', ')}`);
  const go = (at: string, fov = 45) => {
    const [x, y, q, a, b, c] = at.split(',').map(Number) as [number, number, number, number, number, number];
    camera.fov = fov;
    camera.position.set(x, y, q);
    camera.lookAt(a, b, c);
    camera.updateProjectionMatrix();
  };
  go(params.get('at') ?? '8,6,8,6,0.5,-6');
  Object.assign(window, { go });
}
