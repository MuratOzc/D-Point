import type { Crater } from '../../core/types/state.ts';
import type { MapProp } from '../types.ts';
import { Noise, hash2 } from './noise.ts';

export interface IceSpec {
  y: number; thick: number;
  crushT: number; hp: number;
  fields: readonly { x: number; z: number; half: number }[];
  inside(x: number, z: number): number;
}
export interface Floe {
  prop: MapProp | null;
  pts: number[];
}
interface Field { x0: number; z0: number; half: number; n: number; sx: Float64Array; sz: Float64Array; floe: Int32Array; }

const PITCH = 2.6, BEYOND = 2, SAMPLE = 0.5, WARP = new Noise(9173);
export const seams = { n: 0, floe: new Int32Array(24), gap: new Float64Array(24) };
const at = new Int32Array(25), d2 = new Float64Array(25);

export class IceSheet {
  readonly y: number;
  readonly thick: number;
  readonly crushT: number;
  readonly floes: Floe[] = [];
  readonly holes: Crater[] = [];
  readonly spec: IceSpec;
  private readonly fields: Field[];
  constructor(spec: IceSpec, seed: number, add: (x: number, z: number, hx: number, hz: number) => MapProp) {
    this.spec = spec;
    this.y = spec.y;
    this.thick = spec.thick;
    this.crushT = spec.crushT;
    this.fields = spec.fields.map(({ x, z, half }, k) => {
      const n = Math.ceil((2 * half) / PITCH) + 4, x0 = x - (n * PITCH) / 2, z0 = z - (n * PITCH) / 2, f: Field = { x0, z0, half: (n * PITCH) / 2, n, sx: new Float64Array(n * n), sz: new Float64Array(n * n), floe: new Int32Array(n * n).fill(-1) };
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const o = j * n + i, few = 0.3 + 0.35 * WARP.n(i / 4.3 + k * 31, j / 4.3);
        if (hash2(i, j, seed + k * 7 + 90) < few) continue;
        f.sx[o] = x0 + (i + 0.1 + 0.8 * hash2(i, j, seed + k * 7 + 91)) * PITCH;
        f.sz[o] = z0 + (j + 0.1 + 0.8 * hash2(i, j, seed + k * 7 + 92)) * PITCH;
        f.floe[o] = this.floes.push({ prop: null, pts: [] }) - 1;
      }
      return f;
    });
    for (const f of this.fields) for (let z = f.z0 + PITCH; z < f.z0 + 2 * f.half - PITCH; z += SAMPLE) for (let x = f.x0 + PITCH; x < f.x0 + 2 * f.half - PITCH; x += SAMPLE) {
      const k = this.floeAt(x, z);
      if (k >= 0) this.floes[k].pts.push(x, z);
    }
    for (const f of this.floes) {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, most = -Infinity;
      for (let i = 0; i < f.pts.length; i += 2) { const x = f.pts[i], z = f.pts[i + 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); most = Math.max(most, spec.inside(x, z)); }
      if (most > -BEYOND) f.prop = add((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0 + SAMPLE) / 2, (z1 - z0 + SAMPLE) / 2);
      else f.pts.length = 0;
    }
  }
  floeAt(x: number, z: number, reach = 0) {
    seams.n = 0;
    const f = this.fields.find((q) => x > q.x0 && z > q.z0 && x < q.x0 + 2 * q.half && z < q.z0 + 2 * q.half);
    if (!f) return -1;
    // Any stronger and the ground folds over itself: floes would have islands.
    const px = x + 0.42 * WARP.n(x / 1.7, z / 1.7) + 0.06 * WARP.n(x / 0.47 + 7, z / 0.47), pz = z + 0.42 * WARP.n(x / 1.7 + 40, z / 1.7 + 9) + 0.06 * WARP.n(x / 0.47 + 3, z / 0.47 + 50);
    const ci = Math.floor((px - f.x0) / PITCH), cj = Math.floor((pz - f.z0) / PITCH);
    let n = 0, best = Infinity, own = 0;
    for (let j = Math.max(0, cj - 2); j <= Math.min(f.n - 1, cj + 2); j++) for (let i = Math.max(0, ci - 2); i <= Math.min(f.n - 1, ci + 2); i++) {
      const o = j * f.n + i;
      if (f.floe[o] < 0) continue;
      const dx = px - f.sx[o], dz = pz - f.sz[o], d = dx * dx + dz * dz;
      if (d < best) { best = d; own = n; }
      at[n] = o; d2[n++] = d;
    }
    if (!n) return -1;
    if (reach > 0) for (let q = 0; q < n; q++) if (q !== own) {
      const a = at[own], b = at[q], gap = (d2[q] - best) / (2 * Math.hypot(f.sx[a] - f.sx[b], f.sz[a] - f.sz[b]));
      if (gap < reach) { seams.floe[seams.n] = f.floe[b]; seams.gap[seams.n++] = gap; }
    }
    return f.floe[at[own]];
  }
  carries(x: number, z: number, gone: ReadonlySet<number>) {
    const k = this.floeAt(x, z), p = k < 0 ? null : this.floes[k].prop;
    return p && !gone.has(p.id) && this.depth(x, z) < 0 ? p : null;
  }
  depth(x: number, z: number, holes: readonly Crater[] = this.holes) {
    let best = -Infinity;
    for (const h of holes) {
      const dx = x - h.x, dz = z - h.z, reach = h.radius * 1.2 + 1;
      if (dx > reach || dx < -reach || dz > reach || dz < -reach) continue;
      best = Math.max(best, rim(h, Math.atan2(dz, dx)) - Math.hypot(dx, dz));
    }
    return best;
  }
  left(p: MapProp) {
    const f = this.floes.find((q) => q.prop === p);
    if (!f) return 1;
    let n = 0;
    for (let i = 0; i < f.pts.length; i += 2) if (this.depth(f.pts[i], f.pts[i + 1]) < 0) n++;
    return n / (f.pts.length / 2);
  }
}
export function rim(h: Crater, a: number): number {
  const s = Math.round(h.x * 10) * 0.731 + Math.round(h.z * 10) * 0.417;
  return h.radius * (1 + 0.055 * Math.sin(3 * a + s) + 0.045 * Math.sin(5 * a + s * 1.7) + 0.035 * Math.sin(8 * a + s * 2.3) + 0.02 * Math.sin(17 * a + s * 3.1));
}
