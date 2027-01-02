import type { V3 } from '../../../../core/types/ids.ts';
import { B29_LINES as L } from '../../../../content/ww2/usa/b29.ts';
import { body, type Body, type Foil, foilAt, foilPoint, secAt, secPoint } from '../../../../content/air/lines.ts';
import { type AirBuilder, cross, type LoftOpts, norm, ringAngle, sub } from '../../air/build.ts';
import { c, darken, HOT } from '../../air/details.ts';

const TAU = Math.PI * 2;
export const CAP = 10.06, GREEN = 0x59633f;

function deck(b: AirBuilder, y: number, z0: number, z1: number) {
  const n = 6, wide = (z: number) => { const s = secAt(L.fuselage, z); return s.w * (1 - ((s.y - y) / s.b) ** s.m) ** (1 / s.m) - 0.05; }, at = (i: number) => z0 + ((z1 - z0) * i) / n;
  for (let i = 0; i < n; i++) b.poly([[wide(at(i)), y, at(i)], [-wide(at(i)), y, at(i)], [-wide(at(i + 1)), y, at(i + 1)], [wide(at(i + 1)), y, at(i + 1)]], [0, y + 1, at(i)], c(darken(GREEN, 0.6)));
}

const ROWS: [s0: number, s1: number, columns: number][] = [[0.24, 0.5667, 4], [0.6, 0.7667, 3], [0.8, 0.985, 2]];
const COLUMNS: [z0: number, z1: number][] = [[9.47, 10], [8.93, 9.38], [8.42, 8.83], [7.92, 8.32]];
const pane = (z: number, s: number) => { const q = Math.min(s, 2 - s); return s < 2 && ROWS.some(([a, b, n]) => q > a && q < b && COLUMNS.slice(0, n).some(([d, e]) => z > d && z < e)); };
const CUTS = { cuts: COLUMNS.flat(), sCuts: ROWS.flatMap(([a, b]) => [a, b, 2 - a, 2 - b]) };

export function noseSkin(b: AirBuilder, from: number, doors: Pick<LoftOpts, 'cuts' | 'sCuts' | 'cell'>): void {
  b.loft(L.fuselage, { surf: 'fuselage', z0: from, z1: CAP, seg: 30, step: 0.4, cell: doors.cell, cuts: [...CUTS.cuts, ...doors.cuts!], sCuts: [...CUTS.sCuts, ...doors.sCuts!], skip: pane });
}
export function nose(b: AirBuilder): void {
  const depth = 0.03;
  b.loft(L.fuselage, { z0: CAP, mat: 'clear', seg: 12, step: 0.14 });
  b.loft(L.fuselage, { z0: 7.9, z1: CAP, mat: 'clear', offset: -0.014, seg: 30, step: 0.6, range: [0, 2], ...CUTS, skip: (z, s) => !pane(z, s) });
  b.loft(L.fuselage, { z0: 6.4, z1: CAP, mat: 'decal', color: GREEN, inside: true, offset: -0.05, seg: 30, step: 0.8, range: [-0.5, 2.5], ...CUTS, skip: pane, capR: c(darken(GREEN, 0.8)) });
  deck(b, -0.52, 6.45, 9.95);
  b.bow(L.fuselage, CAP + 0.01, 0.07, { range: [0, 4], depth, seg: 14 });
  b.bow(L.fuselage, 10.545, 0.035, { range: [0, 4], depth, seg: 10 });
  for (const s of [1, 0.36, 1.64, -0.5, 2.5, -0.87, 2.87]) b.rail(L.fuselage, s, CAP, 10.55, 0.045, { depth, step: 0.08 });
}

