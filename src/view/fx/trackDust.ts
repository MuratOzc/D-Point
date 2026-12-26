import type { VehicleState } from '../../core/types/state.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import { clods } from './blasts.ts';
import { rand, srand } from './common.ts';
import { LIT } from './sprites.ts';
import { frame, groundOf, type FxStage } from './stage.ts';

const SUNLIT = [0.8, 0.74, 0.64];

export class TrackDust {
  private readonly dust = [0, 0];
  private readonly lx = [0, 0];
  private readonly lz = [0, 0];
  private readonly rx = [0, 0];
  private readonly rz = [0, 0];
  private readonly run = [false, false];
  private readonly roll = [0, 0];

  update(s: FxStage, dt: number, v: VehicleState, def: GroundDef, d: number, fx: number, fy: number, fz: number, lx: number, lz: number) {
    if (!v.grounded || d > 3000) { this.run[0] = this.run[1] = false; return; }
    const surf = s.map.surface(v.pos.x, v.pos.z, v.pos.y + 1), g = groundOf(s, surf), sp = s.sp, half = def.running.contactLength * 0.5, tw = def.running.trackWidth * 0.5, inWater = v.pos.y < s.map.waterLevel - 0.15;
    // Far dust leaves `density` out: low quality must show a driving tank as well as ultra does.
    const near = d < 250, rate = near ? s.density : d < 900 ? 0.5 : 0.32, bulk = near ? 1 : d < 900 ? 2.2 : 3.4, [r, gr, b] = near ? g.dust : (g.dust.map((c, i) => c + (SUNLIT[i] - c) * 0.6) as [number, number, number]);
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 1 : -1, tv = i === 0 ? v.trackL : v.trackR, av = Math.abs(tv), ox = lx * side * def.running.gauge * 0.5, oz = lz * side * def.running.gauge * 0.5, back = tv >= 0 ? -1 : 1;
      if (av > 0.8) {
        this.dust[i] += dt * Math.min(17, av * 1.6) * Math.min(1, g.loose + (inWater ? 1 : 0)) * rate;
        while (this.dust[i] > 1) {
          this.dust[i]--;
          const a = Math.random() < 0.72 ? half * back * rand(0.85, 1.15) : rand(-half, half), x = v.pos.x + ox + fx * a + srand() * tw, z = v.pos.z + oz + fz * a + srand() * tw, y = s.map.height(x, z, v.pos.y + 1), k = Math.min(1, av / 14);
          if (inWater) {
            sp.add(LIT, x, s.map.waterLevel + 0.2, z, rand(0.5, 1), 0).vel(-fx * tv * 0.3 + srand(), rand(1.5, 3.5), -fz * tv * 0.3 + srand()).size(0.25, 0.8).move(1, -8).rgb(0.75, 0.8, 0.82).fade(0.6, 0.05, 0.3).tile('splash').along(0, 1, 0, 1.2);
            continue;
          }
          sp.add(LIT, x, y + 0.2, z, rand(1.6, 4.6) * (0.6 + 0.7 * k) * Math.sqrt(bulk) * (near ? 1 : 1.25), 0).vel(fx * tv * 0.22 + srand() * 0.8 + ox * 0.5, rand(0.3, 1.5) * (0.4 + k), fz * tv * 0.22 + srand() * 0.8 + oz * 0.5).size((0.45 + 0.45 * k) * bulk, (1.3 + 2.6 * k) * rand(0.7, 1.25) * bulk, 2).move(1.5, 0.12, 1, 0.5)
            .rgb(r, gr, b, 0.1).fade((0.2 + 0.5 * k) * Math.min(1, g.loose * (near ? 1.1 : 1.6)), 0.1, 0.18).tile(Math.random() < 0.3 * k * g.loose ? 'billow2' : Math.random() < 0.5 ? 'wisp' : 'wisp2').spin(srand() * 0.5);
          if (d < 90 && (s.wet > 0.4 ? av > 2.5 : av > 5 && Math.random() < 0.3)) {
            frame(fx * back * 0.8, 0.7 - fy, fz * back * 0.8);
            clods(s, x, y + 0.15, z, (1 + 2 * s.wet) / s.density, 2 + av * 0.4, 0.5, 0.035 + 0.015 * s.wet, g.soil[0], g.soil[1], g.soil[2]);
          }
        }
      }
      if (d < 1300 && !inWater) {
        const cx = v.pos.x + ox, cz = v.pos.z + oz, w = tw * 1.04, ax = cx + lx * w, az = cz + lz * w, bx = cx - lx * w, bz = cz - lz * w;
        if (!this.run[i]) { this.run[i] = true; this.lx[i] = ax; this.lz[i] = az; this.rx[i] = bx; this.rz[i] = bz; }
        const step = Math.hypot((ax + bx - this.lx[i] - this.rx[i]) / 2, (az + bz - this.lz[i] - this.rz[i]) / 2);
        if (step > 6) this.run[i] = false;
        else if (step > (d < 120 ? 0.8 : d < 500 ? 1.7 : 5)) {
          const v0 = this.roll[i], v1 = v0 + step;
          s.gd.track(v.pos.y, this.lx[i], this.lz[i], this.rx[i], this.rz[i], ax, az, bx, bz, v0, v1, Math.min(0.95, 0.4 + g.loose * 0.5) * (def.wheeled ? 0.7 : 1) * (1 + 0.2 * s.wet), g.soil);
          this.roll[i] = v1 % 628; this.lx[i] = ax; this.lz[i] = az; this.rx[i] = bx; this.rz[i] = bz;
        }
      }
    }
  }
}
