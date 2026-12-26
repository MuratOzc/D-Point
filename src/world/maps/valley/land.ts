import { clamp, len, lerp, segDist, smooth } from '../../terrain/grid.ts';
import { Noise } from '../../terrain/noise.ts';
import type { Plan } from '../../design/plan.ts';
import type { Terrain } from '../../terrain/relief.ts';
import { FORD_DEPTH, QUARRY, RUNWAY, type Layout } from './layout.ts';

export const DUG = 1, YARD = 2, GARDEN = 3, SQUARE = 4, SHELLED = 5, ORCHARD = 6, VINES = 7, GREEN = 8;

export class Land {
  private readonly L: Layout;
  private readonly plan: Plan;
  private readonly na: Noise;
  private readonly nb: Noise;
  private readonly box: { x0: number; x1: number; z0: number; z1: number }[];
  private rowZ = NaN;
  private rowX = 0;
  private rowHalf = 0;
  private rowFord = 0;
  constructor(plan: Plan, L: Layout) {
    this.L = L;
    this.plan = plan;
    this.na = new Noise(plan.seed * 17 + 3);
    this.nb = new Noise(plan.seed * 29 + 11);
    this.box = L.ridges.map((r) => {
      const xs = r.pts.map((p) => p.x), zs = r.pts.map((p) => p.z), m = r.w * 2.6;
      return { x0: Math.min(...xs) - m, x1: Math.max(...xs) + m, z0: Math.min(...zs) - m, z1: Math.max(...zs) + m };
    });
  }
  private runway(x: number, z: number) { return (1 - smooth(260, 620, Math.abs(x))) * (1 - smooth(1080, 1650, Math.abs(Math.abs(z) - RUNWAY.z))); }
  relief(x: number, z: number) {
    const na = this.na, nb = this.nb, ax = Math.abs(x), az = Math.abs(z), river = this.L.river.vale, dr = river.dist(x, z);
    let h = 11 + 24 * na.fbm(x / 560 + 3, z / 560, 3) + 5 * smooth(-420, 260, x) * (1 - smooth(1700, 2600, az));
    if (ax < 2500 && az < 2500) {
      const wx = x + 34 * na.n(x / 260, z / 260 + 40), wz = z + 34 * nb.n(x / 260, z / 260 + 11);
      for (let k = 0; k < this.L.ridges.length; k++) {
        const b = this.box[k];
        if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue;
        const r = this.L.ridges[k];
        let d = Infinity;
        for (let i = 0; i < r.pts.length - 1; i++) d = Math.min(d, segDist(wx, wz, r.pts[i], r.pts[i + 1]));
        const t = d / r.w;
        if (t < 2.5) h += r.h * Math.exp(-t * t) * (0.93 + 0.3 * nb.n(x / 210 + 7, z / 210));
      }
      const hx = (wx - 1205) / 330, hz = wz / 285, hd = hx * hx + hz * hz;
      if (hd < 7) h += 60 * Math.exp(-hd) * (1 + 0.12 * nb.n(x / 150, z / 150));
    }
    const wx = x + 620 * na.n(x / 3100 + 9, z / 3100), wz = z + 620 * nb.n(x / 3100, z / 3100 + 5);
    const fe = smooth(1620, 3100, Math.abs(wx) * 0.65 + ax * 0.35), fn = smooth(6900, 9600, Math.abs(wz) * 0.5 + az * 0.5), foot = 1 - (1 - fe) * (1 - fn);
    if (foot > 0) {
      const me = smooth(2500, 7200, Math.abs(wx)), mn = smooth(7300, 11800, Math.abs(wz)), m = 1 - (1 - me) * (1 - mn);
      h += foot * (52 + 95 * (na.fbm(x / 1150, z / 1150 + 2, 3) + 0.35));
      if (m > 0) h += m * (180 + 1250 * na.ridged(x / 4300 + 1.7, z / 4300 + 4.1, 6) * (0.5 + 0.5 * m)) * smooth(60, 2100, dr);
      h = lerp(h, 12, (1 - smooth(120, 1300, dr)) * 0.92 * smooth(0, 0.35, foot));
    }
    const hw = river.half(z), bank = 2.7 + 4.5 * smooth(hw + 12, 230, dr) + 1.2 * nb.n(x / 90, z / 90) * smooth(hw + 14, 90, dr);
    h = lerp(bank, h, smooth(hw + 14, 250, dr));
    const rw = this.runway(x, z);
    return rw > 0 ? lerp(h, RUNWAY.y, rw) : h;
  }
  far(x: number, z: number, y: number) {
    if (Math.abs(z) < 2000) return y;
    const rw = this.runway(x, z), river = this.L.river;
    if (rw > 0) y = lerp(y, RUNWAY.y, smooth(0, 0.92, rw));
    if (Math.abs(x - river.x(z)) > 400) return Math.max(y, 2.5);
    const hw = river.half(z);
    const d = river.dist(x, z);
    return lerp(0.1 * (d - hw - 4), Math.max(y, 2.8), smooth(34, 90, d));
  }
  near(x: number, z: number, y: number, k: number, jag: number) {
    const river = this.L.river;
    if (z !== this.rowZ) {
      this.rowZ = z;
      this.rowX = river.x(z);
      this.rowHalf = river.half(z);
      this.rowFord = 0;
      for (const f of this.L.fords) this.rowFord = Math.max(this.rowFord, 1 - smooth(9, 26, Math.abs(z - f.z)));
    }
    if (Math.abs(x - this.rowX) >= 120) return Math.max(y, 1.4);
    const hw = this.rowHalf, ford = this.rowFord, base = y < 1.5 ? lerp(1.5, y, 0.25) : y, bed = lerp(-2.7, -FORD_DEPTH, ford) + 0.35 * this.nb.n(x / 9, z / 9);
    return lerp(base, lerp(bed, base, smooth(hw - 5, hw + lerp(8, 17, ford), river.dist(x, z) + 1.6 * jag)), k);
  }
  sculpt(t: Terrain) {
    this.cutQuarry(t);
    for (const z of this.plan.zones) if (z.id !== 'D') t.level(z.x, z.z, z.id === 'B' ? 95 : 52, z.id === 'B' ? 235 : 130, z.id === 'B' ? 0.86 : 0.9);
    for (const s of [...this.plan.spawns.blue.ground, ...this.plan.spawns.red.ground]) t.level(s.x, s.z, 48, 120, 0.93);
    for (const s of [1, -1]) t.level(48, 1690 * s, 30, 70, 0.9);
  }
  finish(t: Terrain) {
    const { L, plan } = this, river = L.river, bad = (x: number, z: number, slope: number) => t.edge(x, z) < 9 || t.slope(x, z, 6) > slope || river.dist(x, z) < river.half(z) + 16 || t.at(x, z) < 2.4;
    const keep = <T>(list: T[], ok: (v: T) => boolean) => { const left = list.filter(ok); list.length = 0; list.push(...left); };
    keep(L.pits, (p) => !bad(p.x, p.z, 0.2));
    keep(L.trenches, (pts) => pts.every((p) => !bad(p.x, p.z, 0.24) && t.edge(p.x, p.z) > 7));
    for (const p of L.pits) t.pit(p.x, p.z, p.yaw, 4.8, 2.7, 1.25, 0.85);
    for (const pts of L.trenches) t.trench(pts, 1.6, 1.5, 0.7);
    for (const f of L.shelled) for (let k = 0; k < f.r / 3.6; k++) {
      const a = plan.rng.range(0, 6.283), d = Math.sqrt(plan.rng.next()) * f.r, x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d, r = plan.rng.range(2.4, 5.2);
      if (bad(x, z, 0.4) || L.pits.some((p) => len(p.x - x, p.z - z) < 14)) continue;
      t.disc(x, z, r * 1.75, (y, e, _px, _pz, o) => {
        const q = e / r;
        if (q < 1.5) t.tag[o] = SHELLED;
        return y - (q < 1 ? r * 0.3 * (1 - q * q) : 0) + r * 0.085 * smooth(0.6, 1, q) * (1 - smooth(1, 1.75, q));
      });
    }
  }
  private cutQuarry(t: Terrain) {
    const Q = QUARRY, { na, nb } = this;
    let west = 0;
    for (let z = -60; z <= 60; z += 10) west += t.at(626, z) / 13;
    const floor = clamp(west - 0.8, 6, 15);
    t.disc(Q.x, Q.z, 330, (h, _d, x, z, o) => {
      const r = len((x - Q.x) / 1.06, z - Q.z) + 15 * na.n(x / 85, z / 85) + 5 * nb.n(x / 26, z / 26);
      if (r > 290) return h;
      let y = floor + 0.25 * nb.n(x / 17, z / 17);
      if (r > Q.r0) {
        const k = (r - Q.r0) / Q.tread, i = Math.floor(k), f = k - i;
        y += Q.step * (i + smooth(0, 0.2, f)) + 0.6 * f;
      }
      if (h > y || r < Q.r0 - 4) t.tag[o] = DUG;
      return h > y ? y : r < Q.r0 + 60 ? lerp(y, h, smooth(Q.r0 - 14, Q.r0 + 60, r)) : h;
    });
  }
}
