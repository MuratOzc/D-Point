import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { VehicleId } from '../../../core/types/ids.ts';
import type { VehicleState } from '../../../core/types/state.ts';
import { getDef } from '../../../content/index.ts';
import { cleanLook } from '../../../content/looks.ts';
import { setEraSpent } from '../../../battle/damage/state.ts';
import type { ModelBuilder } from '../../../view/vehicles/kit.ts';
import { Rig } from '../../../view/vehicles/rig.ts';
import { shape } from '../../../view/vehicles/lod.ts';
import { loadSkin } from '../../../view/vehicles/skin.ts';
import type { Bench } from '../main.ts';

export default async function run({ scene, camera, renderer, params, onFrame }: Bench): Promise<void> {
  const num = (k: string, d: number) => Number(params.get(k) ?? d);
  await loadSkin();
  scene.background = new THREE.Color(0x8d979c);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment()).texture;
  scene.environmentIntensity = 0.55;
  const sun = new THREE.DirectionalLight(0xfff1dc, 3.4);
  sun.position.set(-9, 14, 11);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, far: 60 });
  sun.shadow.normalBias = 0.02;
  const back = sun.clone();
  back.castShadow = false;
  back.intensity = 0.9;
  back.position.set(9, 8, -12);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(80, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6f6a5e, roughness: 1 }));
  floor.receiveShadow = true;
  scene.add(sun, back, floor);
  const count = (g: THREE.BufferGeometry) => (g.index?.count ?? g.getAttribute('position').count) / 3;
  const cars = await Promise.all((params.get('id') ?? 'm1a2').split(',').map(async (name) => {
    const id = name as VehicleId, def = getDef(id);
    const group = def.kind === 'air' ? (await import('../../../view/vehicles/air/index.ts')).AIR_MODELS : def.era === 'ww2' ? (await import('../../../view/vehicles/ww2/index.ts')).WW2_MODELS : (await import('../../../view/vehicles/modern/index.ts')).MODERN_MODELS;
    const model = (group as Partial<Record<VehicleId, ModelBuilder>>)[id]!(def), rig = new Rig(def, model, cleanLook({ foliage: num('foliage', 0), decal: params.get('decal') }, def.kind));
    const state = {
      id: 1, defId: id, alive: true, pos: new THREE.Vector3(0, def.kind === 'air' ? def.gearHeight : 0, 0), quat: new THREE.Quaternion(), vel: new THREE.Vector3(), stick: new THREE.Vector3(),
      turretYaw: (num('turret', 0) * Math.PI) / 180, gunPitch: (num('gun', 0) * Math.PI) / 180, trackL: 0, trackR: 0, throttle: 0, fire: 0, afterburner: false, gearDown: true,
      modules: def.modules.map((m) => ({ hp: m.type === params.get('lost') ? 0 : m.hp, max: m.hp })), crew: def.crew.map(() => ({ hp: 1, max: 1 })),
    } as unknown as VehicleState;
    setEraSpent(state, def.plates.flatMap((p, i) => (p.material === 'era' ? [i] : [])).slice(0, num('spent', 0)));
    if (params.has('wreck')) rig.setWreck(params.get('wreck')!);
    const split: string[] = [];
    let near = 0, all = 0, draws = 0;
    for (const [part, parts] of model.groups) for (const [mat, g] of parts) { const t = count(shape(g, 0)); near += t; split.push(`${part}/${mat} ${t}`); }
    rig.root.traverseVisible((o) => { if (o instanceof THREE.Mesh) { draws++; all += count(o.geometry as THREE.BufferGeometry) * (o instanceof THREE.InstancedMesh ? o.count : 1); } });
    console.log(`[lab] ${id}: body ${near} triangles (${split.join(', ')}); with running gear ${all}, ${draws} draws`);
    scene.add(rig.root);
    return { def, rig, state };
  }));
  const views = (params.get('v') ?? '35,12,12;145,14,12;90,6,12;0,55,12').split(';').map((v) => v.split(',').map(Number)), cells = cars.flatMap((car) => views.map((view) => ({ car, view })));
  const cols = num('cols', cars.length > 1 ? views.length : Math.ceil(Math.sqrt(views.length))), rows = Math.ceil(cells.length / cols), size = new THREE.Vector2(), look = new THREE.Vector3();
  const bumps = num('bumps', 0);
  camera.near = 0.05;
  onFrame((dt) => {
    for (const { rig, state } of cars) rig.update(state, dt, (x, z) => bumps * Math.sin(z * 2.1 + x));
    renderer.getSize(size);
    renderer.setScissorTest(true);
    cells.forEach(({ car, view: [yaw = 35, pitch = 12, dist = 12, x = 0, y = car.def.dims[1] * 0.42, z = 0] }, i) => {
      const w = size.x / cols, h = size.y / rows, a = (yaw * Math.PI) / 180, b = (pitch * Math.PI) / 180, left = (i % cols) * w, low = size.y - (Math.floor(i / cols) + 1) * h;
      for (const c of cars) c.rig.root.visible = c === car;
      renderer.setViewport(left, low, w, h);
      renderer.setScissor(left, low, w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      look.set(x, y, z);
      camera.position.set(Math.sin(a) * Math.cos(b) * dist, Math.sin(b) * dist, Math.cos(a) * Math.cos(b) * dist).add(look);
      camera.lookAt(look);
      renderer.render(scene, camera);
    });
  });
}
