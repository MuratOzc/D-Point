import { Vector3 } from 'three';
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js';

type Tris = Float64Array;
type P = [number, number, number];
interface Leaf { lo: P; hi: P; air: number; full: number; gap: number; done?: true; }
export interface CutOptions { cell: readonly [number, number]; most: number; gap: number; corners: number; window?: number; }

function hull(pts: readonly P[]): ConvexHull | null {
  const v = pts.map(([x, y, z], i) => new Vector3(x + 1e-5 * Math.sin(i * 12.9), y + 1e-5 * Math.sin(i * 78.2), z + 1e-5 * Math.sin(i * 37.7)));
  try { const h = new ConvexHull().setFromPoints(v); return h.faces.length > 3 ? h : null; } catch { return null; }
}
function measure(h: ConvexHull): { volume: number; area: number } {
  const o = h.faces[0]!.edge.vertex.point;
  let sum = 0, area = 0;
  for (const f of h.faces) {
    const a = f.edge.vertex.point;
    for (let e = f.edge.next; e.next !== f.edge; e = e.next) { const b = e.vertex.point, c = e.next.vertex.point; sum += new Vector3().subVectors(a, o).dot(new Vector3().crossVectors(new Vector3().subVectors(b, o), new Vector3().subVectors(c, o))) / 6; area += new Vector3().crossVectors(new Vector3().subVectors(b, a), new Vector3().subVectors(c, a)).length() / 2; }
  }
  return { volume: Math.abs(sum), area };
}
const volume = (h: ConvexHull): number => measure(h).volume;
const corners = (h: ConvexHull): P[] => { const s = new Set<Vector3>(); for (const f of h.faces) { let e = f.edge; do { s.add(e.vertex.point); e = e.next; } while (e !== f.edge); } return [...s].map((p) => [p.x, p.y, p.z]); };

function outline(rows: readonly (readonly [at: number, from: number, to: number])[]): [number, number][] {
  const pts: [number, number][] = rows.flatMap(([a, f, t]): [number, number][] => [[a, f], [a, t], [a + 1, f], [a + 1, t]]).sort((p, q) => p[0] - q[0] || p[1] - q[1]), out: [number, number][] = [];
  for (const pass of [pts, [...pts].reverse()]) {
    const from = out.length;
    for (const p of pass) {
      while (out.length >= from + 2) { const a = out[out.length - 2]!, b = out[out.length - 1]!; if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break; out.pop(); }
      out.push(p);
    }
    out.pop();
  }
  return out;
}

