import type { V3 } from '../../src/core/types/ids.ts';

export interface Soup { pos: ArrayLike<number>; idx: ArrayLike<number>; look: ArrayLike<number>; both?: ArrayLike<number>; }
export interface Fault { kind: 'hole' | 'fight'; area: number; at: V3; dir: V3; look: number; other: number; gap: number; }
export interface ViewOptions {
  dirs: readonly V3[];
  res: number;
  floor: number;
  layer: number;
  slack: number;
}

const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export function around(n: number, elevations: readonly number[]): V3[] {
  const out: V3[] = elevations.flatMap((e, k) => Array.from({ length: n }, (_, i): V3 => { const a = ((i + 0.31 + k * 0.37) / n) * Math.PI * 2, c = Math.cos((e * Math.PI) / 180); return [Math.sin(a) * c, -Math.sin((e * Math.PI) / 180), Math.cos(a) * c]; }));
  out.push(unit([0.03, -1, 0.02]));
  return out;
}

const N = 640;
const front = new Float32Array(N * N), back = new Float32Array(N * N), who = new Int32Array(N * N), whoBack = new Int32Array(N * N), mark = new Uint8Array(N * N), rival = new Int32Array(N * N), near = new Float32Array(N * N);

export function inspect(s: Soup, o: ViewOptions): Fault[] {
  const { pos, idx } = s, tris = idx.length / 3, out: Fault[] = [], nx = new Float32Array(tris), ny = new Float32Array(tris), nz = new Float32Array(tris), px = new Float32Array(pos.length / 3), py = new Float32Array(px.length), pz = new Float32Array(px.length);
  for (let t = 0; t < tris; t++) {
    const a = idx[t * 3]! * 3, b = idx[t * 3 + 1]! * 3, c = idx[t * 3 + 2]! * 3, n = unit(cross([pos[b]! - pos[a]!, pos[b + 1]! - pos[a + 1]!, pos[b + 2]! - pos[a + 2]!], [pos[c]! - pos[a]!, pos[c + 1]! - pos[a + 1]!, pos[c + 2]! - pos[a + 2]!]));
    nx[t] = n[0]; ny[t] = n[1]; nz[t] = n[2];
  }
  for (const d of o.dirs) {
    const r = unit(cross(d, Math.abs(d[1]) > 0.98 ? [0, 0, 1] : [0, 1, 0])), u = cross(r, d), up = d[1] > 0.01, least = up ? 2 + (3 * d[1]) / Math.hypot(d[0], d[2]) : o.floor;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < px.length; i++) {
      const a = pos[i * 3], b = pos[i * 3 + 1], c = pos[i * 3 + 2];
      px[i] = a * r[0] + b * r[1] + c * r[2]; py[i] = a * u[0] + b * u[1] + c * u[2]; pz[i] = a * d[0] + b * d[1] + c * d[2];
      if (b < least - 0.3) continue;
      x0 = Math.min(x0, px[i]); x1 = Math.max(x1, px[i]); y0 = Math.min(y0, py[i]); y1 = Math.max(y1, py[i]);
    }
    if (!(x1 > x0) || !(y1 > y0)) continue;
    const step = Math.max(0.004, Math.max(x1 - x0, y1 - y0) / Math.min(o.res, N - 2)), w = Math.min(N, Math.ceil((x1 - x0) / step) + 1), h = Math.min(N, Math.ceil((y1 - y0) / step) + 1), size = w * h;
    front.fill(Infinity, 0, size); back.fill(Infinity, 0, size); who.fill(-1, 0, size); whoBack.fill(-1, 0, size); mark.fill(0, 0, size); near.fill(Infinity, 0, size);
    const draw = (pass: 0 | 1) => {
      for (let t = 0; t < tris; t++) {
        const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2], facing = nx[t] * d[0] + ny[t] * d[1] + nz[t] * d[2], shown = facing < 0 || !!s.both?.[t];
        if (Math.abs(facing) < 0.02 || (pass && !shown)) continue;
        const ax = (px[a] - x0) / step, ay = (py[a] - y0) / step, bx = (px[b] - x0) / step, by = (py[b] - y0) / step, cx = (px[c] - x0) / step, cy = (py[c] - y0) / step, area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        if (Math.abs(area) < 1e-6) continue;
        const i0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), i1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx))), j0 = Math.max(0, Math.ceil(Math.min(ay, by, cy))), j1 = Math.min(h - 1, Math.floor(Math.max(ay, by, cy))), ya = pos[a * 3 + 1], yb = pos[b * 3 + 1], yc = pos[c * 3 + 1];
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const q = ((bx - i) * (cy - j) - (by - j) * (cx - i)) / area, e = ((cx - i) * (ay - j) - (cy - j) * (ax - i)) / area, f = 1 - q - e;
          if (q < 0 || e < 0 || f < 0 || q * ya + e * yb + f * yc < least) continue;
          const k = j * w + i, z = q * pz[a] + e * pz[b] + f * pz[c];
          if (!pass) { if (shown) { if (z < front[k]) { front[k] = z; who[k] = t; } } else if (z < back[k]) { back[k] = z; whoBack[k] = t; } continue; }
          const m = who[k], gap = (z - front[k]) * Math.abs(facing);
          if (m === t || m < 0 || gap > o.layer || gap >= near[k] || s.look[t] === s.look[m] || Math.abs(nx[t] * nx[m] + ny[t] * ny[m] + nz[t] * nz[m]) < 0.9998 || back[k] < front[k] - o.slack) continue;
          near[k] = gap; rival[k] = t; mark[k] = 2;
        }
      }
    };
    draw(0);
    for (let k = 0; k < size; k++) if (back[k] < front[k] - o.slack) mark[k] = 1;
    draw(1);
    for (const kind of [1, 2] as const) {
      const sum = new Map<number, { n: number; i: number; j: number; k: number; gap: number }>();
      for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
        const k = j * w + i;
        if (mark[k] !== kind || mark[k - 1] !== kind || mark[k + 1] !== kind || mark[k - w] !== kind || mark[k + w] !== kind) continue;
        const key = kind === 1 ? s.look[whoBack[k]] : Math.min(s.look[who[k]], s.look[rival[k]]) * 65536 + Math.max(s.look[who[k]], s.look[rival[k]]), e = sum.get(key);
        if (!e) sum.set(key, { n: 1, i, j, k, gap: near[k] }); else { e.n++; e.i += i; e.j += j; e.gap = Math.min(e.gap, near[k]); if (e.n % 7 === 0) e.k = k; }
      }
      for (const e of sum.values()) {
        const j = Math.floor(e.k / w), i = e.k - j * w, x = x0 + i * step, y = y0 + j * step, z = kind === 1 ? back[e.k] : front[e.k], a = kind === 1 ? whoBack[e.k] : who[e.k];
        out.push({ kind: kind === 1 ? 'hole' : 'fight', area: e.n * step * step, at: [r[0] * x + u[0] * y + d[0] * z, r[1] * x + u[1] * y + d[1] * z, r[2] * x + u[2] * y + d[2] * z], dir: d, look: s.look[a], other: kind === 1 ? -1 : s.look[rival[e.k]], gap: kind === 1 ? 0 : e.gap });
      }
    }
  }
  const worst = new Map<string, Fault>();
  for (const f of out) { const key = `${f.kind}${f.look < f.other ? `${f.look}:${f.other}` : `${f.other}:${f.look}`}`, e = worst.get(key); if (!e || f.area > e.area) worst.set(key, f); }
  return [...worst.values()].sort((a, b) => b.area - a.area);
}
