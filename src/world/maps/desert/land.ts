import { clamp, grid, lerp, smooth, type Pt } from '../../terrain/grid.ts';
import { Noise, hash2 } from '../../terrain/noise.ts';
import { Path } from '../../design/path.ts';
import type { Plan } from '../../design/plan.ts';
import type { Terrain } from '../../terrain/relief.ts';
import { GRAVES, MESA, PLANT, RUNWAY, STAR, TOWN, poolAt, type Layout } from './layout.ts';

export const WATER = 4;
export const TAG = { none: 0, town: 1, plant: 2, pan: 3, yardang: 4, garden: 5, camp: 6, oil: 7, graves: 8 } as const;
export const PANS = [{ x: -500, z: -575, r: 128 }, { x: 465, z: 600, r: 118 }, { x: -300, z: 330, r: 84 }, { x: 300, z: -400, r: 80 }] as const;
const YARDANGS = [{ x: -1150, z: -420, r: 170 }, { x: -1090, z: 900, r: 150 }, { x: -330, z: -800, r: 120 }, { x: 60, z: 720, r: 105 }] as const;
const EASED = { x: 793, z: 808 };
const WIND = 0.3, WX = Math.cos(WIND), WZ = Math.sin(WIND), W2X = Math.cos(WIND + 0.62), W2Z = Math.sin(WIND + 0.62);
const REPOSE = 0.56;
const MASK = grid(2304, 16);

const crest = (phase: number, wave: number, high: number) => {
  const t = phase - Math.floor(phase), lee = clamp(high / (REPOSE * wave), 0.03, 0.42), u = t / (1 - lee);
  return high * (u < 1 ? u * (0.52 + 0.48 * u * (3 - 2 * u)) : Math.pow(1 - (t - 1 + lee) / lee, 1.12));
};

