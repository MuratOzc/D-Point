import { Rng } from '../../core/math.ts';

export class Noise {
  private readonly p = new Uint8Array(512);
  private readonly gx = new Float64Array(256);
  private readonly gz = new Float64Array(256);
  dx = 0;
  dz = 0;
  constructor(seed: number) {
    const rng = new Rng(seed);
    for (let i = 0; i < 256; i++) {
      this.p[i] = i;
      const a = rng.next() * Math.PI * 2;
      this.gx[i] = Math.cos(a) * 1.55;
      this.gz[i] = Math.sin(a) * 1.55;
    }
    for (let i = 255; i > 0; i--) {
      const j = rng.int(i + 1), t = this.p[i];
      this.p[i] = this.p[j];
      this.p[j] = t;
    }
    for (let i = 0; i < 256; i++) this.p[i + 256] = this.p[i];
  }
  n(x: number, z: number) {
    const p = this.p, gx = this.gx, gz = this.gz;
    const xf = Math.floor(x), zf = Math.floor(z), i = xf & 255, j = zf & 255;
    const u = x - xf, v = z - zf, a = p[i], b = p[i + 1];
    const g00 = p[a + j], g01 = p[a + j + 1], g10 = p[b + j], g11 = p[b + j + 1];
    const su = u * u * u * (u * (u * 6 - 15) + 10), sv = v * v * v * (v * (v * 6 - 15) + 10);
    const n00 = gx[g00] * u + gz[g00] * v, n10 = gx[g10] * (u - 1) + gz[g10] * v;
    const n01 = gx[g01] * u + gz[g01] * (v - 1), n11 = gx[g11] * (u - 1) + gz[g11] * (v - 1);
    const t0 = n00 + (n10 - n00) * su, t1 = n01 + (n11 - n01) * su;
    return t0 + (t1 - t0) * sv;
  }
  d(x: number, z: number) {
    const p = this.p, gx = this.gx, gz = this.gz;
    const xf = Math.floor(x), zf = Math.floor(z), i = xf & 255, j = zf & 255;
    const u = x - xf, v = z - zf, pa = p[i], pb = p[i + 1];
    const g00 = p[pa + j], g01 = p[pa + j + 1], g10 = p[pb + j], g11 = p[pb + j + 1];
    const su = u * u * u * (u * (u * 6 - 15) + 10), sv = v * v * v * (v * (v * 6 - 15) + 10);
    const du = 30 * u * u * (u * (u - 2) + 1), dv = 30 * v * v * (v * (v - 2) + 1);
    const ax = gx[g00], az = gz[g00], bx = gx[g10], bz = gz[g10], cx = gx[g01], cz = gz[g01], ex = gx[g11], ez = gz[g11];
    const a = ax * u + az * v, b = bx * (u - 1) + bz * v, c = cx * u + cz * (v - 1), e = ex * (u - 1) + ez * (v - 1);
    const k = a - b - c + e;
    this.dx = ax + su * (bx - ax) + sv * (cx - ax) + su * sv * (ax - bx - cx + ex) + du * (b - a + sv * k);
    this.dz = az + su * (bz - az) + sv * (cz - az) + su * sv * (az - bz - cz + ez) + dv * (c - a + su * k);
    return a + su * (b - a) + sv * (c - a) + su * sv * k;
  }
  fbm(x: number, z: number, oct: number) {
    let s = 0, a = 0.5;
    for (let o = 0; o < oct; o++) {
      s += a * this.n(x, z);
      const t = 1.6 * x - 1.2 * z + 17.3;
      z = 1.2 * x + 1.6 * z - 9.1;
      x = t;
      a *= 0.5;
    }
    return s;
  }
  ridged(x: number, z: number, oct: number) {
    let s = 0, a = 0.5, gx = 0, gz = 0, prev = 1;
    for (let o = 0; o < oct; o++) {
      const v = this.d(x, z);
      gx += this.dx * a;
      gz += this.dz * a;
      let r = 1 - Math.abs(v) * 1.25;
      if (r < 0) r = 0;
      r *= r;
      s += (a * r * prev) / (1 + 0.55 * (gx * gx + gz * gz));
      prev = r < 1 ? 0.35 + 0.65 * r : 1;
      const t = 1.6 * x - 1.2 * z + 31.7;
      z = 1.2 * x + 1.6 * z + 11.9;
      x = t;
      a *= 0.5;
    }
    return s;
  }
}

export class NoiseTile {
  readonly size = 512;
  readonly data = new Float32Array(512 * 512);
  constructor(noise: Noise, baseCells: number, oct: number, gain = 0.5) {
    const n = this.size;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        let s = 0, a = 1, f = baseCells / n, period = baseCells;
        for (let o = 0; o < oct; o++) {
          s += a * tiled(noise, i * f, j * f, period, 11.37 + o * 41.73);
          a *= gain;
          f *= 2;
          period *= 2;
        }
        this.data[j * n + i] = s;
      }
    }
  }
  at(i: number, j: number) { return this.data[(j & 511) * 512 + (i & 511)]; }
}
function tiled(n: Noise, x: number, z: number, period: number, off: number) {
  const su = smoothEdge(x / period), sv = smoothEdge(z / period);
  const w = (cx: number, cz: number) => n.n(cx * 0.8 + cz * 0.6 + off, cz * 0.8 - cx * 0.6 + off * 1.31), a = w(x, z);
  if (su === 0 && sv === 0) return a;
  const b = su ? w(x - period, z) : a, c = sv ? w(x, z - period) : a, d = su && sv ? w(x - period, z - period) : su ? b : c;
  return (a * (1 - su) + b * su) * (1 - sv) + (c * (1 - su) + d * su) * sv;
}
const smoothEdge = (t: number) => {
  if (t < 0.75) return 0;
  const k = (t - 0.75) * 4;
  return k * k * (3 - 2 * k);
};
export const hash2 = (a: number, b: number, seed: number): number => {
  let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ Math.imul(seed, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
