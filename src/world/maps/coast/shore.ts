import { bilinear, clamp, grid, lerp, segDist, smooth, type Pt } from '../../terrain/grid.ts';
import { Noise } from '../../terrain/noise.ts';
import { Path } from '../../design/path.ts';

export const QUAYS = [[-680, -5, 120, 235], [-890, -50, 92, 20]] as const;
export const BREAKWATER: readonly Pt[] = [{ x: -790, z: -232 }, { x: -925, z: -262 }, { x: -1030, z: -205 }, { x: -1088, z: -90 }, { x: -1100, z: 34 }];
export const SOUTH_MOLE: readonly Pt[] = [{ x: -790, z: 222 }, { x: -905, z: 226 }, { x: -972, z: 176 }];
export const MOLE_HALF = 7;

const COAST: readonly (readonly [z: number, x: number])[] = [
  [-2300, -1010], [-1950, -1040], [-1650, -960], [-1400, -985], [-1200, -1090], [-1050, -1235], [-940, -1335], [-860, -1318], [-770, -1190], [-680, -1010], [-600, -925], [-520, -915], [-430, -850], [-320, -778], [-250, -735],
  [0, -705], [250, -728], [320, -772], [420, -812], [540, -868], [660, -940], [740, -1030], [810, -1180], [880, -1310], [960, -1300], [1060, -1170], [1200, -1040], [1400, -960], [1650, -985], [1950, -1050], [2300, -1010],
];
const box = (x: number, z: number, cx: number, cz: number, hx: number, hz: number) => {
  const ax = Math.abs(x - cx) - hx, az = Math.abs(z - cz) - hz;
  return ax > 0 || az > 0 ? -Math.hypot(Math.max(0, ax), Math.max(0, az)) : -Math.max(ax, az);
};
const chain = (x: number, z: number, pts: readonly Pt[]) => {
  let d = Infinity;
  for (let i = 1; i < pts.length; i++) d = Math.min(d, segDist(x, z, pts[i - 1], pts[i]));
  return d;
};

export class Curve {
  private readonly t: Float64Array;
  private readonly from: number;
  private readonly step: number;
  constructor(pts: readonly (readonly [number, number])[], step: number, blur: number) {
    this.from = pts[0][0];
    this.step = step;
    const n = Math.ceil((pts.at(-1)![0] - this.from) / step) + 1, raw = new Float64Array(n);
    for (let i = 0, k = 0; i < n; i++) {
      const v = this.from + i * step;
      while (k < pts.length - 2 && v > pts[k + 1][0]) k++;
      const a = pts[k], b = pts[k + 1];
      raw[i] = lerp(a[1], b[1], clamp((v - a[0]) / (b[0] - a[0]), 0, 1));
    }
    const r = Math.round(blur / step);
    this.t = raw.map((_, i) => {
      let s = 0, w = 0;
      for (let q = -r; q <= r; q++) { const k = r + 1 - Math.abs(q); s += k * raw[clamp(i + q, 0, n - 1)]; w += k; }
      return s / w;
    });
  }
  at(v: number) {
    const f = clamp((v - this.from) / this.step, 0, this.t.length - 1.001), i = f | 0, u = f - i;
    return this.t[i] * (1 - u) + this.t[i + 1] * u;
  }
}

const SEA_X = new Curve(COAST, 4, 30);

export class Shore {
  readonly n: Noise;
  private readonly g = grid(2304, 8);
  private readonly sdf: Float32Array;
  constructor(seed: number) {
    this.n = new Noise(seed * 17 + 3);
    this.sdf = this.measure();
  }
  beach(z: number) { return Math.max(smooth(272, 330, z) * (1 - smooth(716, 762, z)), 0.9 * smooth(-618, -590, z) * (1 - smooth(-540, -512, z))); }
  private readonly sea = { z: NaN, x: 0, at: NaN, k: 0 };
  protected coastX(z: number) {
    const { sea } = this;
    if (z !== sea.z) { sea.z = z; sea.x = this.shoreX(z); }
    return sea.x;
  }
  private shoreX(z: number) {
    const a = Math.abs(z), k = smooth(2100, 3600, a);
    return lerp(SEA_X.at(z), -1040 + 420 * Math.sin(z / 1900 + 1.1) + 130 * Math.sin(z / 610), k) - 3200 * smooth(8500, 15000, z) + 900 * smooth(9000, 16000, -z);
  }
  private measure(): Float32Array {
    const { n, cell, half } = this.g, d = new Float32Array(n * n), line: Pt[] = [];
    for (let z = -2560; z <= 2560; z += 5) {
      const wild = 1 - this.beach(z) * 0.85;
      line.push({ x: this.coastX(z) + wild * (13 * this.n.n(z / 46, 3.3) + 7 * this.n.n(z / 19, 8.1)), z: z + wild * 5 * this.n.n(z / 23, 41) });
    }
    const path = new Path(line, 208);
    for (let j = 0; j < n; j++) {
      const z = j * cell - half, far = this.reach(z);
      for (let i = 0; i < n; i++) {
        const x = i * cell - half, p = path.near(x, z), rough = (x - this.coastX(z)) * far, k = p.d === Infinity ? 1 : smooth(110, 205, p.d);
        d[j * n + i] = k >= 1 ? rough : lerp(-p.side * p.d, rough, k);
      }
    }
    return d;
  }
  private reach(z: number) {
    const { sea } = this;
    if (z !== sea.at) { sea.at = z; sea.k = 1 / Math.hypot(1, (this.shoreX(z + 60) - this.shoreX(z - 60)) / 120); }
    return sea.k;
  }
  natural(x: number, z: number) { return Math.abs(x) < 2296 && Math.abs(z) < 2296 ? bilinear(this.sdf, this.g, x, z) : (x - this.coastX(z)) * this.reach(z); }
  quay(x: number, z: number) {
    if (x < -1250 || x > -480 || z < -420 || z > 390) return -1e4;
    let d = -1e4;
    for (const [cx, cz, hx, hz] of QUAYS) d = Math.max(d, box(x, z, cx, cz, hx, hz));
    return Math.max(d, MOLE_HALF - chain(x, z, BREAKWATER), MOLE_HALF - 1.5 - chain(x, z, SOUTH_MOLE));
  }
  wharf(x: number, z: number) { const [cx, cz, hx, hz] = QUAYS[0]; return box(x, z, cx, cz, hx, hz); }
  xOfShore(z: number, d: number) { return this.coastX(z) + d / this.reach(z); }
  shore(x: number, z: number) { return Math.max(this.natural(x, z), this.quay(x, z)); }
}
