import * as THREE from 'three';
import type { VehicleState } from '../../core/types/state.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import { getModel } from '../vehicles/index.ts';
import { explosion, fuelBall, glow, scrap } from './blasts.ts';
import { rand, srand } from './common.ts';
import { Downwash } from './downwash.ts';
import { newTrail, type Trail, type TrailStyle } from './ribbons.ts';
import { LIT } from './sprites.ts';
import { groundOf, some, type FxStage } from './stage.ts';
import type { VehicleFire } from './vehicleFire.ts';
import { health, layoutOf, put, type Layout } from './vehicleLayout.ts';

const SMOKE_BLACK: TrailStyle = { width: 0.5, grow: 5.5, rate: 0.55, life: 6.5, r: 0.045, g: 0.042, b: 0.04, alpha: 0.85, heat: 0, step: 7 };
const SMOKE_GREY: TrailStyle = { width: 0.35, grow: 4, rate: 0.5, life: 5, r: 0.3, g: 0.295, b: 0.29, alpha: 0.5, heat: 0, step: 8 };
const FUEL: TrailStyle = { width: 0.16, grow: 2.6, rate: 0.5, life: 4, r: 0.86, g: 0.88, b: 0.9, alpha: 0.5, heat: 0, step: 8 };
const FLAME: TrailStyle = { width: 0.55, grow: 1.2, rate: 3, life: 0.4, r: 0.05, g: 0.04, b: 0.03, alpha: 0.95, heat: 1.35, step: 3 };
const VAPOUR: TrailStyle = { width: 0.05, grow: 0.42, rate: 1.4, life: 1.3, r: 0.95, g: 0.97, b: 1, alpha: 0.7, heat: 0, step: 5 };
const CONTRAIL: TrailStyle = { width: 0.8, grow: 11, rate: 0.32, life: 34, r: 0.95, g: 0.97, b: 1, alpha: 0.9, heat: 0, step: 45 };
const _f = new THREE.Vector3(), _u = new THREE.Vector3();

export function jets(s: FxStage, v: VehicleState, L: Layout, d: number, fx: number, fy: number, fz: number) {
  const sp = s.sp;
  for (const n of L.nozzles) {
    const p = put(v, n), x = p.x, y = p.y, z = p.z;
    if (v.afterburner) {
      const fl = 0.92 + 0.08 * Math.sin(s.time * 91 + n[0]);
      sp.burnerNow(x, y, z, -fx, -fy, -fz, 6.2 * fl, 0.53, 3.4, 1.35, 0.42, 1.25 * fl, 6);
      sp.glowNow(x - fx * 0.8, y - fy * 0.8, z - fz * 0.8, 2.3, 1, 0.5, 0.2, 1.4 * fl, 2.2);
      sp.glowNow(x, y, z, 0.65, 1, 0.72, 0.45, 9 * fl, 1);
      if (d < 400) s.li.flash(x - fx * 3, y - fy * 3, z - fz * 3, 170, 22, 14, s.cam, 1, 0.55, 0.25, v.id + 1);
    } else if (v.throttle > 0.4) sp.glowNow(x, y, z, 0.42, 1, 0.42, 0.16, 0.9 * v.throttle, 0.8);
    if (d < 420) s.ds.haze(x, y, z, -fx, -fy, -fz, v.afterburner ? 9 : 5, v.afterburner ? 1.5 : 0.95, v.afterburner ? 2.2 : 1.1);
  }
}
function crash(s: FxStage, v: VehicleState, def: AirDef, gy: number) {
  const x = v.pos.x, z = v.pos.z;
  if (gy <= s.map.waterLevel) { explosion(s, x, gy, z, 30, 'water'); return; }
  fuelBall(s, x, gy + 1, z, 4.5 + Math.sqrt(def.massKg) * 0.05, v.vel.x * 0.12, 2, v.vel.z * 0.12);
  explosion(s, x, gy, z, 12, s.map.surface(x, z));
  scrap(s, x, gy + 0.5, z, 34, 24, 0.5, v.vel.x * 0.3, 4, v.vel.z * 0.3, 0.7);
  glow(s, x, gy + 3, z, 26, 2, 0.3);
}

