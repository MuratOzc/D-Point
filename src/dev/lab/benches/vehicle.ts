import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { VehicleId } from '../../../core/types/ids.ts';
import type { VehicleState } from '../../../core/types/state.ts';
import { getDef } from '../../../content/index.ts';
import { cleanLook } from '../../../content/looks.ts';
import { loadMen } from '../../../view/men/stock.ts';
import { loadAirSkin } from '../../../view/vehicles/air/skins.ts';
import { createRig } from '../../../view/vehicles/index.ts';
import { thermalUniform } from '../../../view/vehicles/kit.ts';
import { loadLeaves } from '../../../view/vehicles/look/leaves.ts';
import type { Bench } from '../main.ts';

export default async function run({ scene, camera, renderer, params, onFrame }: Bench): Promise<void> {
  const num = (k: string, d: number) => Number(params.get(k) ?? d);
  const id = (params.get('id') ?? 'tiger1') as VehicleId, def = getDef(id);
  const cut = params.has('cut');
  if (!cut) scene.background = new THREE.Color(0x8d979c);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment()).texture;
  scene.environmentIntensity = 0.55;
  const sun = new THREE.DirectionalLight(0xfff1dc, 3.4);
  sun.position.set(-9, 14, 11);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, far: 60 });
  sun.shadow.normalBias = 0.02;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(80, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6f6a5e, roughness: 1 }));
  floor.receiveShadow = true;
  scene.add(sun);
  if (!cut) scene.add(floor);
  if (def.kind === 'air') await Promise.all([loadAirSkin(def.id, false), loadMen()]);
  const rig = createRig(id, cleanLook({ foliage: num('foliage', 0), decal: params.get('decal'), paint: params.get('paint') }, def));
  scene.add(rig.root);
  const state = {
    id: 1, defId: id, alive: true, pos: new THREE.Vector3(0, def.kind === 'air' ? def.gearHeight : 0, 0), quat: new THREE.Quaternion(), vel: new THREE.Vector3(), stick: new THREE.Vector3(num('sx', 0), num('sy', 0), num('sz', 0)),
    turretYaw: (num('turret', 0) * Math.PI) / 180, gunPitch: (num('gun', 0) * Math.PI) / 180, trackL: num('drive', 0), trackR: num('drive', 0), throttle: num('throttle', 0), rpm: num('rpm', 0), fire: num('fire', 0), afterburner: params.has('ab'), gearDown: num('gear', 1) > 0,
    modules: def.modules.map((m) => ({ hp: m.hp, max: m.hp })), crew: def.crew.map(() => ({ hp: 1, max: 1 })),
    weapons: def.weapons.map((w) => ({ ammo: w.ammo.map((a) => a.count), loaded: 0, next: 0, reload: 0, reloadTotal: 1, magazine: w.magazine ?? 0, muzzle: 0 })),
  } as unknown as VehicleState;
  if (params.has('wreck')) rig.setWreck(params.get('wreck')!);
  if (params.has('fp')) rig.setFirstPerson(true);
  if (params.has('thermal')) thermalUniform.value = 1;
  if (params.has('foliage')) await loadLeaves();
  const size = Math.max(...def.dims), dist = num('dist', size * 1.55);
  let yaw = (num('yaw', 35) * Math.PI) / 180;
  const pitch = (num('pitch', 12) * Math.PI) / 180, look = new THREE.Vector3(0, def.dims[1] * 0.42 + num('ly', 0), num('lz', 0));
  onFrame((dt) => {
    if (params.has('spin')) yaw += dt * 0.5;
    rig.update(state, dt, () => 0);
    camera.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist).add(look);
    camera.lookAt(look);
  });
}