class Cells {
  readonly n: P;
  readonly at: P;
  readonly s: number;
  readonly d: Uint8Array;
  constructor(t: Tris, lo: P, hi: P, s: number) {
    this.s = s;
    this.at = [lo[0] - s, lo[1] - s, lo[2] - s];
    this.n = [0, 1, 2].map((k) => Math.ceil((hi[k]! - lo[k]!) / s) + 2) as P;
    this.d = new Uint8Array(this.n[0] * this.n[1] * this.n[2]);
    const step = s / 2.6;
    for (let i = 0; i < t.length; i += 9) {
      const e = (a: number, b: number): number => Math.hypot(t[i + a]! - t[i + b]!, t[i + a + 1]! - t[i + b + 1]!, t[i + a + 2]! - t[i + b + 2]!), m = Math.max(1, Math.ceil(Math.max(e(0, 3), e(3, 6), e(6, 0)) / step));
      for (let u = 0; u <= m; u++) for (let v = 0; u + v <= m; v++) { const w = m - u - v; this.d[this.index([0, 1, 2].map((k) => Math.floor(((t[i + k]! * u + t[i + 3 + k]! * v + t[i + 6 + k]! * w) / m - this.at[k]!) / s)) as P)] = 1; }
    }
    this.fill();
  }
  index([x, y, z]: P): number { return (y * this.n[2] + z) * this.n[0] + x; }
  private fill(): void {
    const { d, n } = this, stack = [0], [nx, ny, nz] = n;
    d[0] = 2;
    while (stack.length) {
      const o = stack.pop()!, x = o % nx, z = Math.floor(o / nx) % nz, y = Math.floor(o / (nx * nz));
      for (const [ok, q] of [[x > 0, o - 1], [x < nx - 1, o + 1], [z > 0, o - nx], [z < nz - 1, o + nx], [y > 0, o - nx * nz], [y < ny - 1, o + nx * nz]] as const) if (ok && !d[q]) { d[q] = 2; stack.push(q); }
    }
    for (let i = 0; i < d.length; i++) d[i] = d[i] === 2 ? 0 : 1;
  }
  leaf(lo: P, hi: P): Leaf | null {
    const { d, n } = this, a: P = [Infinity, Infinity, Infinity], b: P = [-1, -1, -1], pts: P[] = [];
    let full = 0;
    for (let y = lo[1]; y < hi[1]; y++) {
      const rows: [number, number, number][] = [];
      for (let z = lo[2]; z < hi[2]; z++) {
        let from = -1, to = -1;
        for (let x = lo[0], o = (y * n[2] + z) * n[0] + lo[0]; x < hi[0]; x++, o++) if (d[o]) { full++; if (from < 0) from = x; to = x + 1; }
        if (from < 0) continue;
        rows.push([z, from, to]);
        a[0] = Math.min(a[0], from); b[0] = Math.max(b[0], to); a[2] = Math.min(a[2], z); b[2] = Math.max(b[2], z + 1); a[1] = Math.min(a[1], y); b[1] = Math.max(b[1], y + 1);
      }
      if (rows.length) for (const [z, x] of outline(rows)) pts.push([x, y, z], [x, y + 1, z]);
    }
    if (!full) return null;
    const box = (b[0] - a[0]) * (b[1] - a[1]) * (b[2] - a[2]);
    if (box === full) return { lo: a, hi: b, air: 0, full, gap: 0 };
    const h = hull(pts), m = h ? measure(h) : { volume: box, area: Infinity }, air = Math.max(0, m.volume - full);
    return { lo: a, hi: b, air, full, gap: air / m.area };
  }
  cuts({ lo, hi }: Leaf, axis: 0 | 1 | 2): number[] {
    const len = hi[axis] - lo[axis];
    if (len < 2) return [];
    const { d, n } = this, count = new Float64Array(len);
    for (let y = lo[1]; y < hi[1]; y++) for (let z = lo[2]; z < hi[2]; z++) for (let x = lo[0], o = (y * n[2] + z) * n[0] + lo[0]; x < hi[0]; x++, o++) if (d[o]) count[(axis === 0 ? x : axis === 1 ? y : z) - lo[axis]]!++;
    const by = Array.from({ length: len - 1 }, (_, i) => i + 1).sort((p, q) => Math.abs(count[q]! - count[q - 1]!) - Math.abs(count[p]! - count[p - 1]!));
    return [...new Set([...by.slice(0, 6), ...[0.2, 0.35, 0.5, 0.65, 0.8].map((f) => Math.min(len - 1, Math.max(1, Math.round(f * len))))])].map((i) => lo[axis] + i);
  }
}