export class Land {
  private readonly L: Layout;
  private readonly n: Noise;
  private readonly m: Noise;
  private readonly seed: number;
  private readonly spawns: readonly Pt[];
  private readonly mask = new Float32Array(MASK.n * MASK.n);
  constructor(plan: Plan, L: Layout) {
    this.L = L;
    this.seed = plan.seed;
    this.n = new Noise(plan.seed * 17 + 3);
    this.m = new Noise(plan.seed * 41 + 8);
    this.spawns = [...plan.spawns.blue.ground, ...plan.spawns.red.ground];
    const roads = plan.roads.map((r) => ({ path: new Path(r.pts, 80), hard: r.kind === 'main' || r.kind === 'concrete' }));
    for (let j = 0; j < MASK.n; j++) for (let i = 0; i < MASK.n; i++) {
      const x = i * MASK.cell - MASK.half, z = j * MASK.cell - MASK.half, e = Math.max(Math.abs(x), Math.abs(z));
      let v = Math.max(L.sandAt(x + 60 * this.n.n(x / 170, z / 170), z + 60 * this.n.n(x / 170 + 40, z / 170)), this.sea(x, z) * smooth(1700, 2150, e));
      v = Math.max(v, 0.26 * smooth(-0.05, 0.5, this.n.n(x / 240 + 20, z / 240)) * (1 - L.hamada(x, z)));
      if (v <= 0) continue;
      for (const r of roads) { const d = r.path.dist(x, z); if (d < 80) v *= lerp(r.hard ? 0.3 : 0.55, 1, smooth(8, r.hard ? 74 : 48, d)); }
      for (const p of this.spawns) v *= smooth(46, 130, Math.hypot(x - p.x, z - p.z));
      for (const p of PANS) v *= smooth(p.r * 0.8, p.r * 1.5, Math.hypot(x - p.x, z - p.z));
      v *= smooth(34, 96, Math.hypot(x - GRAVES.x, z - GRAVES.z));
      for (const p of L.wells) v *= smooth(14, 60, Math.hypot(x - p.x, z - p.z));
      v *= lerp(0.35, 1, smooth(20, 90, Math.hypot(x - EASED.x, z - EASED.z)));
      v *= smooth(30, 150, L.wadi.dist(x, z)) * smooth(0, 60, this.outTown(x, z)) * smooth(0, 70, this.outPlant(x, z));
      this.mask[j * MASK.n + i] = v;
    }
  }
  outTown(x: number, z: number) { const [u, v] = this.L.townUV(x, z); return Math.hypot(Math.max(0, Math.abs(u) - 152), Math.max(0, Math.abs(v) - 118)); }
  outPlant(x: number, z: number) {
    const c = Math.cos(PLANT.a), s = Math.sin(PLANT.a), dx = x - PLANT.x, dz = z - PLANT.z;
    return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - 152), Math.max(0, Math.abs(dx * s + dz * c) - 132));
  }
  private sea(x: number, z: number) {
    const w = this.n.n(x / 2600 + 5, z / 2600) * 1500;
    return Math.max(smooth(-300, 1700, x + w - 0.12 * Math.abs(z)), 0.9 * smooth(1500, 3000, Math.abs(z) + w * 0.6 - 0.55 * Math.max(0, -x - 700)));
  }
  sand(x: number, z: number) {
    if (Math.abs(x) > 2290 || Math.abs(z) > 2290) return this.sea(x, z);
    const fx = (x + MASK.half) / 16, fz = (z + MASK.half) / 16, i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = j * MASK.n + i, d = this.mask;
    return (d[o] * (1 - u) + d[o + 1] * u) * (1 - v) + (d[o + MASK.n] * (1 - u) + d[o + MASK.n + 1] * u) * v;
  }
  dune(x: number, z: number, k: number) {
    if (k < 0.012) return 0;
    const { n, m } = this, p = x * WX + z * WZ, f = p / 172 + 0.62 * n.n(x / 430, z / 430) + 0.13 * n.n(x / 118 + 9, z / 118);
    const high = 17 * k * clamp(0.82 + 0.62 * m.n(x / 260, z / 260 + 3), 0.12, 1.35);
    const big = crest(f, 172, high), q = x * W2X + z * W2Z, small = clamp(0.6 + 0.9 * m.n(x / 120 + 31, z / 120), 0, 1) * (1.5 + 1.3 * k) * smooth(0.01, 0.2, k);
    return big + (small > 0.05 ? crest(q / 47 + 0.7 * n.n(x / 140 + 70, z / 140), 47, small) : 0);
  }
  private mesa(d: number) { return 25 * smooth(0, 0.44, d) ** 1.3 + 27 * smooth(0.44, 0.52, d) + 5 * smooth(0.52, 0.7, d) + 17 * smooth(0.7, 0.76, d); }
  private table(x: number, z: number, cx: number, cz: number, rx: number, rz: number) {
    const dx = (x - cx) / rx, dz = (z - cz) / rz, r = dx * dx + dz * dz;
    return r > 1.7 ? 0 : this.mesa(1.02 - Math.sqrt(r) + 0.24 * this.n.n(x / 95, z / 95) + 0.1 * this.n.n(x / 36, z / 36 + 5));
  }
  bedY(z: number) { return 5.5 + 6 * smooth(40, 1900, Math.abs(z - 200)); }
  relief(x: number, z: number) {
    const { n, m, L } = this, e = Math.max(Math.abs(x), Math.abs(z)), out = smooth(1750, 4200, e);
    let y = 17 + 4.6 * n.fbm(x / 620, z / 620, 3) + out * 26 * n.fbm(x / 2900 + 3, z / 2900, 3);
    const west = smooth(1900, 5200, -x + 0.35 * Math.abs(z) + 900 * m.n(x / 3100, z / 3100));
    if (west > 0) {
      const r = n.fbm(x / 1900 + 11, z / 1900, 4), step = 95 * smooth(0.02, 0.07, r) + 70 * smooth(0.17, 0.2, r) + 85 * smooth(0.31, 0.34, r);
      y += west * (30 + step) + smooth(6500, 13500, -x + 0.5 * Math.abs(z)) * 760 * m.ridged(x / 5200, z / 5200, 5);
    }
    if (e > 1650) {
      const s = this.sea(x, z) * smooth(1700, 3300, e);
      if (s > 0) { const f = (x * WX + z * WZ) / 1350 + 0.8 * m.n(x / 2700, z / 2700); y += s * (12 + crest(f, 1350, 84 * clamp(0.75 + 0.7 * n.n(x / 1500, z / 1500 + 8), 0.2, 1.3)) * 0.92); }
    }
    for (const r of L.rises) { const d = r.path.dist(x, z); if (d < 256) y += r.h * Math.exp(-((d / r.w) ** 2)) * (0.86 + 0.2 * n.n(x / 90, z / 90)); }
    if (x < -1150 && x > -1900 && z > 60 && z < 860) y += this.table(x, z, MESA.x - 60, MESA.z, 235, 185) + this.table(x, z, MESA.x + 130, MESA.z - 235, 70, 58) * 0.62;
    if (x > 1120 && x < 1900 && z > -900 && z < -60) { const d = Math.hypot(x - STAR.x, z - STAR.z), a = Math.atan2(z - STAR.z, x - STAR.x), arm = 0.72 + 0.28 * Math.abs(Math.cos(1.5 * a + 0.5)) ** 0.6; y += 52 * Math.max(0, 1 - d / (330 * arm)) ** 1.25; }
    const rock = L.hamada(x, z);
    if (rock > 0) { const q = 2.3 + 2.6 * n.fbm(x / 520 + 60, z / 520, 3) + 0.22 * m.n(x / 70, z / 70), f = Math.floor(q); y += rock * (6.5 * (f + smooth(0.74, 0.97, q - f)) - 6); }
    const d = L.wadi.dist(x, z);
    if (d < 260) y = lerp(this.bedY(z) + 4.6 + 0.022 * d, y, smooth(70, 255, d));
    return y;
  }
  bedAt(x: number, z: number) { return x > -560 || x < -1420 ? 0 : 1 - smooth(-2, 4, this.L.channel.dist(x, z) - this.L.bed(x, z)); }
  private cut(x: number, z: number, y: number, wide: number) {
    if (x > -560 || x < -1420) return y;
    const w = this.L.channel.near(x, z);
    if (w.d > 130) return y;
    const b = this.L.bed(x, z) + wide, calm = Math.exp(-(((z - 215) / 130) ** 2)), run = 6.5 + 24 * smooth(0.05, 0.42, this.m.n(x / 125, z / 125)) + 26 * calm + wide, t = (w.d - b) / run;
    if (t >= 1) return y;
    const braid = 0.75 * Math.abs(Math.sin(w.d * w.side / 7 + 2.6 * this.n.n(x / 55, z / 55))) + 0.5 * this.n.n(x / 24, z / 24), bed = this.bedY(z) + (t < 0 ? braid : braid * (1 - t)), pool = poolAt(x, z);
    let h = t <= 0 ? bed : lerp(bed, y, t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2);
    if (pool < 12) h = lerp(WATER - 0.55 * smooth(1, -7, pool), Math.max(h, WATER + 0.55), smooth(-1.5, 11, pool));
    return h;
  }
  private yardang(x: number, z: number) {
    for (const f of YARDANGS) {
      const dx = x - f.x, dz = z - f.z, dd = dx * dx + dz * dz;
      if (dd >= f.r * f.r) continue;
      const r = Math.sqrt(dd) / f.r;
      const p = x * WX + z * WZ, q = -x * WZ + z * WX, row = Math.floor(q / 25), pp = p + 31 * hash2(row, 3, this.seed), col = Math.floor(pp / 62), h = hash2(row, col, this.seed + 9);
      if (h < 0.3 + 0.5 * r * r) return 0;
      const long = 0.6 + 0.4 * hash2(row, col, this.seed + 10), u = pp / 62 - col - 0.5, v = (q / 25 - row - 0.5 - 0.3 * (hash2(row, col, this.seed + 11) - 0.5)) * 2, s = u / (0.5 * long), nose = s < 0 ? 1 - s * s * s * s : 1 - s * s * 0.95, w = 0.62 * Math.sqrt(Math.max(0, nose));
      if (Math.abs(s) >= 1 || Math.abs(v) >= w) return 0;
      const y = (2.6 + 5.2 * h * h) * Math.sqrt(nose) * (1 - (Math.abs(v) / w) ** 3.4);
      return y * (0.86 + 0.14 * Math.sin(y * 3.2)) + 0.3 * this.n.n(x / 7, z / 7);
    }
    return 0;
  }
  near(x: number, z: number, y: number, k: number, jag: number) {
    const s = this.sand(x, z);
    let h = y;
    if (s > 0.012) h += k * this.dune(x, z, s) - 0.32 * jag * smooth(0.1, 0.5, s);
    if (k === 1) {
      h += this.yardang(x, z);
      if (y > 40 && x < -1150) { const q = y / 5.2 + 0.4 * jag, f = q - Math.floor(q); h += 5.2 * (smooth(0.18, 0.62, f) - f) * smooth(40, 46, y) * 0.8; }
    }
    const d = this.cut(x, z, h, 0);
    return k === 1 ? d : lerp(h, d, k);
  }
  far(x: number, z: number, y: number) {
    const e = Math.max(Math.abs(x), Math.abs(z)), out = smooth(2060, 2172, e);
    let h = y;
    if (out > 0) { const s = this.sea(x, z); if (s > 0.02) h += out * s * 0.92 * this.dune(x, z, 1); h = lerp(h, this.cut(x, z, h, 26), out); }
    for (const s of [1, -1]) {
      const dx = Math.abs(x - RUNWAY.x * s), dz = Math.abs(z - RUNWAY.z * s);
      if (dx < 1150 && dz < 2300) h = lerp(RUNWAY.y, h, Math.max(smooth(330, 1100, dx), smooth(1080, 2200, dz)));
    }
    return Math.max(h, WATER + 2);
  }
  sculpt(t: Terrain) {
    t.rect(TOWN.x, TOWN.z, TOWN.a, 158, 124, 62, (y, out, u, v, o) => {
      if (out === 0) t.tag[o] = TAG.town;
      const top = TOWN.y - 0.012 * u - 0.01 * v + 3.4 * (1 - smooth(18, 62, Math.hypot(u + 112, v + 78))), steep = 30 + 32 * smooth(-90, 60, u + v);
      return lerp(top, y, smooth(0, steep, out));
    });
    t.rect(PLANT.x, PLANT.z, PLANT.a, 152, 132, 64, (y, out, _u, _v, o) => { if (out < 8) t.tag[o] = TAG.plant; return lerp(PLANT.y, y, smooth(0, 64, out)); });
    for (const p of PANS) t.disc(p.x, p.z, p.r * 1.35, (y, d, _x, _z, o) => { const q = d / p.r + 0.12 * this.n.n(_x / 40, _z / 40); if (q < 0.97) t.tag[o] = TAG.pan; return lerp(12.4, y, smooth(0.82, 1.3, q)); });
    for (const p of this.spawns) { t.level(p.x, p.z, 46, 96, 0.94); t.disc(p.x, p.z, 60, (y, _d, _x, _z, o) => { t.tag[o] = TAG.camp; return y; }); }
    for (const p of this.L.wells) t.disc(p.x, p.z, 34, (y, d, _x, _z, o) => { if (d < 19) t.tag[o] = TAG.oil; return lerp(t.at(p.x, p.z), y, smooth(12, 34, d)); });
    t.rect(GRAVES.x, GRAVES.z, GRAVES.yaw, GRAVES.hx + 2, GRAVES.hz + 2, 0, (y, _out, _u, _v, o) => { t.tag[o] = TAG.graves; return y; });
    t.level(-1650, 398, 24, 46, 1);
    t.level(-712, 230, 34, 62, 0.75);
    for (const f of YARDANGS) t.disc(f.x, f.z, f.r, (y, _d, x, z, o) => { if (t.tag[o] === 0 && this.yardang(x, z) > 0.4) t.tag[o] = TAG.yardang; return y; });
  }
  finish(t: Terrain) {
    for (const line of this.L.foggara) for (const p of line) {
      if (t.edge(p.x, p.z) < 7 || t.tag[t.cell(p.x, p.z)] === TAG.town) continue;
      const r = 4.6 + 1.2 * hash2(Math.round(p.x), Math.round(p.z), 5), h = 1.55 + 0.7 * hash2(Math.round(p.z), Math.round(p.x), 6);
      t.disc(p.x, p.z, r + 6, (y, d) => y + h * smooth(r + 5.5, r, d) - (h + 1.3) * smooth(r - 0.6, r - 3.4, d));
    }
  }
}
