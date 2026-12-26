import * as THREE from 'three';
import { wrapPi } from '../../core/math.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { Bodies } from './levels.ts';
import { slump, type Slump } from './slump.ts';

const _p = new THREE.Vector3(), _s1 = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0);

export class Collapse {
  slump: Slump | null = null;
  private readonly toss = { v: new THREE.Vector3(), w: new THREE.Vector3(), active: false };
  private down = false;
  private readonly hull: THREE.Object3D;
  private readonly turret: THREE.Object3D;
  private readonly gun: THREE.Object3D;
  constructor({ hull, turret, gun }: Bodies) {
    this.hull = hull;
    this.turret = turret;
    this.gun = gun;
  }
  get flying() { return this.toss.active; }
  settle(s: VehicleState, def: GroundDef, cause: string): Slump {
    const at = this.slump = slump(s, def, cause);
    at.hull.decompose(this.hull.position, this.hull.quaternion, _s1);
    this.gun.rotation.x = at.gun;
    if (!at.thrown) {
      this.turret.position.set(...def.turret.pivot).add(at.shift);
      this.turret.quaternion.setFromAxisAngle(_y, s.turretYaw).premultiply(at.turretTurn);
      return at;
    }
    const r = Math.sin(s.pos.x * 12.9 + s.pos.z * 78.2);
    this.turret.rotation.y = s.turretYaw;
    this.toss.active = true;
    this.toss.v.set(r * 3, 11 + Math.abs(r) * 5, Math.cos(r * 9) * 3);
    this.toss.w.set(r * 3, 1.5, Math.cos(r * 5) * 4);
    return at;
  }
  fly(dt: number, s: VehicleState, def: GroundDef, height?: (x: number, z: number) => number) {
    this.toss.v.y -= 9.81 * dt;
    this.turret.position.addScaledVector(this.toss.v, dt);
    this.turret.rotation.x += this.toss.w.x * dt;
    this.turret.rotation.y += this.toss.w.y * dt;
    this.turret.rotation.z += this.toss.w.z * dt;
    this.turret.getWorldPosition(_p);
    const soil = height?.(_p.x, _p.z) ?? s.pos.y, ground = soil + this.lying(def);
    if (def.glides && this.down) { const k = 1 - Math.exp(-7 * dt), r = this.turret.rotation; r.x += (-1.5 - r.x) * k; r.y += (0.3 - r.y) * k; r.z += (0.12 - r.z) * k; }
    if (_p.y < ground && this.toss.v.y < 0) {
      if (def.glides && !this.down) { this.down = true; this.turret.rotation.x = wrapPi(this.turret.rotation.x); this.turret.rotation.y = wrapPi(this.turret.rotation.y); this.turret.rotation.z = wrapPi(this.turret.rotation.z); }
      this.turret.position.y += ground - _p.y;
      this.toss.v.multiplyScalar(0.3);
      this.toss.v.y *= -0.6;
      this.toss.w.multiplyScalar(0.35);
      if (this.toss.v.length() < 0.6) {
        this.toss.active = false;
        if (!def.glides) this.turret.rotation.x = Math.round(wrapPi(this.turret.rotation.x) / Math.PI) * Math.PI + 0.18;
        if (!def.glides) this.turret.rotation.z = 0.12;
        this.turret.getWorldPosition(_p);
        this.turret.position.y += soil + this.lying(def) - _p.y;
      }
    }
  }
  private lying(def: GroundDef) {
    if (def.glides) return 1.1;
    const roof = Math.max(0.35, ...def.plates.flatMap((p) => (p.group === 'turret' ? p.verts.map((v) => v[1]) : []))), e = this.turret.matrixWorld.elements;
    return THREE.MathUtils.lerp(roof, 0.35, (e[5] + 1) / 2);
  }
  reset() {
    this.slump = null;
    this.down = false;
    this.toss.active = false;
  }
}
