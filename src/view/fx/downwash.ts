import { clamp, smooth } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { clods, scrap } from './blasts.ts';
import { rand, srand } from './common.ts';
import { LIT } from './sprites.ts';
import { frame, groundOf, type FxStage } from './stage.ts';

const G = 9.81, REACH_M = 36;

export interface Wash { x: number; z: number; r: number; k: number; }

export function washOf(def: AirDef, v: VehicleState, lift: number): Wash {
  const { radius, coaxial } = def.rotor!, vx = v.vel.x, vz = v.vel.z, v2 = vx * vx + vz * vz;
  const still2 = (def.massKg * G) / (2 * 1.225 * Math.PI * radius * radius), down = Math.sqrt(Math.sqrt(v2 * v2 / 4 + still2 * still2) - v2 / 2), still = Math.sqrt(still2), late = Math.max(0, lift) / (down + still);
  const k = (down / still) * smooth(REACH_M, 3, lift) * clamp(v.rpm, 0, 1.1) ** 3 * clamp(0.35 + v.throttle * 0.9, 0.35, 1.2) * (coaxial ? 1.1 : 1);
  return { x: v.pos.x - vx * late, z: v.pos.z - vz * late, r: radius * (1 + lift / REACH_M), k };
}

export class Downwash {
  private due = 0;
  private ripple = 0;
  private whole = true;

  update(s: FxStage, dt: number, v: VehicleState, def: AirDef, lift: number, d: number) {
    const whole = def.modules.every((m, i) => m.type !== 'rotor' || (v.modules[i]?.hp ?? 1) > 0);
    if (this.whole && !whole && d < 2500) {
      const [hx, hy, hz] = def.rotor!.hub, x = v.pos.x + hx, y = v.pos.y + hy, z = v.pos.z + hz;
      scrap(s, x, y, z, 16, 34, 1.1, v.vel.x, v.vel.y + 3, v.vel.z, 0);
      scrap(s, x, y, z, 26, 20, 0.35, v.vel.x, v.vel.y + 2, v.vel.z, 0);
    }
    this.whole = whole;
    if (!whole || lift > REACH_M || d > 1800) return;
    const w = washOf(def, v, lift);
    if (w.k < 0.04) return;
    const far = d < 300 ? 1 : d < 800 ? 0.55 : 0.28, bulk = d < 300 ? 1 : d < 800 ? 1.4 : 2;
    if (s.map.surface(w.x, w.z) === 'water') {
      this.ripple += dt * (1 + w.k);
      while (this.ripple > 1) { this.ripple--; s.gd.foam(w.x + srand() * 2, w.z + srand() * 2, w.r * rand(1.3, 2.1)); }
    }
    this.due += dt * 120 * Math.min(1, w.k) * s.density * far;
    while (this.due > 1) {
      this.due--;
      const a = Math.random() * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a), roll = Math.random() < 0.3, r = w.r * (roll ? rand(1.7, 2.5) : rand(0.55, 1.35)), x = w.x + cx * r, z = w.z + cz * r, surf = s.map.surface(x, z), g = groundOf(s, surf), wet = surf === 'water';
      const loose = wet ? 0.7 : surf === 'road' || surf === 'concrete' ? 0.15 : surf === 'snow' ? 1 : Math.min(1, g.loose * g.loose * 0.85);
      if (Math.random() > loose) continue;
      const y = Math.max(s.map.height(x, z), s.map.waterLevel), out = (roll ? rand(1, 4) : rand(9, 19)) * w.k, up = (roll ? rand(2.4, 5) : rand(0.3, 1.5)) * w.k, big = (roll ? rand(5.5, 9.5) : rand(3, 6)) * bulk;
      s.sp.add(LIT, x, y + (roll ? 0.8 : 0.3), z, roll ? rand(2.4, 4.4) : rand(1.2, 2.6), 0).vel(cx * out, up, cz * out).size(big * 0.32, big, 1.7).move(roll ? 0.7 : 1.15, roll ? -0.35 : 0.25, 1, 1)
        .rgb(wet ? 0.8 : g.dust[0], wet ? 0.9 : g.dust[1], wet ? 0.97 : g.dust[2], 0.08).fade((wet ? 0.3 : 0.18 + 0.46 * loose) * Math.min(1, w.k * 1.2) * (roll ? 0.75 : 1), 0.16, 0.22).tile(roll ? 'billow' : Math.random() < 0.5 ? 'wisp' : 'wisp2').spin(srand() * 0.7);
      if (d < 90 && !wet && w.k > 0.35 && !g.hard && Math.random() < 0.2) { frame(cx, 0.22, cz); clods(s, x, y + 0.05, z, 1.5 / s.density, 9 * w.k, 0.5, 0.016, g.soil[0], g.soil[1], g.soil[2]); }
    }
  }
}