function level(w: Foil[], y: number): Foil {
  let i = 0;
  while (i < w.length - 2 && w[i + 1].le[1] < y) i++;
  return foilAt(w, i + (y - w[i].le[1]) / (w[i + 1].le[1] - w[i].le[1]));
}
export function tailFin(b: AirBuilder, w: Foil[], hinge: number, [lo, hi]: [lo: number, hi: number], slit = 0.025): void {
  const top = w[w.length - 1].le[1];
  const ys = (from: number, to: number) => [...new Set([from, ...w.map((f) => f.le[1]).flatMap((y, i, a) => (i ? [(y + a[i - 1]) / 2, y] : [y])).filter((y) => y > from + 0.02 && y < to - 0.02), to])];
  const share = (y: number, gap = 0) => { const f = level(w, y); return (f.le[2] - hinge + gap) / f.c; };
  const side = (rows: number[], from: (y: number) => number, to: (y: number) => number, s: 1 | -1, n: number) => {
    const at = (y: number, k: number): V3 => { const a = Math.sqrt(from(y)), e = Math.sqrt(to(y)); return foilPoint(level(w, Math.min(top, y)), (a + (e - a) * k) ** 2, s); };
    const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
    rows.forEach((y, i) => {
      for (let j = 0; j <= n; j++) {
        const k = j / n, d = 0.02, y0 = Math.max(rows[0], y - 0.05), y1 = Math.min(top, y + 0.05);
        const along = sub(at(y, Math.min(1, k + d)), at(y, Math.max(0, k - d))), up = sub(at(y1, k), at(y0, k)), m = norm(cross(along, up)), o = m[0] * s < 0 ? -1 : 1;
        const lead: V3 = k === 0 && from(y) === 0 ? norm([0, along[2] === 0 ? 0 : up[2] * -1, up[1]]) : [m[0] * o, m[1] * o, m[2] * o];
        pos.push(...at(y, k)); nor.push(...lead); col.push(0, 0, 0, 0);
        if (i && j) { const q = i * (n + 1) + j, p = q - n - 1, f = s > 0 ? [p - 1, p, q, p - 1, q, q - 1] : [p - 1, q, p, p - 1, q - 1, q]; idx.push(...f); }
      }
    });
    b.raw('paint', pos, nor, col, idx, [0, 0, 0]);
  };
  const strip = (rows: number[], x: (y: number) => number, dir: 1 | -1, dark: boolean) => {
    for (let i = 1; i < rows.length; i++) {
      const [f, g] = [level(w, rows[i - 1]), level(w, rows[i])], p = foilPoint(f, x(rows[i - 1]), 1);
      b.poly([p, foilPoint(f, x(rows[i - 1]), -1), foilPoint(g, x(rows[i]), -1), foilPoint(g, x(rows[i]), 1)], [0, p[1], p[2] + dir], dark ? { mat: 'dark' } : {});
    }
  };
  const lid = (y: number, x0: number, dir: 1 | -1, dark: boolean) => {
    const f = level(w, y), ks = Array.from({ length: 7 }, (_, i) => x0 + ((1 - x0) * i) / 6);
    b.poly([...ks.map((k) => foilPoint(f, k, 1)), ...ks.reverse().map((k) => foilPoint(f, k, -1))], [0, y + dir, hinge], dark ? { mat: 'dark' } : {});
  };
  const mid = ys(lo, hi), none = () => 0, all = () => 1;
  b.on('fin', 'fin', () => {
    for (const s of [1, -1] as const) { side(ys(w[0].le[1], lo), none, all, s, 14); side(mid, none, (y) => share(y), s, 11); side(ys(hi, top), none, all, s, 12); }
    strip(mid, (y) => share(y), -1, true);
    lid(lo, share(lo), 1, true);
    lid(hi, share(hi), -1, true);
    b.node('rudder', [0, lo, hinge], [0, 1, 0], 0.35, () => {
      const own = [lo + slit * 0.8, ...mid.slice(1, -1), hi - slit * 0.8], x = (y: number) => share(y, slit);
      for (const s of [1, -1] as const) side(own, x, all, s, 7);
      strip(own, x, 1, false);
      lid(own[0], x(own[0]), -1, false);
      lid(own[own.length - 1], x(own[own.length - 1]), 1, false);
    });
  });
}

const HOOD = body([[-16.9, 1.3, 0.16, 0.5, 0.2, 3], [-17.4, 1.3, 0.33, 0.74, 0.2, 3.4], [-17.9, 1.3, 0.41, 0.83, 0.2, 4], [-18.88, 1.3, 0.4, 0.8, 0.2, 4]]);
const hoodPane = (z: number, s: number) => { const q = Math.min(s, 2 - s); return q > 0.24 && q < 0.6 && ((z > -18.83 && z < -18.5) || (z > -18.42 && z < -18.08)); };
export const HOOD_GAP = (z: number, s: number) => z < -17.95 && z > -18.85 && s > 0.45 && s < 1.55;
export function hood(b: AirBuilder): void {
  const at = { range: [0, 2] as [number, number], seg: 15, step: 0.25, cuts: [-18.83, -18.5, -18.42, -18.08], sCuts: [0.24, 0.6, 1.4, 1.76] };
  b.loft(HOOD, { surf: 'hood', ...at, skip: hoodPane });
  b.outer(() => {
    b.loft(HOOD, { mat: 'clear', offset: -0.01, ...at, skip: (z, s) => !hoodPane(z, s), capR: { mat: 'clear' } });
    b.loft(HOOD, { mat: 'decal', color: GREEN, inside: true, offset: -0.025, ...at, skip: hoodPane });
    b.bow(HOOD, -18.86, 0.05, { range: [0, 2], depth: 0.05, seg: 9 });
    b.tube({}, [[0, 1.45, -18.885], [0, 2.1, -18.885]], 0.018, 6, 1);
    deck(b, 0.62, -18.8, -17.9);
  });
}

