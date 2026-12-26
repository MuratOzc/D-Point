import * as THREE from 'three';
import type { AirDef } from '../../../core/types/vehicles.ts';
import type { AirId, Climate } from '../../../core/types/ids.ts';
import type { VehicleState } from '../../../core/types/state.ts';
import { getAir } from '../../../content/index.ts';
import { SkyView } from '../../../view/env/sky/index.ts';
import { PostFX } from '../../../view/post/index.ts';
import { QUALITY, type QualityTier } from '../../../view/gpu/quality.ts';
import { loadMen } from '../../../view/men/stock.ts';
import { CABINS, loadCabin } from '../../../view/vehicles/air/interior.ts';
import { loadAirSkin } from '../../../view/vehicles/air/skins.ts';
import { createRig } from '../../../view/vehicles/index.ts';
import { thermalUniform, type VehicleRig } from '../../../view/vehicles/kit.ts';
import { ghost, viewer } from '../../../view/vehicles/lod.ts';
import { blankWeather, weatherAt, weatherFrom } from '../../../world/weather.ts';
import type { Bench } from '../main.ts';

type View = [yaw: number, pitch: number, dist: number, x?: number, y?: number, z?: number, fov?: number];
interface Sheet {
  ids: AirId[]; views: View[]; cols?: number; weather?: string; climate?: Climate; alt?: number; heading?: number; bank?: number; nose?: number;
  gear?: boolean; throttle?: number; ab?: boolean; stick?: [number, number, number]; speed?: number; inside?: boolean; fov?: number; run?: number; ammo?: number[]; drop?: number; swap?: boolean; decal?: string; wreck?: string; thermal?: boolean; far?: number; hurt?: Record<string, number>;
}

