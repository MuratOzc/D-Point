import { clamp, damp } from '../../core/math.ts';
import type { HudFrame } from './frame.ts';
import { C } from '../../view/colours.ts';
import type { Pen } from './pen.ts';
import { activeWeapon } from './reticle.ts';

export class ChaseSight {
  private settled = 0;
  private spread = 8;
  draw(p: Pen, f: HudFrame) {
    const v = f.vehicle, a = v && f.def ? activeWeapon(v, f.def) : null;
    if (!v || !a) return;
    const { k, c } = p, ax = f.aim.x, ay = f.aim.y, bx = f.bore.x, by = f.bore.y;
    const dx = bx - ax, dy = by - ay, d = f.bore.visible ? Math.hypot(dx, dy) : 1e4, on = d < 9 * k;
    this.settled = damp(this.settled, on ? 1 : 0, on ? 10 : 18, f.dt);
    const t = this.settled, R = (24 - 6 * t) * k, open = 0.62 * (1 - t) + 0.16;

    const col = p.mark, rim = col === C.etch ? C.rim : C.halo;
    c.beginPath();
    for (let q = 0; q < 4; q++) { const m = q * (Math.PI / 2) + Math.PI / 4, half = Math.PI / 4 - open / 2; c.moveTo(ax + Math.cos(m - half) * R, ay + Math.sin(m - half) * R); c.arc(ax, ay, R, m - half, m + half); }
    p.ink(col, 1.6, 2.2);
    c.beginPath();
    c.arc(ax, ay, 1.3 * k, 0, 7);
    c.fillStyle = col;
    c.fill();

    if (!f.bore.visible) {
      const e = f.camera.matrixWorld.elements, g = v.quat, hx = 2 * (g.x * g.z + g.w * g.y), hz = 1 - 2 * (g.x * g.x + g.y * g.y);
      const gun = Math.atan2(hx, hz) + v.turretYaw, look = Math.atan2(-e[8], -e[10]), diff = Math.atan2(Math.sin(gun - look), Math.cos(gun - look)), side = diff > 0 ? -1 : 1;
      const x = ax + side * 52 * k;
      c.beginPath();
      c.moveTo(x - side * 6 * k, ay - 7 * k);
      c.lineTo(x + side * 3 * k, ay);
      c.lineTo(x - side * 6 * k, ay + 7 * k);
      p.ink(col, 2, 2);
      p.text(`${Math.round((Math.abs(diff) * 180) / Math.PI)}°`, x + side * 12 * k, ay + 5 * k, 14, col, -side);
      return;
    }
    if (d > R + 20 * k) {
      const ux = dx / d, uy = dy / d;
      c.setLineDash([3 * k, 5 * k]);
      p.line(ax + ux * (R + 5 * k), ay + uy * (R + 5 * k), bx - ux * 14 * k, by - uy * 14 * k, col, 1.2, 1.5);
      c.setLineDash([]);
    }
    this.spread = damp(this.spread, clamp(v.spread * f.pxPerMrad, 5 * k, 90 * k), 14, f.dt);
    const s = Math.max(this.spread, 8 * k), arm = 6 * k;
    c.beginPath();
    c.moveTo(bx - s - arm, by); c.lineTo(bx - s, by);
    c.moveTo(bx + s, by); c.lineTo(bx + s + arm, by);
    c.moveTo(bx, by + s); c.lineTo(bx, by + s + arm);
    p.ink(col, 2, 2.2);
    c.beginPath();
    c.arc(bx, by, 2.4 * k, 0, 7);
    c.fillStyle = rim;
    c.fill();
    c.beginPath();
    c.arc(bx, by, 1.7 * k, 0, 7);
    c.fillStyle = col;
    c.fill();

    const reloading = a.s.reload > 0 && a.s.reloadTotal > 0.8, rr = 36 * k;
    if (reloading) {
      const q = clamp(1 - a.s.reload / a.s.reloadTotal, 0, 1);
      p.arc(bx, by, rr, -Math.PI / 2, Math.PI * 1.5, 'rgba(240,234,219,.2)', 2, 0);
      p.arc(bx, by, rr, -Math.PI / 2, -Math.PI / 2 + q * Math.PI * 2, C.paper, 2.4, 2);
    }
    if (v.rangeM !== null) p.text(`${Math.round(v.rangeM)} m`, bx + (reloading ? 44 : 30) * k, by + 5 * k, 15, C.paper);
    if (f.lead) {
      p.arc(f.lead.x, f.lead.y, 12 * k, 0, 7, C.signal, 2);
      p.line(bx, by, f.lead.x, f.lead.y, 'rgba(234,217,78,.5)', 1, 0);
    }
  }
}
