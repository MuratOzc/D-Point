import * as THREE from 'three';
import { AssetPack } from '../../../view/gpu/assets.ts';
import type { Bench } from '../main.ts';

export default async function run({ scene, camera, renderer, params, onFrame }: Bench): Promise<void> {
  const pack = new AssetPack(), model = await pack.model(params.get('file')!), only = params.get('part'), lod = Number(params.get('lod') ?? 0);
  scene.background = new THREE.Color(0x9fb4c8);
  const sun = new THREE.DirectionalLight(0xfff0dd, 3.2), sky = new THREE.HemisphereLight(0xbcd2ea, 0x6a6250, 1.6), row = new THREE.Group();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  renderer.shadowMap.enabled = true;
  let x = 0, tris = 0;
  for (const p of model.parts.values()) {
    if (only && p.name !== only) continue;
    const list = p.lods[Math.min(lod, p.lods.length - 1)], w = p.box.max.x - p.box.min.x;
    for (const s of list) {
      const m = new THREE.Mesh(s.geometry, s.material);
      m.position.set(x - p.box.min.x, 0, 0);
      m.castShadow = m.receiveShadow = true;
      row.add(m);
    }
    x += w * 1.15;
    tris += p.tris[Math.min(lod, p.tris.length - 1)];
    if (model.parts.size < 40) console.log(`[lab] ${p.name}: ${p.tris.join(' / ')} triangles, box ${p.box.getSize(new THREE.Vector3()).toArray().map((v) => v.toFixed(2)).join(' x ')}`);
  }
  console.log(`[lab] ${model.parts.size} parts, ${tris} triangles shown, materials ${[...model.materials.keys()].join(', ')}`);
  scene.add(row, sun, sun.target, sky);
  const box = new THREE.Box3().setFromObject(row), mid = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(r * 6, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a8578, roughness: 1 }));
  floor.receiveShadow = true;
  floor.position.y = Math.min(0, box.min.y) + (params.has('sink') ? 0 : -0.001);
  scene.add(floor);
  sun.position.copy(mid).add(new THREE.Vector3(1.2, 1.6, 1).multiplyScalar(r));
  sun.target.position.copy(mid);
  Object.assign(sun.shadow.camera, { left: -r * 1.4, right: r * 1.4, top: r * 1.4, bottom: -r * 1.4, near: 0.01, far: r * 5 });
  sun.shadow.normalBias = 0.02;
  const yaw = Number(params.get('yaw') ?? 30) * Math.PI / 180, lift = Number(params.get('lift') ?? 14) * Math.PI / 180, d = r / Math.sin((camera.fov * Math.PI) / 360) / Number(params.get('zoom') ?? 1);
  onFrame(() => {
    camera.position.set(mid.x + d * Math.sin(yaw) * Math.cos(lift), mid.y + d * Math.sin(lift), mid.z + d * Math.cos(yaw) * Math.cos(lift));
    camera.lookAt(mid);
  });
}
