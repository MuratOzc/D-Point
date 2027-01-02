import * as THREE from 'three';
import { clamp, wrapPi } from '../../../core/math.ts';
import type { VehicleDef } from '../../../core/types/vehicles.ts';
import type { VehicleLook, VehicleState } from '../../../core/types/state.ts';
import { air } from '../../env/air.ts';
import type { VehicleModel } from '../kit.ts';
import { DECALS, type DecalInfo } from '../../../content/looks.ts';
import { clearings, grow, type Growth } from './bush.ts';
import { decalMaterial, patches } from './decal.ts';
import { leafMaterial, leafShadow, type LeafUniforms, leafUniforms, loadLeaves } from './leaves.ts';

interface Mount { def: VehicleDef; model: VehicleModel; hull: THREE.Object3D; turret: THREE.Object3D; gun: THREE.Object3D; }
interface Bush { u: LeafUniforms; turret: boolean; lagV: THREE.Vector3; twistV: number; }
const grown = new Map<string, Growth>();
const _a = new THREE.Vector3(), _q = new THREE.Quaternion(), _y = new THREE.Vector3(0, 1, 0), _z = new THREE.Vector3();
const STIFF = 70, LOOSE = 7.5, FIRE_S = 7;

export class Dressing {
  private readonly to: Mount;
  private readonly own: { obj: THREE.Mesh; mats: THREE.Material[] }[] = [];
  private readonly ink: THREE.MeshStandardMaterial[] = [];
  private bushes: Bush[] = [];
  private key = '0|';
  private burn = 0;
  private dead = false;
  private time = Math.random() * 60;
  private stir = 0;
  private seen = false;
  private readonly vel = new THREE.Vector3();
  private readonly jerk = new THREE.Vector3();
  private yaw = 0;
  private turn = 0;
  private aim = 0;
  private aimV = 0;

  constructor(to: Mount) { this.to = to; }

