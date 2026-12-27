import * as THREE from 'three';
import type { VehicleState } from '../../core/types/state.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import { groupPose } from '../../core/math.ts';
import { groundMount } from '../../core/mount.ts';
import { glow, scrap, sparks } from './blasts.ts';
import { rand, srand } from './common.ts';
import { LIT } from './sprites.ts';
import { frame, some, type FxStage } from './stage.ts';
import type { Layout } from './vehicleLayout.ts';

const REEK_S = 24;
const gunPose = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
const _p = new THREE.Vector3(), _u = new THREE.Vector3();

export class BarrelSmoke {
  private readonly reek: number[] = [];
  private wisp = 0;

  update(s: FxStage, dt: number, v: VehicleState, def: GroundDef, tubes: Layout['tubes'], d: number) {
    tubes.forEach(({ i, ends }, k) => {
      const out = v.modules[i].hp <= 0, was = this.reek[k];
      if (!out) { this.reek[k] = -1; return; }
      if (was === undefined) { this.reek[k] = 0; return; }
      if (was === 0 || d > 1200) { this.reek[k] = Math.max(0, was); return; }
      groupPose(v, groundMount(def), 'gun', gunPose);
      _u.set(0, 0, 1).applyQuaternion(gunPose.quat);
      const c = Math.max(0.3, def.weapons[0].ammo[0].shell.caliberMm / 100), left = was < 0 ? REEK_S : Math.max(0, was - dt);
      this.reek[k] = left;
      if (was < 0) for (const e of ends) {
        const p = _p.set(...e).applyQuaternion(gunPose.quat).add(gunPose.pos), x = p.x, y = p.y, z = p.z;
        glow(s, x, y, z, 1.5 * c, 7, 0.08, 1, 0.7, 0.4);
        frame(_u.x, _u.y + 0.2, _u.z);
        sparks(s, x, y, z, (40 * c) / ends.length, 26, 0.9, 0.9, 0.012);
        scrap(s, x, y, z, some((7 * c) / ends.length), 9, 0.1 * c, v.vel.x, 1.5, v.vel.z, 0.6);
        for (let n = some((12 * c * s.density) / ends.length); n > 0; n--) s.sp.add(LIT, x + srand() * 0.1, y + srand() * 0.1, z + srand() * 0.1, rand(1, 2.6), 1).vel(_u.x * rand(1, 7) + srand() * 2, _u.y * 4 + srand() * 1.5 + 0.5, _u.z * rand(1, 7) + srand() * 2).size(0.16 * c, rand(0.8, 1.5) * c, 2.4).move(3, 0.4, 1, 0.6).rgb(0.16, 0.15, 0.145).fade(0.7, 0.02, 0.2).tile(n & 1 ? 'billow' : 'wisp').spin(srand());
      }
      const q = left / REEK_S;
      this.wisp += dt * (2 + 9 * q * q) * s.density * (d > 200 ? 0.5 : 1);
      while (this.wisp > 1) {
        this.wisp--;
        const e = ends[Math.floor(Math.random() * ends.length)], p = _p.set(e[0] + srand() * 0.03, e[1] + srand() * 0.03, e[2] - 0.05).applyQuaternion(gunPose.quat).add(gunPose.pos), t = 0.2 + 0.16 * (1 - q);
        s.sp.add(LIT, p.x, p.y, p.z, rand(1.8, 3.6), 0).vel(v.vel.x * 0.9 + _u.x * 0.25, 0.35 + _u.y * 0.2, v.vel.z * 0.9 + _u.z * 0.25).size(0.05 * c + 0.03, rand(0.35, 0.75), 1.5).move(1.1, 0.5, 1, 0.7).rgb(t, t * 0.98, t * 0.95).fade(0.16 + 0.42 * q, 0.1, 0.25).tile(Math.random() < 0.5 ? 'wisp' : 'wisp2').spin(srand() * 0.6);
      }
    });
  }
}