export default async function run({ scene, camera, renderer, params }: Bench): Promise<void> {
  const q = QUALITY[(params.get('q') ?? 'high') as QualityTier], w = blankWeather(), clock = { weatherPlan: weatherFrom('fair@10', 'temperate', 3), weather: w };
  params.set('norender', '1');
  renderer.setPixelRatio(1);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000, 100, 100).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5b6236, roughness: 0.95 }));
  const p = ground.geometry.getAttribute('position'), col = new Float32Array(p.count * 3), a = new THREE.Color(0x5b6236), b = new THREE.Color(0x857650);
  for (let i = 0; i < p.count; i++) a.clone().lerp(b, 0.5 + 0.5 * Math.sin(p.getX(i) * 0.004) * Math.sin(p.getZ(i) * 0.0053)).toArray(col, i * 3);
  ground.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
  Object.assign(ground.material, { vertexColors: true, color: new THREE.Color(0xffffff) });
  ground.receiveShadow = true;
  scene.add(ground);
  let sky: SkyView | null = null, post: PostFX | null = null, lit = '';
  const rigs = new Map<string, VehicleRig>(), look = new THREE.Vector3(), up = new THREE.Vector3(), turn = new THREE.Quaternion();
  const out = document.createElement('canvas'), g2 = out.getContext('2d')!;
  out.style.cssText = 'position:fixed;inset:0;z-index:99;width:100%';
  document.body.append(out);

  const stateOf = (def: AirDef, o: Sheet) => {
    const sun = (w.sunAzimDeg * Math.PI) / 180, h = Math.PI - sun + ((o.heading ?? 60) * Math.PI) / 180, quat = new THREE.Quaternion().setFromEuler(new THREE.Euler((-(o.nose ?? 0) * Math.PI) / 180, h, ((o.bank ?? 0) * Math.PI) / 180, 'YXZ'));
    return {
      id: 1, defId: def.id, alive: !o.wreck, pos: new THREE.Vector3(0, o.alt ?? 600, 0), quat, vel: new THREE.Vector3(0, 0, o.speed ?? 0).applyQuaternion(quat), stick: new THREE.Vector3(...(o.stick ?? [0, 0, 0])), angVel: new THREE.Vector3(),
      turretYaw: 0, gunPitch: 0, trackL: 0, trackR: 0, throttle: o.throttle ?? 0.7, afterburner: !!o.ab, gearDown: !!o.gear, gLoad: 1, aoa: 0.05, rpm: 0.4 + 0.6 * (o.throttle ?? 0.7), flares: def.flares, fuel: 0.62, fire: 0,
      modules: def.modules.map((m) => ({ hp: (o.hurt?.[m.type] ?? 1) * m.hp, max: m.hp })), crew: def.crew.map(() => ({ hp: 1, max: 1 })), weapons: def.weapons.map((_, i) => ({ ammo: [o.ammo?.[i] ?? 9999], reload: 0, heat: 0, shell: 0 })),
    } as unknown as VehicleState;
  };
  const sheet = async (o: Sheet) => {
    await loadMen(q.levels.textures === 'low');
    await Promise.all(o.ids.flatMap((id) => [loadAirSkin(id), ...(o.inside && CABINS.has(id) ? [loadCabin(id, q.levels.textures === 'low')] : [])]));
    const key = `${o.weather ?? 'fair@10'}|${o.climate ?? 'temperate'}`;
    if (key !== lit) {
      lit = key;
      clock.weatherPlan = weatherFrom(o.weather ?? 'fair@10', o.climate ?? 'temperate', 3);
      weatherAt(clock.weatherPlan, 0, w);
      post?.dispose();
      sky?.dispose();
      sky = new SkyView(scene, renderer, camera, clock, q);
      post = new PostFX(renderer, scene, camera, q, sky.sunDir);
    }
    const n = o.ids.length * o.views.length, cols = o.cols ?? Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols), cw = Math.floor(innerWidth / cols), ch = Math.floor(innerHeight / rows), said: string[] = [];
    renderer.setSize(cw, ch, false);
    post!.setSize(cw, ch);
    out.width = innerWidth;
    out.height = innerHeight;
    camera.aspect = cw / ch;
    camera.near = o.inside ? 0.05 : 0.25;
    thermalUniform.value = o.thermal ? 1 : 0;
    let i = 0;
    for (const id of o.ids) {
      const def = getAir(id), name = `${id}${o.wreck ?? ''}`, s = stateOf(def, o);
      let rig = rigs.get(name);
      if (!rig) {
        rigs.set(name, (rig = createRig(id)));
        scene.add(rig.root);
        if (o.wreck) rig.setWreck(o.wreck);
      }
      for (const r of rigs.values()) r.root.visible = r === rig;
      scene.traverse((x) => { const m = (x as THREE.Mesh).material; if (m && !sky!.group.getObjectById(x.id)) for (const y of Array.isArray(m) ? m : [m]) sky!.setupMaterial(y); });
      rig.setLook({ foliage: 0, decal: o.decal ?? null, paint: null });
      rig.setFirstPerson(!!o.inside);
      sky!.indoors = !!o.inside;
      for (const v of o.views) {
        const [yaw, pitch, dist, x = 0, y = 0, z = 0, fov = o.fov ?? (o.inside ? 74 : 38)] = v, ya = (yaw * Math.PI) / 180, pa = (pitch * Math.PI) / 180;
        camera.fov = fov;
        camera.updateProjectionMatrix();
        turn.copy(s.quat);
        const dir = new THREE.Vector3(Math.sin(ya) * Math.cos(pa), Math.sin(pa), Math.cos(ya) * Math.cos(pa));
        if (o.inside) {
          camera.position.set(def.cockpit[0] + x, def.cockpit[1] + y, def.cockpit[2] + z).applyQuaternion(turn).add(s.pos);
          look.copy(dir).applyQuaternion(turn).add(camera.position);
        } else {
          camera.position.copy(dir).multiplyScalar(dist).add(look.set(x, y, z)).applyQuaternion(turn).add(s.pos);
          look.set(x, y, z).applyQuaternion(turn).add(s.pos);
        }
        camera.up.copy(up.set(0, 1, 0).applyQuaternion(turn));
        camera.lookAt(look);
        camera.updateMatrixWorld();
        if (o.far) rig.enlist(true);
        for (let k = 0; k < (o.run ?? 24); k++) {
          if (k % 8 === 7) await new Promise((r) => setTimeout(r, 5));
          if (o.drop !== undefined && k === 2) s.weapons[o.drop].ammo[0]--;
          s.gearDown = !!o.gear !== (!!o.swap && k === 0);
          viewer.pos.copy(camera.position);
          if (o.far) viewer.pos.set(0, s.pos.y, o.far);
          rig.update(s, k ? 1 / 30 : 0);
          sky!.update(camera, 1 / 30);
          post!.render(1 / 30, { thermal: o.thermal ? 3 : 0, scope: 0, g: 0, hurt: 0, flash: 0, speed: 0, glass: 0 });
        }
        g2.drawImage(renderer.domElement, (i % cols) * cw, Math.floor(i / cols) * ch, cw, ch);
        i++;
      }
      let tris = 0, draws = 0, cabin = 0;
      rig.root.traverseVisible((x) => { if (x instanceof THREE.Mesh && x.material !== ghost) { const c = (x.geometry.index?.count ?? 0) / 3; tris += c; draws++; if (x.parent === rig.root.children[1]) cabin += c; } });
      said.push(`${id} ${tris} triangles in ${draws} draws${cabin ? `, cockpit ${cabin}` : ''}`);
    }
    return said.join('; ');
  };
  Object.assign(window, { bench: { sheet, renderer, scene, camera, rigs } });
}