export function cowlFace(b: AirBuilder, n: Body, [x, y, z]: V3): void {
  const s = secAt(n, z), R = 0.52, N = 44, rim = (k: number, dz: number): V3[] => Array.from({ length: N }, (_, i) => { const p = secPoint(s, (i / N) * TAU); return [s.x + (p[0] - s.x) * k, s.y + (p[1] - s.y) * k, z + dz]; });
  const hole = (r: number, dz: number): V3[] => Array.from({ length: N }, (_, i) => [x + Math.cos((i / N) * TAU) * r, y + Math.sin((i / N) * TAU) * r, z + dz]);
  b.rings([rim(1, 0), rim(0.97, 0.035), rim(0.9, 0.05), hole(R + 0.02, 0.04), hole(R, 0.015), hole(R - 0.005, -0.05)], {}, false);
  const wall = Array.from({ length: 24 }, (_, i) => (i / 24) * TAU), pt = (a: number, r: number, zz: number): V3 => [x + Math.cos(a) * r, y + Math.sin(a) * r, zz];
  wall.forEach((a, i) => { const e = wall[(i + 1) % 24]; b.poly([pt(a, R, z - 0.04), pt(e, R, z - 0.04), pt(e, R, z - 0.75), pt(a, R, z - 0.75)], [x, y, z - 0.4], { mat: 'dark' }); });
  b.poly(wall.map((a) => pt(a, R, z - 0.72)), [x, y, z], { mat: 'dark' });
  const arc = Array.from({ length: 13 }, (_, i) => -Math.PI / 2 - 0.82 + (1.64 * i) / 12), low = (a: number, r: number, zz: number): V3 => [x + Math.cos(a) * r * 0.92, y - 0.03 + Math.sin(a) * r * 1.12, zz];
  const mouth = [...arc.map((a) => low(a, 0.56 + 0.005, z + 0.056)), ...[...arc].reverse().map((a) => low(a, 0.66 + 0.09 * Math.cos((a + Math.PI / 2) * 1.7), z + 0.056))];
  for (let i = 0; i < 12; i++) b.poly([mouth[i], mouth[i + 1], mouth[24 - i], mouth[25 - i]], [x, y - 0.6, z + 1], c(0x141514));
}
export function turbo(b: AirBuilder, n: Body, z: number): void {
  const s = secAt(n, z);
  for (const e of [1, -1] as const) {
    const y = s.y - 0.38, x = s.x + e * s.w * 0.95;
    b.sphere({}, [x - e * 0.07, y, z], 0.26, [0.62, 0.78, 1.55], 14);
    b.cyl(c(0x5b4a3e, HOT.soot), [x + e * 0.075, y - 0.01, z - 0.14], 0.12, 0.12, 0.07, [0, (e * Math.PI) / 2 - e * 0.35, 0], 16);
    b.disc(c(0x15120f, HOT.soot), [x + e * 0.118, y - 0.01, z - 0.155], 0.095, [0, (e * Math.PI) / 2 - e * 0.35, 0], 16);
    for (let i = 0; i < 6; i++) {
      const zz = z + 0.52 + i * 0.1, q = secAt(n, zz), lo = y - 0.2, hi = y + 0.02 - i * 0.035, side = (yy: number, d: number): V3 => { const dy = Math.abs(yy - q.y) / q.b; return [q.x + e * (q.w * (1 - dy ** q.m) ** (1 / q.m) + 0.006), yy, zz + d]; };
      b.poly([side(lo, 0), side(hi, 0), side(hi, 0.045), side(lo, 0.045)], [q.x + e * 9, y, zz], c(0x1a1b1b));
    }
  }
}
export function cowlFlaps(b: AirBuilder, n: Body, z: number): void {
  const a = secAt(n, z), e = secAt(n, z - 0.4);
  for (let i = 0; i < 16; i++) {
    const s0 = -0.72 + (i / 16) * 3.44, s1 = s0 + 0.2, out = (v: V3, k: number): V3 => [a.x + (v[0] - a.x) * k, a.y + (v[1] - a.y) * k, v[2]];
    const q = [secPoint(a, ringAngle(a, s0)), secPoint(a, ringAngle(a, s1)), secPoint(e, ringAngle(e, s1)), secPoint(e, ringAngle(e, s0))];
    b.slab([out(q[0], 1.006), out(q[1], 1.006), out(q[2], 1.035), out(q[3], 1.035)], 0.012);
  }
}