  set(look: VehicleLook | undefined, force = false) {
    const key = `${look?.foliage ?? 0}|${look?.decal ?? ''}`;
    if (key === this.key && !force) return false;
    this.key = key;
    this.clear();
    if (look?.decal) this.paint(look.decal);
    if (look?.foliage) this.plant(look.foliage, !!look.decal);
    return true;
  }
  private art(faces?: DecalInfo['faces']) { const { def, model } = this.to; return patches(def, (g) => model.groups.get(g)?.get('paint'), faces); }
  private paint(id: string) {
    const { def, model } = this.to, mats = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    for (const p of this.art(DECALS.find((d) => d.id === id)?.faces)) {
      const into = this.to[p.group], base = into.children.find((o): o is THREE.Mesh => o instanceof THREE.Mesh && o.geometry === model.groups.get(p.group)!.get('paint'));
      if (!base) continue;
      const under = base.material as THREE.Material, m = mats.get(under) ?? decalMaterial(def, under, id), mesh = new THREE.Mesh(p.geo, m);
      mats.set(under, m);
      mesh.receiveShadow = mesh.userData.look = mesh.userData.art = true;
      mesh.renderOrder = 1;
      into.add(mesh);
      this.own.push({ obj: mesh, mats: [m] });
    }
    this.ink.push(...mats.values());
  }
  private plant(level: 1 | 2 | 3, art: boolean) {
    const { def } = this.to;
    if (def.kind !== 'ground') return;
    loadLeaves().catch(() => {});
    const key = `${def.id}|${level}|${art}`;
    let g = grown.get(key);
    if (!g) grown.set(key, g = grow(def, level, art ? clearings(this.art(), level) : []));
    for (const on of ['hull', 'turret'] as const) {
      const geo = g[on];
      if (!geo) continue;
      const u = leafUniforms(), m = leafMaterial(u), shade = leafShadow(u), mesh = new THREE.Mesh(geo, m);
      mesh.castShadow = mesh.receiveShadow = mesh.userData.look = true;
      mesh.customDepthMaterial = shade;
      this.to[on].add(mesh);
      this.own.push({ obj: mesh, mats: [m, shade] });
      this.bushes.push({ u, turret: on === 'turret', lagV: new THREE.Vector3(), twistV: 0 });
    }
  }
  update(s: VehicleState, dt: number) {
    if (!this.bushes.length) return;
    if (!this.seen) {
      this.seen = true;
      this.vel.copy(s.vel);
      this.yaw = this.heading(s);
      this.aim = s.turretYaw;
      if (!s.alive) this.burn = 1;
    }
    if (dt > 0) {
      const k = Math.min(dt, 0.05), yaw = this.heading(s), turn = wrapPi(yaw - this.yaw) / dt, aimV = wrapPi(s.turretYaw - this.aim) / dt;
      this.jerk.copy(s.vel).sub(this.vel).divideScalar(dt).clampLength(0, 14).applyQuaternion(_q.copy(s.quat).invert());
      _z.copy(s.vel).applyQuaternion(_q);
      const spin = clamp((turn - this.turn) / dt, -9, 9), aimA = clamp((aimV - this.aimV) / dt, -9, 9);
      for (const b of this.bushes) {
        _a.copy(this.jerk).addScaledVector(_z, 0.55);
        if (b.turret) _a.applyAxisAngle(_y, -s.turretYaw);
        const lag = b.u.uLag.value;
        b.lagV.addScaledVector(lag, -STIFF * k).addScaledVector(b.lagV, -LOOSE * k).addScaledVector(_a, -0.85 * k);
        lag.addScaledVector(b.lagV, k).clampLength(0, 0.3);
        b.twistV += (-STIFF * b.u.uTwist.value - LOOSE * b.twistV - (spin + (b.turret ? aimA : 0)) * 1.1 - (turn + (b.turret ? aimV : 0)) * 1.4) * k;
        b.u.uTwist.value = clamp(b.u.uTwist.value + b.twistV * k, -0.16, 0.16);
      }
      this.vel.copy(s.vel);
      this.yaw = yaw;
      this.turn = turn;
      this.aim = s.turretYaw;
      this.aimV = aimV;
      if (this.dead || s.fire > 0) this.burn = Math.min(1, this.burn + dt / (this.dead ? FIRE_S * 0.5 : FIRE_S));
      this.stir = Math.max(0, this.stir - dt * 1.3);
    }
    const rush = Math.min(1, s.vel.length() / 14);
    this.rustle(dt, Math.max(this.stir, rush * 0.55));
  }
  rustle(dt: number, stir = 0) {
    this.time += dt;
    for (const b of this.bushes) {
      const { u } = b, node = b.turret ? this.to.turret : this.to.hull;
      u.uT.value = this.time;
      u.uStir.value = stir;
      u.uBurn.value = this.burn;
      u.uWind.value.set(air.wind.x, 0, air.wind.y).clampLength(0, 9).multiplyScalar(0.3).applyQuaternion(node.getWorldQuaternion(_q).invert());
    }
  }
  private heading(s: VehicleState) { _z.set(0, 0, 1).applyQuaternion(s.quat); return Math.atan2(_z.x, _z.z); }
  recoil(kick: number) {
    this.stir = Math.max(this.stir, kick);
    for (const b of this.bushes) b.lagV.z += 2.6 * kick;
  }
  wreck() {
    this.dead = true;
    for (const m of this.ink) (m.userData.uniforms as { burnt: { value: number } }).burnt.value = 1;
  }
  recede(far: boolean) { for (const m of this.ink) m.polygonOffsetUnits = far ? -90 : -4; }
  clear() {
    for (const o of this.own) { o.obj.removeFromParent(); for (const m of o.mats) m.dispose(); }
    this.own.length = this.ink.length = 0;
    this.bushes = [];
  }
  reset(look: VehicleLook | undefined) {
    const wasDead = this.dead;
    this.dead = false;
    this.burn = 0;
    this.seen = false;
    this.stir = 0;
    for (const m of this.ink) (m.userData.uniforms as { burnt: { value: number } }).burnt.value = 0;
    this.set(look, wasDead);
  }
}
