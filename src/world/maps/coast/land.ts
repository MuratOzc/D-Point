import { clamp, hyp, lerp, smooth, type Pt } from '../../terrain/grid.ts';
import type { Plan } from '../../design/plan.ts';
import type { Terrain } from '../../terrain/relief.ts';
import { D_Y, QUAY_Y, RAVINE, rise, ROWS, RUNWAY, TUNNEL, VIADUCT, type Layout } from './layout.ts';

export const TAG = { quay: 1, town: 2, terrace: 3, abbey: 4, sand: 5 } as const;
const ISLES = [[-6900, -3300, 1150, 330], [-5700, -4700, 620, 150], [-5600, 4300, 760, 190], [-10800, 1700, 1700, 430], [-9200, 5900, 900, 210]] as const;
const STACKS = [[-1412, -968, 17, 34], [-1452, -905, 11, 21], [-1392, -842, 9, 13], [-1384, 962, 14, 22], [-1408, 905, 8, 12], [-1010, -662, 8, 9]] as const;
const smax = (a: number, b: number, k: number) => { const h = clamp(0.5 + (0.5 * (a - b)) / k, 0, 1); return b + (a - b) * h + k * h * (1 - h); };

export class Land {
  private readonly L: Layout;
  private readonly plan: Plan;
  constructor(plan: Plan, L: Layout) {
    this.L = L;
    this.plan = plan;
  }
  private strip(x: number, z: number) { return (1 - smooth(270, 640, Math.abs(x - RUNWAY.x))) * (1 - smooth(1040, 2900, Math.abs(Math.abs(z) - RUNWAY.z))); }
  relief(x: number, z: number) {
    const L = this.L, n = L.n, d = L.natural(x, z), az = Math.abs(z);
    if (d < -60) return this.bed(x, z, d);
    const near = 1 - smooth(1500, 2300, az), u = L.u(x, z);
    let h = L.slope(u);
    h += (2.5 + 9 * smooth(600, 1500, x) + 16 * (1 - near)) * n.fbm(x / 420 + 3, z / 420, 3) * smooth(20, 300, d);
    h = smax(h, L.cliff(z) + 0.035 * Math.min(d, 420) * smooth(4, 18, L.cliff(z)) + 1.5 * n.n(x / 60, z / 60), 7);
    if (az < 1300) h += L.spur(x, z);
    const back = smooth(1250, 3000, x + 260 * n.n(x / 1500, z / 1500));
    if (back > 0) {
      h += back * 90 * (n.fbm(x / 900, z / 900 + 2, 3) + 0.4);
      const m = smooth(2300, 8200, x + 900 * n.n(x / 3300 + 9, z / 3300));
      if (m > 0) h += m * (190 + 1150 * n.ridged(x / 4200 + 1.7, z / 4200 + 4.1, 6));
    }
    if (az > 7600) { const m = smooth(7600, 12500, az) * smooth(100, 1800, d); h += m * (60 + 620 * n.ridged(x / 3700 + 5.7, z / 3700 + 1.1, 5)); }
    const gully = L.gully(x, z);
    if (gully > 0) h = Math.min(h, lerp(h, RAVINE.floor + 34 * smooth(-840, -400, x) - 4.5 * smooth(-840, -930, x), gully));
    const rw = this.strip(x, z);
    if (rw > 0) h = lerp(h, RUNWAY.y, rw);
    return lerp(-4, h, smooth(-60, 0, d));
  }
  private bed(x: number, z: number, d: number) {
    let y = -5 - 9 * smooth(40, 500, -d) - 60 * smooth(400, 3600, -d) + 1.5 * this.L.n.n(x / 90, z / 90);
    if (x < -4000) for (const [ix, iz, r, h] of ISLES) {
      const q = Math.hypot(x - ix, (z - iz) * 1.35) / r;
      if (q < 1.5) y = Math.max(y, h * (1.12 - q * q * (1 + 0.5 * this.L.n.n(x / 240, z / 240))) * (0.62 + 0.75 * this.L.n.ridged(x / 900, z / 900, 4)) - 6);
    }
    return y;
  }
  far(x: number, z: number, y: number) {
    if (Math.max(Math.abs(x), Math.abs(z)) < 2000) return y;
    const rw = this.strip(x, z), d = this.L.natural(x, z);
    if (rw > 0) y = lerp(y, RUNWAY.y, smooth(0, 0.9, rw));
    return d > 0 ? Math.max(y, 2.5) : d > -60 ? Math.min(y, -2.5) : y;
  }
  near(x: number, z: number, y: number, k: number, jag: number) {
    const L = this.L, d = L.natural(x, z), q = L.quay(x, z);
    if (q > -30) {
      const mole = x < -802 && !(q > 0 && Math.abs(z + 50) < 20.5), top = mole ? QUAY_Y + 0.7 : QUAY_Y;
      if (q >= 0) return top;
      if (d < 6) {
        const rubble = q > L.wharf(x, z), slope = rubble ? 8 : 2.4, wall = lerp(top, -6.8, smooth(0, slope, -q));
        return q > -slope || d < -20 ? wall + (rubble ? 0.5 * jag * smooth(0, 3, -q) : 0) : lerp(wall, Math.min(y, 1), smooth(-20, 6, d));
      }
    }
    if (d > 130) return Math.max(y, 1.8);
    const b = L.beach(z), c = smooth(3, 14, L.cliff(z)) * (1 - b);
    if (d <= 0) {
      let bed = lerp(lerp(-1.4 - 0.05 * -d, -2.6 - 0.085 * -d, c), -0.05 - 0.034 * -d - 0.35 * smooth(0, 14, -d) * Math.max(0, Math.sin(-d / 11)), b);
      bed = Math.max(bed, Math.min(y, -7) - 0.6 * jag);
      bed += c * smooth(0, 18, -d) * Math.max(0, jag) * 1.4;
      if (x < -960) for (const [sx, sz, r, h] of STACKS) { if (Math.abs(x - sx) > 60 || Math.abs(z - sz) > 60) continue; const e = hyp(x - sx, z - sz) / (r * (1 + 0.28 * jag)); if (e < 1.7) bed = Math.max(bed, h * (1 - smooth(0.55, 1.12, e)) * (0.72 + 0.3 * L.n.n(x / 7, z / 7)) - 3.2 * smooth(0.9, 1.7, e)); }
      return lerp(y < -1 ? y : -2, bed, k);
    }
    const sand = lerp(0.06 * d, 2.7, smooth(26, 60, d)) + 0.1 * jag * smooth(6, 30, d), shelf = lerp(1.2 + 0.05 * d, Math.max(y, 2.2), smooth(5, 40, d));
    const face = lerp(-1.6, Math.max(y, 0.82 * L.cliff(z)), smooth(-1, 13, d + 3.5 * jag + 3 * L.n.n(x / 17, z / 17)));
    const inland = Math.max(y, 2.2), low = lerp(lerp(sand, inland, smooth(48, 118, d)), lerp(face, inland, smooth(20, 60, d)), c);
    return lerp(y, b + c < 0.999 ? lerp(shelf, low, Math.min(1, b + c)) : low, k);
  }
  sculpt(t: Terrain) {
    const L = this.L;
    this.steps(t);
    const T = TUNNEL, V = VIADUCT;
    t.rect(540, 0, 0, 74, 62, 46, (y, out) => lerp(D_Y, y, smooth(0, 46, out)));
    t.box(446, -80, 634, 80, (x, z, y, o) => { if (Math.abs(x - 540) < 82 && Math.abs(z) < 70) t.tag[o] = TAG.abbey; return y; });
    for (const p of [...this.plan.spawns.blue.ground, ...this.plan.spawns.red.ground]) t.level(p.x, p.z, 62, 165, 0.96);
    t.rect(T.x, T.z, 0, 24, T.length / 2 - 3, 34, (y, out, u) => {
      const roof = lerp(T.top, y, smooth(2, 34, out)), cut = 1 - smooth(6.4, 8.8, Math.abs(u));
      return out < 1 ? lerp(roof, T.y - 0.5, cut) : roof;
    });
    t.box(-990, -800, 160, 800, (x, z, y) => y + L.knoll(x, z));
    for (const a of L.approaches) this.approach(t, a.pts, a.y);
    t.rect(V.x, V.z, 0, 7, V.length / 2, 18, (y, out) => Math.min(y, lerp(V.y - 2.4, y, smooth(0, 18, out))));
    for (const s of [1, -1]) t.rect(V.x, V.z + s * (V.length / 2 - 1), 0, 11, 17, 12, (y, out) => lerp(V.y - 0.2, y, smooth(1, 12, out)));
    for (const [x, z, r, y] of [[-1212, -905, 30, 33], [-1190, 905, 34, 36]] as const) t.disc(x, z, r * 2.1, (h, d, px, pz) => lerp(h, Math.max(h, y), (1 - smooth(r, r * 2.1, d)) * smooth(12, 24, L.natural(px, pz))));
  }
  private approach(t: Terrain, pts: readonly Pt[], y0: number): void {
    const way: Pt[] = [], at: number[] = [], h: number[] = [];
    for (const p of pts) {
      const q = way.at(-1), l = q ? Math.hypot(p.x - q.x, p.z - q.z) : 0, was = h.at(-1) ?? y0;
      if (l === 0 && q) continue;
      way.push(p); at.push((at.at(-1) ?? 0) + l); h.push(at.at(-1)! < 16 ? y0 : clamp(t.at(p.x, p.z), was - 0.078 * l, was + 0.078 * l));
      if (at.at(-1)! > 420) break;
    }
    t.along(way, 46, (y, d, _side, s) => {
      if (s < 0.01) return y;
      let i = 1;
      while (i < at.length - 1 && at[i]! < s) i++;
      const level = lerp(h[i - 1]!, h[i]!, clamp((s - at[i - 1]!) / (at[i]! - at[i - 1]!), 0, 1)), out = Math.max(0, d - 6.2), k = smooth(46, 34, d);
      return lerp(y, clamp(y, level - 0.6 * out, level + 1.15 * out), k * (1 - smooth(340, 420, s)));
    });
  }
  private steps(t: Terrain) {
    const L = this.L, wide = L.risers.filter((r) => !r.town);
    t.box(-820, -760, 560, 760, (x, z, y, o) => {
      const town = L.town(x, z);
      if (town > 0) {
        const u = x + L.bend(z), q = lerp(y, L.townY(u), town);
        t.tag[o] = u < ROWS[0].u + 12 ? TAG.quay : TAG.town;
        return q;
      }
      const m = L.terraced(x, z);
      if (m <= 0.02) return y;
      const u = L.u(x, z), base = L.slope(u);
      let i = 0;
      while (i < wide.length && u > wide[i].u) i++;
      const below = wide[i - 1], above = wide[i], u0 = below?.u ?? u - 20, u1 = above?.u ?? u + 20, f = clamp((u - u0) / (u1 - u0), 0, 1), level = below ? below.hi : wide[0].lo;
      const near = f < 0.5 ? below : above;
      const flat = 0.22 * f + (below ? lerp(below.lo, below.hi, rise(u - below.u)) : level), ramp = near ? L.ramped(z, near.index) : 0, stepped = lerp(flat, base, ramp);
      if (m > 0.5) t.tag[o] = TAG.terrace;
      return y + (stepped - base) * smooth(0.25, 0.75, m);
    });
  }
}
