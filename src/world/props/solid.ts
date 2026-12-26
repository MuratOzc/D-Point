import type { V3 } from '../../core/types/ids.ts';

export interface Part { readonly pts: Float64Array; readonly faces: Float64Array; readonly lo: V3; readonly hi: V3; }
export interface Solid { parts: readonly Part[]; lo: V3; hi: V3; }

const FLAT = 0.003;
function facesOf(pts: Float64Array): Float64Array {
  const n = pts.length / 3, faces: number[] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
    const ax = pts[i * 3], ay = pts[i * 3 + 1], az = pts[i * 3 + 2], ux = pts[j * 3] - ax, uy = pts[j * 3 + 1] - ay, uz = pts[j * 3 + 2] - az, vx = pts[k * 3] - ax, vy = pts[k * 3 + 1] - ay, vz = pts[k * 3 + 2] - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-7) continue;
    nx /= l; ny /= l; nz /= l;
    const d = nx * ax + ny * ay + nz * az;
    let most = 0, least = 0;
    for (let q = 0; q < n && (most <= FLAT || least >= -FLAT); q++) { const e = nx * pts[q * 3] + ny * pts[q * 3 + 1] + nz * pts[q * 3 + 2] - d; most = Math.max(most, e); least = Math.min(least, e); }
    for (const s of [1, -1]) {
      if (s > 0 ? most > FLAT : least < -FLAT) continue;
      const a = nx * s, b = ny * s, c = nz * s, e = d * s;
      let known = false;
      for (let q = 0; q < faces.length && !known; q += 4) known = faces[q] * a + faces[q + 1] * b + faces[q + 2] * c > 0.9998 && Math.abs(faces[q + 3] - e) < 0.02;
      if (!known) faces.push(a, b, c, e);
    }
  }
  return new Float64Array(faces);
}
class Hull implements Part {
  readonly pts: Float64Array;
  readonly lo: V3;
  readonly hi: V3;
  private known: Float64Array | null = null;
  constructor(pts: Float64Array, lo: V3, hi: V3) { this.pts = pts; this.lo = lo; this.hi = hi; }
  get faces(): Float64Array { return (this.known ??= facesOf(this.pts)); }
}
export function part(pts: Float64Array): Part {
  const lo: [number, number, number] = [Infinity, Infinity, Infinity], hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pts.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k]!, pts[i]!); hi[k] = Math.max(hi[k]!, pts[i]!); }
  return new Hull(pts, lo, hi);
}
export function solid(parts: readonly Part[]): Solid {
  const all = (k: number, f: (...v: number[]) => number, side: 'lo' | 'hi'): number => f(...parts.map((p) => p[side][k]));
  return { parts, lo: [all(0, Math.min, 'lo'), all(1, Math.min, 'lo'), all(2, Math.min, 'lo')], hi: [all(0, Math.max, 'hi'), all(1, Math.max, 'hi'), all(2, Math.max, 'hi')] };
}
export function boxPart(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Part {
  return { pts: new Float64Array([x0, y0, z0, x1, y0, z0, x0, y1, z0, x1, y1, z0, x0, y0, z1, x1, y0, z1, x0, y1, z1, x1, y1, z1]), faces: new Float64Array([1, 0, 0, x1, -1, 0, 0, -x0, 0, 1, 0, y1, 0, -1, 0, -y0, 0, 0, 1, z1, 0, 0, -1, -z0]), lo: [x0, y0, z0], hi: [x1, y1, z1] };
}

export const struck = { part: 0, face: 0, out: 0 };
const ins: number[] = [], outs: number[] = [];
const JOINT = 0.35;
export function castSolid(s: Solid, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number {
  let best = max, hit = false, n = 0;
  for (let i = 0; i < s.parts.length; i++) {
    const { faces, lo, hi } = s.parts[i];
    if (Math.max(ox, ox + dx * max) < lo[0] || Math.min(ox, ox + dx * max) > hi[0] || Math.max(oy, oy + dy * max) < lo[1] || Math.min(oy, oy + dy * max) > hi[1] || Math.max(oz, oz + dz * max) < lo[2] || Math.min(oz, oz + dz * max) > hi[2]) continue;
    let a = -Infinity, b = Infinity, face = -1;
    for (let f = 0; f < faces.length; f += 4) {
      const v = faces[f] * dx + faces[f + 1] * dy + faces[f + 2] * dz, e = faces[f + 3] - faces[f] * ox - faces[f + 1] * oy - faces[f + 2] * oz;
      if (Math.abs(v) < 1e-12) { if (e < 0) { b = -1; break; } continue; }
      const t = e / v;
      if (v < 0) { if (t > a) { a = t; face = f; } } else if (t < b) b = t;
      if (a > b) break;
    }
    if (a > b || a < 0 || face < 0) continue;
    ins[n] = a; outs[n++] = b;
    if (a < best) { best = a; hit = true; struck.part = i; struck.face = face; }
  }
  if (!hit) return -1;
  let out = best, on = true;
  while (on) { on = false; for (let i = 0; i < n; i++) if (ins[i]! <= out + JOINT && outs[i]! > out) { out = outs[i]!; on = true; } }
  struck.out = out;
  return best;
}