function clipped(t: Tris, lo: P, hi: P): P[] {
  const out: P[] = [];
  for (let i = 0; i < t.length; i += 9) {
    let q: P[] = [[t[i]!, t[i + 1]!, t[i + 2]!], [t[i + 3]!, t[i + 4]!, t[i + 5]!], [t[i + 6]!, t[i + 7]!, t[i + 8]!]];
    for (let k = 0; k < 3 && q.length; k++) for (const [side, at] of [[1, lo[k]!], [-1, hi[k]!]] as const) {
      const r: P[] = [];
      q.forEach((a, j) => { const b = q[(j + 1) % q.length]!, x = (a[k]! - at) * side, y = (b[k]! - at) * side; if (x >= 0) r.push(a); if (x > 0 !== y > 0 && x !== y) { const f = x / (x - y); r.push([0, 1, 2].map((m) => (m === k ? at : a[m]! + (b[m]! - a[m]!) * f)) as P); } });
      q = r;
    }
    out.push(...q);
  }
  return out;
}
const THIN = 0.02;
export function wrap(pts: readonly P[], most: number): P[] | null {
  if (pts.length < 3) return null;
  let h = hull(pts), c = h ? corners(h) : null;
  if (!h || !c || c.length < 4 || Math.min(...h.faces.map((f) => Math.max(...c!.map(([x, y, z]) => f.constant - (f.normal.x * x + f.normal.y * y + f.normal.z * z))))) < THIN) {
    const fat = pts.flatMap(([x, y, z]): P[] => [[x - THIN / 2, y, z], [x + THIN / 2, y, z], [x, y - THIN / 2, z], [x, y + THIN / 2, z], [x, y, z - THIN / 2], [x, y, z + THIN / 2]]);
    h = hull(fat);
    if (!h) return null;
    c = corners(h);
  }
  const full = volume(h);
  if (c.length > 120) c = c.filter((_, i) => i % Math.ceil(c!.length / 120) === 0);
  while (c.length > 6) {
    let best = -1, least = Infinity;
    for (let i = 0; i < c.length; i++) { const g = hull(c.filter((_, j) => j !== i)), loss = g ? full - volume(g) : Infinity; if (loss < least) { least = loss; best = i; } }
    if (c.length <= most && least > 0.012 * full) break;
    c.splice(best, 1);
  }
  return c;
}

const STAIRS = 0.3;
const LOOSE = 1.6;
export function cut(t: Tris, o: CutOptions): P[][] {
  const lo: P = [Infinity, Infinity, Infinity], hi: P = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < t.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k]!, t[i]!); hi[k] = Math.max(hi[k]!, t[i]!); }
  const cells = new Cells(t, lo, hi, Math.min(o.cell[1], Math.max(o.cell[0], Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 72)));
  const leaves = [cells.leaf([0, 0, 0], cells.n)!], window = (l: Leaf): number => (l.air / Math.min(...l.hi.map((v, k) => v - l.lo[k]!))) * cells.s ** 2;
  while (leaves.length < o.most) {
    leaves.sort((a, b) => (o.window ? window(b) - window(a) : b.air - a.air));
    const i = leaves.findIndex((l) => !l.done && ((l.gap - STAIRS) * cells.s > o.gap || window(l) > (o.window ?? Infinity) || (l.air > LOOSE * l.full && Math.max(...l.hi.map((v, k) => v - l.lo[k]!)) * cells.s > 0.6)));
    if (i < 0) break;
    const l = leaves[i]!;
    let best = -Infinity, pair: Leaf[] = [];
    for (const axis of [0, 1, 2] as const) for (const at of cells.cuts(l, axis)) {
      const two = [cells.leaf(l.lo, l.hi.map((v, k) => (k === axis ? at : v)) as P), cells.leaf(l.lo.map((v, k) => (k === axis ? at : v)) as P, l.hi)].filter((q): q is Leaf => !!q), gain = l.air - two.reduce((s, q) => s + q.air, 0);
      if (gain > best) { best = gain; pair = two; }
    }
    if (pair.length < 2 && best <= 0) { l.done = true; continue; }
    leaves.splice(i, 1, ...pair);
  }
  const out: P[][] = [];
  for (const l of leaves) {
    const m = 0.02 * cells.s, a = l.lo.map((v, k) => cells.at[k]! + v * cells.s - m) as P, b = l.hi.map((v, k) => cells.at[k]! + v * cells.s + m) as P, w = wrap(clipped(t, a, b), o.corners);
    if (w) out.push(w);
  }
  return out;
}
