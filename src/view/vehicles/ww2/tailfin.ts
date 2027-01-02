import type { V3 } from '../../../core/types/ids.ts';
import { type Foil, foilAt, foilPoint } from '../../../content/air/lines.ts';
import { type AirBuilder, cross, norm, sub } from '../air/build.ts';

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
