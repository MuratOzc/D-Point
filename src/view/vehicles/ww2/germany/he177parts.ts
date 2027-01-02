import type { V3 } from '../../../../core/types/ids.ts';
import { HE177_LINES as L } from '../../../../content/ww2/germany/he177.ts';
import { body, secAt } from '../../../../content/air/lines.ts';
import { type AirBuilder, add, cross, norm, sub } from '../../air/build.ts';
import { c, duct, HOT, propeller } from '../../air/details.ts';

export const FRAME = 7.03, SILL = 7.36, SOLID = [2.64, 3.36], X = L.nacelle[0].x, HUB = 0.27;
const spinner: [number, number][] = [[0, 0.72], [0.07, 0.69], [0.15, 0.6], [0.23, 0.46], [0.3, 0.28], [0.345, 0.1], [0.36, -0.04], [0.355, -0.06]];

const TIP = 7.79, UNDER = c(0x84959a);
const reach = (d: number, r: number, n: number) => r * Math.max(0, 1 - Math.min(1, Math.abs(d) / r) ** n) ** (1 / n);
const high = (x: number, z: number, up: 1 | -1) => { const s = secAt(L.fuselage, z); return s.y + up * (up > 0 ? s.t : s.b) * Math.max(0, 1 - Math.min(1, Math.abs(x) / s.w) ** (up > 0 ? s.n : s.m)) ** (1 / (up > 0 ? s.n : s.m)); };
const wide = (y: number, z: number) => { const s = secAt(L.fuselage, z), up = y >= s.y; return reach(y - s.y, up ? s.t : s.b, up ? s.n : s.m) / (up ? s.t : s.b) * s.w; };
const ease = (z0: number, z1: number, n: number) => Array.from({ length: n + 1 }, (_, i) => z0 + (z1 - z0) * Math.sin((i / n) * (Math.PI / 2)));
function front(closed: (z: number) => boolean): number {
  let a = FRAME, e = TIP;
  for (let i = 0; i < 24; i++) { const m = (a + e) / 2; if (closed(m)) e = m; else a = m; }
  return a;
}
function level(y: number): V3[] {
  const z = front((q) => wide(y, q) < 0.002), side = ease(FRAME, z, 9).map((q): V3 => [wide(y, q), y, q]);
  return [...side, ...side.slice(0, -1).reverse().map(([x, h, q]): V3 => [-x, h, q])];
}
const LEAN = 0.2, BACK = FRAME - 1;
function upright(k: number, foot: number): V3[] {
  const x = (z: number) => k * (z - BACK), z1 = front((q) => Math.abs(x(q)) >= secAt(L.fuselage, q).w);
  const half = (from: number, up: 1 | -1) => ease(from, z1, 9).map((q): V3 => [x(q), high(x(q), q, up), q]);
  return [...half(FRAME, 1), ...half(foot, -1).reverse().slice(1)];
}
function bar(b: AirBuilder, path: V3[], w: number): void {
  const mid: V3 = [0, 0.13, 6.9];
  b.sweep(path.map((p, i) => {
    const t = norm(sub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)])), out = norm(cross(cross(t, norm(sub(p, mid))), t)), side = norm(cross(t, out));
    return [[w, 0.008], [w, -0.024], [-w, -0.024], [-w, 0.008]].map(([e, o]) => add(add(p, side, e / 2), out, o));
  }), {});
}
export function noseFrames(b: AirBuilder): void {
  const depth = 0.03;
  b.bow(L.fuselage, FRAME + 0.03, 0.08, { range: [-0.52, 2.52], depth, seg: 12 });
  b.bow(L.fuselage, SILL, 0.05, { range: [2.6, 3.4], depth, seg: 12 });
  for (const s of SOLID) b.rail(L.fuselage, s, FRAME, SILL + 0.02, 0.05, { depth, step: 0.09 });
  for (const [y, w] of [[0.68, 0.036], [0.3, 0.05], [-0.13, 0.036], [-0.45, 0.036]]) bar(b, level(y), w);
  for (const [k, foot] of [[LEAN, SILL], [LEAN * 2.6, FRAME]]) for (const s of [1, -1]) bar(b, upright(s * k, foot), 0.036);
  const low = [...ease(front((q) => high(0, q, 1) < 0.3), TIP, 4).map((q): V3 => [0, high(0, q, 1), q]), ...ease(SILL, TIP, 8).reverse().slice(1).map((q): V3 => [0, high(0, q, -1), q])];
  bar(b, low, 0.03);
}

export function engine(b: AirBuilder, side: 1 | -1): void {
  const n = L.nacelle, y = HUB;
  duct(b, n, 2.52, 0.4, { shrink: 0.9, lipR: 0.04 });
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; b.rod(c(0x3a3f3f), [X + Math.cos(a) * 0.36, y + Math.sin(a) * 0.36, 2.29], [X + Math.cos(a) * 0.5, y + Math.sin(a) * 0.5, 2.27], 0.016, 0.016, 5); }
  propeller(b, [X, y, 2.62], { r: 2.26, blades: 4, chord: 0.42, root: 0.24, twist: [56, 22], blade: 0x20261f, tip: 0x20261f, spinner, spinStyle: { color: 0x1d211f }, dir: side });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, w = Math.PI / 17, at = (q: number, r: number, z: number): V3 => [X + Math.cos(q) * r, y + Math.sin(q) * r, z];
    b.slab([at(a - w, 0.672, 1.68), at(a + w, 0.672, 1.68), at(a + w, 0.725, 1.44), at(a - w, 0.725, 1.44)], 0.012, Math.sin(a) < -0.3 ? UNDER : {});
  }
  for (const e of [1, -1]) for (const up of [0.3, -0.16]) for (let i = 0; i < 6; i++) {
    const z = 1.38 - i * 0.085, s = secAt(n, z), r = reach(y + up - s.y, y + up > s.y ? s.t : s.b, up > 0 ? s.n : s.m) / (y + up > s.y ? s.t : s.b) * s.w;
    b.tube(c(0x4a3a30, HOT.soot), [[X + e * (r - 0.06), y + up, z], [X + e * (r + 0.05), y + up, z - 0.02], [X + e * (r + 0.1), y + up, z - 0.08]], 0.03, 6, 2);
  }
  const chin = body([[1.86, -0.5, 0.17, 0.16, 0.17], [1.6, -0.5, 0.19, 0.16, 0.19], [1.1, -0.52, 0.17, 0.12, 0.17], [0.5, -0.5, 0.1, 0.05, 0.1]], X);
  b.loft(chin, { ...UNDER, seg: 7 });
  duct(b, chin, 1.86, 0.3, { shrink: 0.88, lipR: 0.02 });
  for (const e of [1, -1]) {
    const scoop = body([[1.34, 0.06, 0.13, 0.11, 0.11, 3], [1, 0.06, 0.15, 0.13, 0.13, 3], [0.6, 0.06, 0.1, 0.08, 0.1, 3]], X + e * 0.98);
    b.loft(scoop, { ...UNDER, seg: 5 });
    duct(b, scoop, 1.34, 0.2, { shrink: 0.86, lipR: 0.016 });
  }
  const oil = body([[1.24, 0.03, 0.34, 0.08, 0.16, 4], [0.9, 0.01, 0.36, 0.06, 0.2, 4], [0.2, -0.01, 0.3, 0.05, 0.1, 3]], 6.75);
  b.loft(oil, { ...UNDER, seg: 6, capR: { mat: 'dark' } });
  duct(b, oil, 1.24, 0.25, { shrink: 0.88, lipR: 0.02 });
}