export class AircraftFx {
  crashed = false;
  private touched: boolean;
  private flaps = false;
  private exhaust = 0;
  private wash = 0;
  private readonly vapour: Trail[] = [newTrail(), newTrail()];
  private readonly contrail: Trail[] = [newTrail(), newTrail(), newTrail(), newTrail()];
  private readonly hurt = newTrail();
  private readonly leak = newTrail();
  private readonly burn = newTrail();
  private readonly rotor = new Downwash();

  constructor(gearDown: boolean) { this.touched = gearDown; }

  update(s: FxStage, dt: number, v: VehicleState, def: AirDef, d: number, dead: number, fire: VehicleFire) {
    const L = layoutOf(def), sp = s.sp, rb = s.rb, speed = v.vel.length();
    _f.set(0, 0, 1).applyQuaternion(v.quat);
    const fx = _f.x, fy = _f.y, fz = _f.z, gy = Math.max(s.map.height(v.pos.x, v.pos.z), s.map.waterLevel), alt = v.pos.y - gy, eng = health(v, L.engineIdx), fuel = health(v, L.fuelIdx), falling = !v.alive && alt > 3 && !this.crashed;
    if (this.flaps && v.flaps === undefined && d < 1500) for (const n of getModel(def.id).nodes ?? []) if (n.name === 'flap') {
      const p = put(v, n.pivot), x = p.x, y = p.y, z = p.z;
      scrap(s, x, y, z, 7, 7, 0.55, v.vel.x * 0.85, v.vel.y * 0.85, v.vel.z * 0.85, 0);
    }
    this.flaps = v.flaps !== undefined;
    if (!v.alive && !this.crashed && alt <= 3) {
      this.crashed = true;
      if (dead < 3 || falling) crash(s, v, def, gy);
    }
    if (this.crashed) {
      rb.end(this.burn); rb.end(this.hurt); rb.end(this.leak);
      for (const t of this.vapour) rb.end(t);
      for (const t of this.contrail) rb.end(t);
      const vig = 1 - dead / 70;
      if (vig > 0 && gy > s.map.waterLevel) fire.pool(s, dt, v.pos.x, gy, v.pos.z, vig, d, v.id);
      return;
    }
    if (v.fire > 0 || falling) {
      const p = put(v, L.engine), x = p.x, y = p.y, z = p.z;
      rb.extend(this.burn, x, y, z, FLAME);
      rb.extend(this.hurt, x, y, z, SMOKE_BLACK);
      rb.end(this.leak);
      fire.torch(s, dt, v, x, y, z, speed, d);
    } else {
      rb.end(this.burn);
      if (eng < 0.6) { const p = put(v, L.engine); rb.extend(this.hurt, p.x, p.y, p.z, eng < 0.25 ? SMOKE_BLACK : SMOKE_GREY, 1.15 - eng); } else rb.end(this.hurt);
      if (fuel < 0.7) { const p = put(v, L.fuel); rb.extend(this.leak, p.x, p.y, p.z, FUEL, 1.2 - fuel); } else rb.end(this.leak);
    }
    if (!v.alive) return;

    const prop = def.thrust.prop, high = Math.min(1, Math.max(0, (v.pos.y - 3300) / 900)), vap = speed > 70 ? Math.min(1, Math.max(0, v.gLoad - (prop ? 4.6 : 5.2)) / 2.5) * (1 + 0.3 * s.wet) : 0;
    for (let i = 0; i < 2; i++) {
      if (vap > 0.05 && d < 3000) { const p = put(v, L.tips[i]); rb.extend(this.vapour[i], p.x, p.y, p.z, VAPOUR, vap); } else rb.end(this.vapour[i]);
    }
    for (let i = 0; i < L.contrail.length; i++) {
      if (high > 0.02 && v.throttle > 0.3) { const p = put(v, L.contrail[i]); rb.extend(this.contrail[i], p.x, p.y, p.z, CONTRAIL, high); } else rb.end(this.contrail[i]);
    }
    if (vap > 0.35 && !prop && d < 900) for (let i = 0; i < 6; i++) {
      const p = put(v, L.tips[0]);
      _u.set(1, 0, 0).applyQuaternion(v.quat).multiplyScalar(-def.wingSpan * (0.17 + i * 0.13));
      sp.puffNow(i & 1 ? 'wisp' : 'wisp2', s.time * 23 + i * 3, p.x + _u.x - fx * srand() * 0.4, p.y + _u.y + 0.45, p.z + _u.z - fz * srand() * 0.4, def.wingSpan * 0.15, i * 2 + s.time * 7, 0.95, 0.97, 1, (vap - 0.3) * 0.8, 0.8);
    }
    if (!prop && d < 6000) jets(s, v, L, d, fx, fy, fz);
    if (prop && d < 900 && v.throttle > 1) {
      this.exhaust += dt * 9 * s.density;
      while (this.exhaust > 1) {
        this.exhaust--;
        const p = put(v, L.engine);
        sp.add(LIT, p.x + srand() * 0.5, p.y, p.z + srand() * 0.5, 0.7, 0).vel(v.vel.x * 0.4, v.vel.y * 0.4, v.vel.z * 0.4).size(0.15, 0.8).move(2.5, 0, 1).rgb(0.08, 0.08, 0.08).fade(0.22, 0.05, 0.2).tile('wisp');
      }
    }
    if (def.rotor) {
      this.rotor.update(s, dt, v, def, alt - def.gearHeight, d);
      if (d < 420 && v.rpm > 0.3) for (const e of def.engines) { const p = put(v, e); s.ds.haze(p.x, p.y, p.z, -fx * 0.8, 0.35, -fz * 0.8, 2.4, 0.5, 0.9); }
    } else if (alt < 14 && d < 900 && (v.throttle > 0.3 || speed > 45)) {
      const surf = s.map.surface(v.pos.x, v.pos.z), g = groundOf(s, surf), str = (1 - alt / 14) * (prop ? 0.7 + v.throttle * 0.5 : 0.5 + v.throttle);
      this.wash += dt * 15 * str * (surf === 'water' ? 1 : Math.min(1, g.loose)) * s.density * (surf === 'road' || surf === 'concrete' ? 0.25 : 1);
      while (this.wash > 1) {
        this.wash--;
        const b = rand(3, 13), x = v.pos.x - fx * b + srand() * def.wingSpan * 0.32, z = v.pos.z - fz * b + srand() * def.wingSpan * 0.32;
        sp.add(LIT, x, Math.max(s.map.height(x, z), s.map.waterLevel) + 0.4, z, rand(1.4, 3.4), 0).vel(-fx * rand(4, 14) + srand() * 4, rand(0.6, 3), -fz * rand(4, 14) + srand() * 4).size(0.9, rand(2.6, 5), 2).move(1.8, 0.1, 1, 0.8).rgb(g.dust[0], g.dust[1], g.dust[2], 0.1).fade(0.36 * Math.min(1, str), 0.08, 0.15).tile(Math.random() < 0.5 ? 'wisp' : 'wisp2').spin(srand() * 0.6);
      }
    }
    if (v.gearDown && alt < def.gearHeight + 0.35 && speed > 38 && !this.touched) {
      this.touched = true;
      for (let i = some(16 * s.density); i > 0; i--) sp.add(LIT, v.pos.x + srand() * 2.4, gy + 0.3, v.pos.z + srand() * 2.4, rand(0.8, 2), 1).vel(v.vel.x * 0.25, rand(0.5, 2), v.vel.z * 0.25).size(0.4, rand(1.2, 2.4), 2).move(2, 0.3, 1).rgb(0.62, 0.62, 0.64).fade(0.55, 0.04, 0.2).tile('wisp').spin(srand());
    } else if (alt > def.gearHeight + 4) this.touched = false;
  }
}
