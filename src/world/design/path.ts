import type { Pt } from '../terrain/grid.ts';

export interface OnPath {
  d: number;
  s: number;
  side: number;
  dx: number;
  dz: number;
}
const CELL = 64, RUN = 8;

export class Path {
  readonly pts: readonly Pt[];
  readonly length: number;
  readonly reach: number;
  private readonly at: Float64Array;
  private readonly line: Float64Array;
  private readonly box: Float64Array;
  private readonly cells: (number[] | undefined)[];
  private readonly i0: number;
  private readonly j0: number;
  private readonly w: number;
  private readonly h: number;
  private last = 1;
  private readonly out: OnPath = { d: Infinity, s: 0, side: 1, dx: 1, dz: 0 };
  constructor(pts: readonly Pt[], reach = 256) {
    this.pts = pts;
    this.reach = reach;
    this.at = new Float64Array(pts.length);
    const n = pts.length, runs = Math.ceil((n - 1) / RUN), line = (this.line = new Float64Array(n * 5)), box = (this.box = new Float64Array(runs * 4));
    for (let i = 1; i < n; i++) {
      const a = pts[i - 1], b = pts[i], ex = b.x - a.x, ez = b.z - a.z;
      this.at[i] = this.at[i - 1] + Math.hypot(ex, ez);
      line[i * 5] = a.x; line[i * 5 + 1] = a.z; line[i * 5 + 2] = ex; line[i * 5 + 3] = ez; line[i * 5 + 4] = ex * ex + ez * ez;
    }
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    this.i0 = Math.floor((x0 - reach) / CELL); this.j0 = Math.floor((z0 - reach) / CELL);
    this.w = Math.floor((x1 + reach) / CELL) - this.i0 + 1; this.h = Math.floor((z1 + reach) / CELL) - this.j0 + 1;
    this.cells = new Array<number[] | undefined>(this.w * this.h).fill(undefined);
    for (let k = 0; k < runs; k++) {
      const run = pts.slice(k * RUN, k * RUN + RUN + 1), x = run.map((p) => p.x), z = run.map((p) => p.z), a = Math.min(...x), b = Math.max(...x), c = Math.min(...z), d = Math.max(...z);
      box.set([a, b, c, d], k * 4);
      for (let j = Math.floor((c - reach) / CELL); j <= Math.floor((d + reach) / CELL); j++) for (let i = Math.floor((a - reach) / CELL); i <= Math.floor((b + reach) / CELL); i++) (this.cells[(j - this.j0) * this.w + i - this.i0] ??= []).push(k);
    }
    this.length = this.at[pts.length - 1];
  }
  near(x: number, z: number) {
    const out = this.out, i = Math.floor(x / CELL) - this.i0, j = Math.floor(z / CELL) - this.j0, list = i < 0 || j < 0 || i >= this.w || j >= this.h ? undefined : this.cells[j * this.w + i];
    out.d = Infinity;
    if (!list) return out;
    const { line, box } = this, n = this.pts.length, most = this.reach * this.reach, near = Math.min(most, this.square(this.last, x, z)) * (1 + 1e-9) + 1e-9;
    let best = most, hit = 0;
    for (const k of list) {
      const dx = Math.max(box[k * 4] - x, 0, x - box[k * 4 + 1]), dz = Math.max(box[k * 4 + 2] - z, 0, z - box[k * 4 + 3]);
      if (dx * dx + dz * dz > near) continue;
      for (let i = k * RUN + 1, e = Math.min(n - 1, k * RUN + RUN); i <= e; i++) { const d = this.square(i, x, z); if (d < best) { best = d; hit = i; } }
    }
    if (!hit) return out;
    this.last = hit;
    const o = hit * 5, ex = line[o + 2], ez = line[o + 3], l = Math.sqrt(line[o + 4]), t = this.share(hit, x, z), qx = x - line[o] - ex * t, qz = z - line[o + 1] - ez * t;
    out.s = this.at[hit - 1] + l * t;
    out.dx = ex / l;
    out.dz = ez / l;
    out.side = qz * ex - qx * ez >= 0 ? 1 : -1;
    out.d = Math.sqrt(best);
    return out;
  }
  private share(i: number, x: number, z: number) {
    const { line } = this, o = i * 5, t = ((x - line[o]) * line[o + 2] + (z - line[o + 1]) * line[o + 3]) / line[o + 4];
    return t < 0 ? 0 : t > 1 ? 1 : t;
  }
  private square(i: number, x: number, z: number) {
    const { line } = this, o = i * 5;
    if (line[o + 4] < 1e-9) return Infinity;
    const t = this.share(i, x, z), qx = x - line[o] - line[o + 2] * t, qz = z - line[o + 1] - line[o + 3] * t;
    return qx * qx + qz * qz;
  }
  dist(x: number, z: number) { return this.near(x, z).d; }
}
