import { clamp, lerp, smooth } from '../../terrain/grid.ts';
import { Noise } from '../../terrain/noise.ts';
import { Path } from '../../design/path.ts';
import type { Plan } from '../../design/plan.ts';
import type { Terrain } from '../../terrain/relief.ts';
import { cleared } from './wide.ts';
import { ICE, MINE, PLATEAU, RUNWAY, SPUR, TUNNEL, thin, type Layout } from './layout.ts';

export const TAG = { none: 0, slag: 1, yard: 2, sawdust: 3, spur: 4, path: 5, worn: 6 } as const;
export const SLAG = [[-655, 118, 62, 21], [-640, -132, 70, 24], [-690, 205, 46, 14]] as const;

export class Land {
  private readonly L: Layout;
  private readonly na: Noise;
  private readonly nb: Noise;
  constructor(plan: Plan, L: Layout) {
    this.L = L;
    this.na = new Noise(plan.seed * 17 + 3);
    this.nb = new Noise(plan.seed * 29 + 11);
  }
  private runway(x: number, z: number) { return (1 - smooth(230, 560, Math.abs(x))) * (1 - smooth(1050, 1600, Math.abs(Math.abs(z) - RUNWAY.z))); }
  private foot(x: number, z: number) {
    const { na, nb } = this, az = Math.abs(z), out = smooth(2000, 4200, az), bend = smooth(7200, 11500, az) * 2600 * Math.sign(z);
    const side = x - bend < 0 ? -1 : 1, bay = side < 0 ? 90 * (1 - smooth(200, 420, az)) : 0;
    const width = side < 0 ? lerp(1010, 880, out) + bay : lerp(1090, 900, out);
    return Math.abs(x - bend) - width + 60 * na.n(z / 330 + side * 7, 3.3) + 34 * nb.n(z / 128, side * 5 + x / 400);
  }
  private wall(x: number, z: number, d: number) {
    const { na, nb } = this, gully = nb.n(z / 190 + 3, x / 1400) * 0.5 + 0.5, near = smooth(0, 140, d);
    let h = 0.40 * Math.min(d, 150) + 0.92 * clamp(d - 150, 0, 330 + 160 * gully) + 0.42 * Math.max(0, d - 640);
    h = Math.min(h, 560 + 0.1 * d);
    h += near * (70 * na.fbm(x / 420, z / 420 + 8, 3) + 34 * (gully - 0.5) * smooth(100, 400, d));
    const band = 118, t = h / band + 0.35 * nb.n(x / 520, z / 520), f = t - Math.floor(t), cliff = smooth(0.05, 0.35, na.n(x / 310 + 2, z / 310)) * smooth(150, 260, d) * (1 - smooth(1500, 2600, d));
    h += cliff * band * (smooth(0.56, 0.92, f) - f);
    const peak = smooth(420, 2700, d);
    if (peak > 0) h += peak * (1500 * na.ridged(x / 3300 + 1.7, z / 3300 + 4.1, 6) * (0.45 + 0.55 * peak) - 60);
    return h;
  }
  private floor(x: number, z: number) {
    const { na, nb, L } = this, az = Math.abs(z);
    let h = 17 + 9 * na.fbm(x / 380 + 3, z / 380, 3);
    if (az > 2300) return lerp(h, 15 + 4 * nb.n(x / 500, z / 500) + 60 * smooth(7600, 12000, az), smooth(2300, 3400, az));
    const wx = x + 26 * nb.n(x / 170, z / 170), wz = az + 30 * na.n(x / 230 + 40, z / 230);
    const m0 = (wz - 938) / 104, m1 = (wz - 1012) / 74;
    h += (27 * Math.exp(-m0 * m0) + 9 * Math.exp(-m1 * m1)) * (0.88 + 0.34 * nb.n(x / 160, z / 400 + 3)) * smooth(-1200, -950, wx) * (1 - smooth(1000, 1200, wx));
    h += 11 * Math.exp(-(((wz - 1690) / 120) ** 2)) * (0.6 + 0.8 * Math.abs(na.n(x / 260, 9)));
    const ends = 1 - smooth(300, 690, wz), bluff = 1 - smooth(208, 256, x + 9 * nb.n(x / 40, z / 34)), top = ends * bluff;
    h = lerp(h, PLATEAU + 3.5 * nb.n(x / 150, z / 150) * smooth(230, 330, az), top * smooth(-1300, -900, x));
    const bench = (1 - smooth(250, 470, wz)) * (1 - smooth(-690, -560, wx));
    h = lerp(h, MINE.y, bench);
    const sh = L.lake.shore(x, z);
    return sh < 90 ? lerp(ICE + 0.9, h, smooth(4, sh < 0 ? 5 : x < 420 && az < 520 ? 34 : 88, sh)) : h;
  }
  private massif(x: number, z: number, y: number) {
    const { na, nb } = this, az = Math.abs(z), wild = smooth(18, 34, az), wing = clamp(az - 8.2, 0, 9.5);
    const line = TUNNEL.x + 1.05 + 0.9 * smooth(8.2, 9.6, az) - 0.58 * wing - 4 * smooth(17.9, 20, az) + 0.95 * Math.max(0, az - 40) + wild * (4 * na.n(z / 31, 1.7) + 2 * nb.n(z / 11, 3.1)), d = (x - line) * lerp(1, 0.725, smooth(34, 60, az));
    if (d <= 0) return y;
    const scree = 11 * smooth(12, 30, az) * (1 + 0.5 * na.n(z / 19, 8.3)), cut = (az < 8.2 ? 10 : lerp(9, 2.4, wing / 9.5) * (1 - smooth(17.7, 24, az))) * smooth(0, 2.2, d);
    const rib = smooth(3, 14, d) * (9 * (0.75 - 2 * Math.abs(na.n(z / 41 + 4, x / 120))) + 5 * na.n(z / 17 + 9, x / 60) + 2.4 * nb.n(z / 8, x / 40)), c = Math.max(0, d - scree + rib), raw = 1.8 * Math.min(c, 32) + 0.55 * Math.max(0, c - 32), t = raw / 15 + 0.7 * na.n(x / 45, z / 45), f = t - Math.floor(t);
    const base = lerp(y, Math.max(y, SPUR.y * (1 - smooth(50, 170, az))), smooth(0, 20, d)), h = base + cut + 0.72 * Math.min(d, scree) + raw + 12 * smooth(3, 12, raw) * (smooth(0.36, 0.78, f) - f) + smooth(2, 10, d) * (1.5 * nb.n(x / 7, z / 7) + 0.7 * nb.n(x / 3.4, z / 3.4));
    const crest = 100 + 0.32 * (x - 985) - 0.42 * Math.max(0, az - 30) + 24 * Math.exp(-(((z - 20) / 24) ** 2)) * smooth(960, 1000, x) + 15 * na.n(x / 58 + 3, z / 44) + 4 * nb.n(x / 13, z / 13), top = h > crest ? crest + 0.15 * (h - crest) : h, soft = 12 * smooth(0, 20, d), k = soft > 0 ? clamp(0.5 + (top - y) / (2 * soft), 0, 1) : 1;
    return lerp(lerp(y, top, k) + soft * k * (1 - k), y, smooth(1150, 1360, x));
  }
  relief(x: number, z: number) {
    const d = this.foot(x, z);
    let h = this.floor(x, z);
    if (Math.abs(z) < 210 && x > 470 && x < 1000) h = lerp(h, 4.2 + 1.1 * this.na.n(x / 60, z / 60), smooth(2, 22, this.L.lake.shore(x, z)) * (1 - smooth(130, 210, Math.abs(z))));
    if (d > 0) h += this.wall(x, z, d);
    const rw = this.runway(x, z);
    return rw > 0 ? lerp(h, RUNWAY.y, rw) : h;
  }
  far(x: number, z: number, y: number) {
    if (Math.abs(z) < 2100) return y;
    const rw = this.runway(x, z);
    return Math.max(rw > 0 ? lerp(y, RUNWAY.y, smooth(0, 0.92, rw)) : y, 4);
  }
  near(x: number, z: number, y: number, jag: number) {
    if (Math.abs(z) > 860 || x < 200 || x > 1080) return Math.max(y, ICE + 0.7);
    const sh = this.L.lake.shore(x, z);
    if (sh > 16) return Math.max(y, ICE + 0.7);
    const ice = ICE + 0.05 * Math.max(0, jag) * smooth(0, 12, -sh);
    return lerp(ice, Math.max(y, ICE + 0.7), smooth(0.5, 11 + 4 * jag, sh));
  }
  wood(x: number, z: number, t: Terrain) {
    const c = this.L.plan.clearance(x, z);
    if (c <= 0.95) return 0;
    const { na, nb } = this, y = t.at(x, z), d = this.foot(x, z), n = na.n(x / 130 + 5, z / 130) + 0.45 * nb.n(x / 52, z / 52);
    const slope = smooth(-60, 30, d) * (1 - smooth(250, 360, y + 50 * n)) * (1 - smooth(0.85, 1.15, t.slope(x, z, 6))) * smooth(-0.62, -0.1, n);
    return clamp(Math.max(slope, smooth(0.2, 0.62, this.L.wood(x, z) + 0.28 * n)) * smooth(0.95, 1.15, c) * smooth(10, 30, this.L.lake.shore(x, z)), 0, 1);
  }
  woodFar(x: number, z: number, y: number, slope: number) {
    if (slope >= 1.2 || y > 520) return 0;
    const n = this.na.n(x / 420 + 5, z / 420) + 0.5 * this.nb.n(x / 150, z / 150), low = 1 - smooth(260, 400, y + 60 * n);
    const foot = this.foot(x, z), open = foot > 0 ? 1 : Math.max(smooth(-150, 0, foot), cleared(x, z, this.na.n(x / 330, z / 330)));
    return low && open * smooth(-0.45, 0.25, n + 0.5 * smooth(-150, 120, foot)) * low * (1 - smooth(0.85, 1.2, slope)) * (1 - smooth(0, 0.25, this.runway(x, z)));
  }
  sculpt(t: Terrain) {
    for (const p of this.L.spawns) t.level(p.x, p.z, 52, 100, 0.94);
    t.level(MINE.x, MINE.z, 60, 105, 0.9);
    t.rect(-95, 0, 0, 175, 235, 60, (y, out) => lerp(PLATEAU + 0.8, y, smooth(0, 60, out)));
    t.rect(130, 0, 0, 74, 44, 18, (y, out) => lerp(VIADUCT_Y, y, smooth(0, 18, out)));
    t.box(800, -110, 1100, 110, (x, z, y, o) => {
      const n = 4 * this.na.n(x / 13, z / 13) + 3 * this.nb.n(x / 29, z / 29), nose = SPUR.x - 60 - x, out = Math.max(nose, Math.abs(z) - 30) + 0.6 * n;
      if (out > 34) return y;
      if (out < 32 && x < 1010) t.tag[o] = TAG.spur;
      return Math.max(y, lerp(SPUR.y, Math.min(y, SPUR.y), Math.max(smooth(0, 26, out), smooth(1040, 1100, x))));
    });
    for (const [i, r] of this.L.spurRoads.entries()) t.along(r.pts, 50, (y, d, side, s, o) => {
      const h = SPUR.y - 0.2 * Math.max(0, s - 12), z = (Math.floor(o / t.g.n) * t.g.cell - t.g.half) * (i ? -1 : 1);
      if (h < 5 || s === 0 || z < 0) return y;
      return side === (i ? 1 : -1) && y < h ? h : lerp(h, y, smooth(3, 10 + 1.1 * Math.abs(h - y), d));
    });
    t.box(930, -330, 1360, 330, (x, z, y) => this.massif(x, z, y));
    for (const [x, z, r, h] of SLAG) t.disc(x, z, r * 1.25, (y, d, px, pz, o) => {
      const q = d / r + 0.13 * this.nb.n(px / 24, pz / 24);
      if (q < 1.02) t.tag[o] = TAG.slag;
      return y + h * clamp(1 - Math.max(0, q - 0.22) / 0.78, 0, 1);
    });
    t.rect(MINE.x, 0, 0, 92, 84, 26, (y, out, _u, _v, o) => { if (out < 20 && t.tag[o] === TAG.none) t.tag[o] = TAG.yard; return y; });
    t.rect(700, 0, 0, 150, 78, 20, (y, out, _u, _v, o) => { if (out < 16 && t.tag[o] === TAG.none && y > 2) t.tag[o] = TAG.sawdust; return y; });
  }
  finish(t: Terrain) {
    const cut = this.L.spurRoads.map((r) => new Path(r.pts, 24));
    t.box(862, -34, 930, 34, (x, z, y) => {
      const out = Math.max(0, Math.abs(z) - 5.5), road = Math.min(...cut.map((p) => p.dist(x, z)));
      return lerp(y, Math.max(y, SPUR.y - 0.5 * out - 0.6 * Math.max(0, out - 18)), Math.max(1 - smooth(0, 3, out), smooth(3.5, 10, road)));
    });
    t.box(TUNNEL.x - 9, -18, TUNNEL.x + 20, 18, (x, z, y) => {
      const rock = this.massif(x, z, SPUR.y);
      return rock > SPUR.y ? Math.max(y, rock) : lerp(SPUR.y, y, Math.max(smooth(7, 14, Math.abs(z)), smooth(4, 9, TUNNEL.x - x)));
    });
    t.box(280, -480, 760, 480, (x, z, y) => {
      const k = thin(x, z);
      if (k < -14) return y;
      if (k < -4) return lerp(y, Math.min(y, ICE), smooth(-14, -5, k));
      const over = k - 2.4 - 2.6 * this.na.n(x / 11, z / 11) - 1.2 * this.nb.n(x / 5, z / 5);
      return over > 0 ? lerp(ICE, -3.7, smooth(0, 2.6, over)) : ICE;
    });
    for (const s of [1, -1]) {
      for (const [x, z] of [[-168, 300], [22, 318], [-905, 250], [-700, 330]] as const) t.pit(x, z * s, s > 0 ? -Math.PI / 2 : Math.PI / 2, 4, 2.3, 1.2);
      t.trench([{ x: -330, z: 262 * s }, { x: -300, z: 250 * s }, { x: -276, z: 262 * s }, { x: -250, z: 252 * s }], 1.8, 1.3);
      t.trench([{ x: -900, z: 330 * s }, { x: -872, z: 318 * s }, { x: -850, z: 332 * s }], 1.8, 1.3);
    }
  }
}
const VIADUCT_Y = 38;
