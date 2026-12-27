import { clamp, damp } from '../../core/math.ts';
import type { HudFrame } from './frame.ts';
import { C } from '../../view/colours.ts';
import { T, type Pen } from './pen.ts';
import { activeWeapon } from './reticle.ts';

/** The one cross of the display: four arms and a point. `open` is where the arms begin. */
export function cross(p: Pen, x: number, y: number, open: number): void {
  const { k } = p, arm = 8 * k;
  p.path.start();
  for (const [ux, uy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { p.path.move(x + ux * open, y + uy * open); p.path.to(x + ux * (open + arm), y + uy * (open + arm)); }
  p.path.stroke(HALO, 3.6 * k);
  p.path.stroke(C.paper, 1.5 * k);
  p.path.start();
  p.path.bow(x, y, 1.7 * k, 0, 7);
  p.path.stroke(HALO, 1.8 * k);
  p.path.fill(C.paper);
}
const HALO = 'rgba(14,17,19,.85)', RING = 29;

export class ChaseSight {
  private settled = 0;
  private spread = 8;
  draw(p: Pen, f: HudFrame) {
    const v = f.vehicle, a = v && f.def ? activeWeapon(v, f.def) : null;
    if (!v || !a) return;
    const { k } = p, ax = f.aim.x, ay = f.aim.y, bx = f.bore.x, by = f.bore.y, dx = bx - ax, dy = by - ay, d = f.bore.visible ? Math.hypot(dx, dy) : 1e4, on = d < 9 * k;
    this.settled = damp(this.settled, on ? 1 : 0, on ? 10 : 18, f.dt);
    if (this.settled < 0.97) {
      p.c.globalAlpha = 1 - this.settled;
      p.arc(ax, ay, 6 * k, 0, 7, C.paper, 1.6, 2);
      p.c.globalAlpha = 1;
    }
    if (!f.bore.visible) {
      const e = f.camera.matrixWorld.elements, g = v.quat, hx = 2 * (g.x * g.z + g.w * g.y), hz = 1 - 2 * (g.x * g.x + g.y * g.y);
      const gun = Math.atan2(hx, hz) + v.turretYaw, look = Math.atan2(-e[8], -e[10]), diff = Math.atan2(Math.sin(gun - look), Math.cos(gun - look)), side = diff > 0 ? -1 : 1, x = ax + side * 44 * k;
      p.path.start();
      p.path.move(x - side * 6 * k, ay - 7 * k); p.path.to(x + side * 3 * k, ay); p.path.to(x - side * 6 * k, ay + 7 * k);
      p.ink(C.paper, 2, 2);
      p.text(`${Math.round((Math.abs(diff) * 180) / Math.PI)}°`, x + side * 12 * k, ay + 6 * k, T.t6, C.paper, -side);
      return;
    }
    if (d > 40 * k) {
      const ux = dx / d, uy = dy / d;
      p.path.start();
      p.path.dashes(ax + ux * 11 * k, ay + uy * 11 * k, bx - ux * 26 * k, by - uy * 26 * k, 3 * k, 6 * k);
      p.ink(C.paper, 1.2, 1.4);
    }
    this.spread = damp(this.spread, clamp(v.spread * f.pxPerMrad, 5 * k, 90 * k), 14, f.dt);
    cross(p, bx, by, Math.max(this.spread, 14.6 * k));
    const reloading = a.s.reload > 0 && a.s.reloadTotal > 0.8, wide = RING * k;
    if (reloading) {
      const q = clamp(1 - a.s.reload / a.s.reloadTotal, 0, 1);
      p.arc(bx, by, wide, 0, 7, 'rgba(14,17,19,.45)', 3.4, 0);
      p.arc(bx, by, wide, -Math.PI / 2, -Math.PI / 2 + q * Math.PI * 2, C.paper, 2.1, 0);
      if (a.s.reload > 0.1) p.text(a.s.reload < 9.95 ? a.s.reload.toFixed(1) : String(Math.ceil(a.s.reload)), bx + 45 * k, by + 7 * k, T.t5, C.paper, -1, 'head');
    }
    if (v.rangeM !== null) p.text(`${Math.round(v.rangeM)} m`, bx - 45 * k, by + 6 * k, T.t6, C.paper, 1);
    if (f.lead) {
      p.arc(f.lead.x, f.lead.y, 12 * k, 0, 7, C.signal, 2);
      p.line(bx, by, f.lead.x, f.lead.y, 'rgba(234,217,78,.5)', 1, 0);
    }
  }
}
