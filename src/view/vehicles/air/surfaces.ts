import type { V3 } from '../../../core/types/ids.ts';
import { foilAt, foilPoint, secAt, secPoint, type Body, type Foil, type Sec } from '../../../content/air/lines.ts';
import { cross, norm, sub } from './vec.ts';

export type Surf = (u: number, v: number) => { p: V3; n: V3 };

const ARC = 24;
const arc: { sec: Sec | null; q: number; acc: number[] } = { sec: null, q: 0, acc: [] };
function measure(sec: Sec, a0: number) {
  let prev = secPoint(sec, a0), len = 0;
  const acc = [0];
  for (let i = 1; i <= ARC; i++) {
    const p = secPoint(sec, a0 + ((i / ARC) * Math.PI) / 2);
    len += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    acc.push(len);
    prev = p;
  }
  return acc;
}
export function ringAngle(sec: Sec, s: number): number {
  const q = Math.floor(s + 1e-9), f = s - q;
  if (f < 1e-6) return (q * Math.PI) / 2;
  const n = q % 4 < 2 ? sec.n : sec.m;
  if (Math.abs(n - 2) < 0.02 && Math.abs(sec.w - (q % 4 < 2 ? sec.t : sec.b)) < 0.02 * sec.w) return ((q + f) * Math.PI) / 2;
  const a0 = (q * Math.PI) / 2;
  if (arc.sec !== sec || arc.q !== q) Object.assign(arc, { sec, q, acc: measure(sec, a0) });
  const { acc } = arc, want = f * acc[ARC];
  let i = 1;
  while (acc[i] < want && i < ARC) i++;
  const u = (want - acc[i - 1]) / Math.max(1e-9, acc[i] - acc[i - 1]);
  return a0 + (((i - 1 + u) / ARC) * Math.PI) / 2;
}
const field = (s: Sec, x: number, y: number) => {
  const dy = y - s.y, n = dy >= 0 ? s.n : s.m, h = dy >= 0 ? s.t : s.b;
  return (Math.abs(x - s.x) / Math.max(1e-4, s.w)) ** n + (Math.abs(dy) / Math.max(1e-4, h)) ** n;
};
export function bodyNormal(b: Body, s: Sec, p: V3): V3 {
  const dy = p[1] - s.y, dx = p[0] - s.x, n = dy >= 0 ? s.n : s.m, h = dy >= 0 ? s.t : s.b;
  const gx = (n / s.w) * Math.sign(dx) * Math.min(1, Math.abs(dx) / s.w) ** (n - 1), gy = (n / h) * Math.sign(dy) * Math.min(1, Math.abs(dy) / h) ** (n - 1);
  const e = 0.01, z0 = Math.max(b[0].z, s.z - e), z1 = Math.min(b[b.length - 1].z, s.z + e);
  const gz = z1 > z0 ? (field(secAt(b, z1), p[0], p[1]) - field(secAt(b, z0), p[0], p[1])) / (z1 - z0) : 0;
  return norm([gx, gy, Math.max(-60, Math.min(60, gz))]);
}
export const bodySide = (b: Body, z: number, y: number, side: 1 | -1, slope = 0): Surf => (u, v) => {
  const zz = z - side * u, s = secAt(b, zz), yy = y + v + slope * u, dy = yy - s.y;
  const n = dy >= 0 ? s.n : s.m, h = dy >= 0 ? s.t : s.b;
  const x = s.x + side * s.w * Math.max(0, 1 - Math.min(1, Math.abs(dy) / h) ** n) ** (1 / n);
  return { p: [x, yy, zz], n: bodyNormal(b, s, [x, yy, zz]) };
};
export const wingFace = (w: Foil[], x: number, z: number, side: 1 | -1): Surf => (u, v) => {
  const at = (xx: number, zz: number): V3 => {
    let i = 0;
    while (i < w.length - 2 && w[i + 1]!.le[0] < xx) i++;
    const t = i + Math.max(0, Math.min(1, (xx - w[i].le[0]) / (w[i + 1].le[0] - w[i].le[0]))), f = foilAt(w, t);
    const p = foilPoint(f, Math.max(0, Math.min(1, (f.le[2] - zz) / f.c)), side);
    return [xx, p[1], zz];
  };
  const p = at(x + u, z + v), n = norm(cross(sub(at(x + u, z + v + 0.05), p), sub(at(x + u + 0.05, z + v), p)));
  return { p, n: side > 0 === n[1] > 0 ? n : [-n[0], -n[1], -n[2]] };
};
export const finFace = (w: Foil[], y: number, z: number, side: 1 | -1): Surf => (u, v) => {
  const yy = y + v, zz = z - side * u;
  let i = 0;
  while (i < w.length - 2 && w[i + 1].le[1] < yy) i++;
  const t = i + Math.max(0, Math.min(1, (yy - w[i].le[1]) / (w[i + 1].le[1] - w[i].le[1]))), f = foilAt(w, t);
  const p = foilPoint(f, Math.max(0, Math.min(1, (f.le[2] - zz) / f.c)), side);
  return { p, n: [side * f.up[0], side * f.up[1], 0] };
};
export function foilRim(w: Foil[], v0: number, v1: number, c0: number, c1: number, side: 1 | -1): V3[] {
  const n = 6, at = (v: number, x: number) => {
    let i = 0;
    while (i < w.length - 2 && w[i + 1].le[0] < v) i++;
    return foilPoint(foilAt(w, i + (v - w[i].le[0]) / (w[i + 1].le[0] - w[i].le[0])), x, side);
  };
  const row = (x: number) => Array.from({ length: n + 1 }, (_, k) => at(v0 + ((v1 - v0) * k) / n, x));
  return [...row(c0), ...row(c1).reverse()];
}
export function bodyRim(b: Body, z0: number, z1: number, s0: number, s1: number): V3[] {
  const n = 5, at = (z: number, s: number) => { const q = secAt(b, z); return secPoint(q, ringAngle(q, s)); };
  const row = (z: number) => Array.from({ length: n + 1 }, (_, k) => at(z, s0 + ((s1 - s0) * k) / n));
  return [...row(z0), ...row(z1).reverse()];
}
export function roundTip(w: Foil[], drop: number, f = 0.45, pow = 0.75): Foil[] {
  const keep = w.slice(0, w.length - drop), a = keep[keep.length - 1], e = w[w.length - 1], out = [...keep], N = 7;
  for (let i = 1; i <= N; i++) {
    const q = (i / N) * 0.485 * Math.PI, k = Math.sin(q), s = Math.cos(q) ** pow;
    const ch = a.c * s;
    out.push({ ...a, le: [a.le[0] + (e.le[0] - a.le[0]) * k, a.le[1] + (e.le[1] - a.le[1]) * k, a.le[2] - a.c * (1 - s) * f], c: ch, tc: a.tc * (0.55 + 0.45 * s) });
  }
  return out;
}
