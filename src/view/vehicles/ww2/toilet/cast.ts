import { LOW, flesh, jawPull, lidPull, neckHold, normal, onMap, within, type P3 } from './flesh.ts';

export interface Cast { pos: Float32Array; nor: Float32Array; uv: Float32Array; pull: Float32Array; idx: Uint32Array; }
function lines(from: number, to: number, size: (v: number) => number): number[] { const out = [from]; while (out.at(-1)! < to) out.push(out.at(-1)! + size(out.at(-1)!)); return out; }
export function castHead(k = 1): Cast {
  const fine = 0.13 * k, wide = 0.42 * k, near = (d: number) => Math.min(wide, fine + Math.max(0, d) * 0.07);
  const X = lines(-10.4, 10.4, (v) => Math.abs(v) > 6.2 && Math.abs(v) < 8.8 ? fine * 1.5 : near(Math.abs(v) - 5)), Y = lines(LOW - 0.6, 12.4, (v) => Math.min(near(v > 0 ? v - 1.8 : -v - 9.5), v < -9 ? 0.32 * k : 9)), Z = lines(-11.2, 12.6, (v) => v > -2.6 && v < 1.5 ? Math.min(wide, fine * 1.9) : near(5.5 - v));
  const nx = X.length, ny = Y.length, nz = Z.length, B = 8, val = new Float32Array(nx * ny * nz).fill(9), at = (i: number, j: number, l: number) => i + nx * (j + ny * l);
  for (let l = 0; l < nz; l += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const I = Math.min(i + B, nx - 1), J = Math.min(j + B, ny - 1), L = Math.min(l + B, nz - 1), c: P3 = [(X[i] + X[I]) / 2, (Y[j] + Y[J]) / 2, (Z[l] + Z[L]) / 2], r = Math.hypot(X[I] - X[i], Y[J] - Y[j], Z[L] - Z[l]) / 2, d = flesh(...c), skip = Math.abs(d) > r * 1.7 + 1.3;
    for (let n = l; n < Math.min(l + B, nz); n++) for (let m = j; m < Math.min(j + B, ny); m++) for (let o = i; o < Math.min(i + B, nx); o++) val[at(o, m, n)] = skip ? d : flesh(X[o], Y[m], Z[n]);
  }
  const vert = new Int32Array(nx * ny * nz).fill(-1), pos: number[] = [];
  for (let l = 0; l < nz - 1; l++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, n = 0;
    const v = (a: number, b: number, c: number) => val[at(i + a, j + b, l + c)];
    let mask = 0;
    for (let q = 0; q < 8; q++) if (v(q & 1, (q >> 1) & 1, q >> 2) < 0) mask |= 1 << q;
    if (mask === 0 || mask === 255) continue;
    for (let q = 0; q < 8; q++) for (const b of [1, 2, 4]) {
      if (q & b) continue;
      const p = q | b;
      if (!!(mask & (1 << q)) === !!(mask & (1 << p))) continue;
      const A = v(q & 1, (q >> 1) & 1, q >> 2), t = A / (A - v(p & 1, (p >> 1) & 1, p >> 2));
      sx += (q & 1) + (b === 1 ? t : 0); sy += ((q >> 1) & 1) + (b === 2 ? t : 0); sz += (q >> 2) + (b === 4 ? t : 0); n++;
    }
    vert[at(i, j, l)] = pos.length / 3;
    pos.push(X[i] + (sx / n) * (X[i + 1] - X[i]), Y[j] + (sy / n) * (Y[j + 1] - Y[j]), Z[l] + (sz / n) * (Z[l + 1] - Z[l]));
  }
  const quads: number[] = [];
  for (let l = 1; l < nz - 1; l++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = val[at(i, j, l)] < 0;
    const put = (b: boolean, p: number, q: number, r: number, s: number) => { if (a === b) return; const f = [vert[p], vert[q], vert[r], vert[s]]; if (f.some((x) => x < 0)) return; if (a) quads.push(f[0], f[1], f[2], f[0], f[2], f[3]); else quads.push(f[0], f[2], f[1], f[0], f[3], f[2]); };
    put(val[at(i + 1, j, l)] < 0, at(i, j - 1, l - 1), at(i, j, l - 1), at(i, j, l), at(i, j - 1, l));
    put(val[at(i, j + 1, l)] < 0, at(i - 1, j, l - 1), at(i - 1, j, l), at(i, j, l), at(i, j, l - 1));
    put(val[at(i, j, l + 1)] < 0, at(i - 1, j - 1, l), at(i, j - 1, l), at(i, j, l), at(i - 1, j, l));
  }
  const count = pos.length / 3, nor: number[] = [], uv: number[] = [], pull: number[] = [];
  for (let i = 0; i < count; i++) {
    const p = pos.slice(i * 3, i * 3 + 3) as P3;
    for (let s = 0; s < 3; s++) { const n = normal(...p, 0.05), d = Math.max(-0.12, Math.min(0.12, flesh(...p))) * 0.8; for (let c = 0; c < 3; c++) p[c] -= n[c] * d; }
    for (let c = 0; c < 3; c++) pos[i * 3 + c] = p[c];
    nor.push(...normal(...p, 0.07));
    uv.push(...onMap(...p));
    const lid = lidPull(...p);
    pull.push(jawPull(...p), neckHold(p[1]), p[0] < 0 ? -lid : lid);
  }
  const idx: number[] = [], twin = new Map<number, number>(), hidden = new Uint8Array(count), inner = new Map<number, number>();
  for (let i = 0; i < count; i++) hidden[i] = within(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]) ? 1 : 0;
  const copy = (v: number, u: number, w: number) => { for (const [list, z] of [[pos, 3], [nor, 3], [pull, 3]] as const) for (let q = 0; q < z; q++) list.push(list[v * z + q]); uv.push(u, w); return pos.length / 3 - 1; };
  for (let t = 0; t < quads.length; t += 3) {
    const f = quads.slice(t, t + 3), us = f.map((v) => uv[v * 2]);
    if (f.some((v) => hidden[v])) {
      for (const v of f) { let w = inner.get(v); if (w === undefined) inner.set(v, w = copy(v, 0.5 + pos[v * 3] * 0.03, 0.022 + 0.016 * Math.sin(pos[v * 3 + 1] + pos[v * 3 + 2]))); idx.push(w); }
      continue;
    }
    if (Math.max(...us) - Math.min(...us) > 0.5) for (let c = 0; c < 3; c++) if (us[c] < 0.5) {
      let w = twin.get(f[c]);
      if (w === undefined) twin.set(f[c], w = copy(f[c], uv[f[c] * 2] + 1, uv[f[c] * 2 + 1]));
      f[c] = w;
    }
    idx.push(...f);
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), pull: new Float32Array(pull), idx: new Uint32Array(idx) };
}
