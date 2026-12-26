import type { ArmorPlate } from '../../core/types/armour.ts';
import type { V3 } from '../../core/types/ids.ts';
import { centroid, mirror, plate, polyNormal, type PlateSpec } from '../blueprint.ts';

export interface Sec { z: number; x: number; y: number; w: number; t: number; b: number; n: number; m: number; }
export type SecRow = [z: number, y: number, w: number, t: number, b: number, n?: number, m?: number, x?: number];
export type Body = Sec[];
export const body = (rows: SecRow[], x = 0): Body => rows
  .map(([z, y, w, t, b, n = 2, m = n, dx = x]): Sec => ({ z, x: dx, y, w, t, b, n, m }))
  .sort((p, q) => p.z - q.z);

const FIELDS = ['x', 'y', 'w', 't', 'b', 'n', 'm'] as const;
export function secAt(s: Body, z: number): Sec {
  const last = s.length - 1;
  if (z <= s[0].z) return { ...s[0], z };
  if (z >= s[last].z) return { ...s[last], z };
  let i = 0;
  while (s[i + 1].z < z) i++;
  const a = s[i], b = s[i + 1], h = b.z - a.z, u = (z - a.z) / h;
  const p = s[i - 1], q = s[i + 2];
  const out: Sec = { ...a, z };
  for (const f of FIELDS) {
    const d = (b[f] - a[f]) / h;
    const d0 = p ? (a[f] - p[f]) / (a.z - p.z) : d, d1 = q ? (q[f] - b[f]) / (q.z - b.z) : d;
    const tan = (l: number, r: number, hl: number, hr: number) => (l * r <= 0 ? 0 : (3 * (hl + hr)) / ((2 * hr + hl) / l + (hr + 2 * hl) / r));
    const m0 = p ? tan(d0, d, a.z - p.z, h) : d, m1 = q ? tan(d, d1, h, q.z - b.z) : d;
    const u2 = u * u, u3 = u2 * u;
    out[f] = (2 * u3 - 3 * u2 + 1) * a[f] + (u3 - 2 * u2 + u) * h * m0 + (3 * u2 - 2 * u3) * b[f] + (u3 - u2) * h * m1;
  }
  return out;
}
export function secPoint(s: Sec, a: number): V3 {
  const c = Math.cos(a), d = Math.sin(a);
  const e = 2 / (d >= 0 ? s.n : s.m);
  return [s.x + s.w * Math.sign(c) * Math.abs(c) ** e, s.y + (d >= 0 ? s.t : s.b) * Math.sign(d) * Math.abs(d) ** e, s.z];
}

export interface Foil { le: V3; c: number; tc: number; inc: number; camber: number; up: V3; }
export type FoilRow = [x: number, y: number, z: number, c: number, tc: number, inc?: number, camber?: number];
export const wing = (rows: FoilRow[]): Foil[] => rows.map(([x, y, z, c, tc, inc = 0, camber = 0.015]) => ({ le: [x, y, z], c, tc, inc, camber, up: [0, 1, 0] }));
export const fin = (rows: FoilRow[]): Foil[] => {
  const a = rows[0], b = rows[rows.length - 1];
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
  return rows.map(([x, y, z, c, tc]) => ({ le: [x, y, z], c, tc, inc: 0, camber: 0, up: [dy / l, -dx / l, 0] }));
};
const thick = (x: number) => 5 * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
export function foilPoint(f: Foil, x: number, side: 1 | -1): V3 {
  const h = (side * thick(x) * f.tc + f.camber * 4 * x * (1 - x)) * f.c;
  const a = (f.inc * Math.PI) / 180, back = x * f.c;
  const along = -back * Math.cos(a), lift = h - back * Math.sin(a);
  return [f.le[0] + f.up[0] * lift, f.le[1] + f.up[1] * lift, f.le[2] + along + f.up[2] * lift];
}
export function foilAt(w: Foil[], t: number): Foil {
  const i = Math.max(0, Math.min(w.length - 2, Math.floor(t))), u = t - i, a = w[i], b = w[i + 1];
  const m = (p: number, q: number) => p + (q - p) * u;
  return {
    le: [m(a.le[0], b.le[0]), m(a.le[1], b.le[1]), m(a.le[2], b.le[2])],
    c: m(a.c, b.c), tc: m(a.tc, b.tc), inc: m(a.inc, b.inc), camber: m(a.camber, b.camber),
    up: [m(a.up[0], b.up[0]), m(a.up[1], b.up[1]), m(a.up[2], b.up[2])],
  };
}

function skin(id: string, q: [V3, V3, V3, V3], spec: PlateSpec, inside: V3) {
  const n = polyNormal(q), c = centroid(q);
  const off = Math.max(...q.map((v) => Math.abs((v[0] - c[0]) * n[0] + (v[1] - c[1]) * n[1] + (v[2] - c[2]) * n[2])));
  const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const ring = q.filter((v, i) => dist(v, q[(i + 1) % 4]) > 0.004);
  if (ring.length < 3) return [];
  if (ring.length === 3 || off < 0.004) return [plate(id, 'hull', ring, spec, inside)];
  return [plate(`${id}a`, 'hull', [q[0], q[1], q[2]], spec, inside), plate(`${id}b`, 'hull', [q[0], q[2], q[3]], spec, inside)];
}
const SKIN = (o: PlateSpec): PlateSpec => ({ mat: 'structural', hidden: true, ...o });

export function bodyShell(prefix: string, b: Body, zs: number[], spec: PlateSpec | ((bay: number, seg: number) => PlateSpec | null), seg = 8, caps: { front?: PlateSpec; rear?: PlateSpec } = {}): ArmorPlate[] {
  const cuts = [...zs].sort((p, q) => q - p);
  const rings = cuts.map((z) => {
    const s = secAt(b, z);
    return { s, pts: Array.from({ length: seg }, (_, i) => secPoint(s, ((i + 0.5) / seg) * Math.PI * 2)) };
  });
  const out: ArmorPlate[] = [];
  for (let i = 0; i < rings.length - 1; i++) {
    const f = rings[i], r = rings[i + 1], mid: V3 = [(f.s.x + r.s.x) / 2, (f.s.y + r.s.y) / 2, (f.s.z + r.s.z) / 2];
    for (let k = 0; k < seg; k++) {
      const sp = typeof spec === 'function' ? spec(i, k) : spec;
      if (!sp) continue;
      const j = (k + 1) % seg;
      out.push(...skin(`${prefix}_${i}_${k}`, [r.pts[k]!, r.pts[j]!, f.pts[j]!, f.pts[k]!], SKIN(sp), mid));
    }
  }
  const cap = (at: (typeof rings)[number], sp: PlateSpec | undefined, tag: string, dz: number): void => {
    if (sp && at.s.w > 0.05) out.push(plate(`${prefix}_${tag}`, 'hull', at.pts, SKIN(sp), [at.s.x, at.s.y, at.s.z + dz]));
  };
  cap(rings[0], caps.front, 'front', -1);
  cap(rings[rings.length - 1], caps.rear, 'rear', 1);
  return out;
}
export function wingShell(prefix: string, w: Foil[], spec: PlateSpec): ArmorPlate[] {
  const out: ArmorPlate[] = [];
  const RIDGE = 0.32;
  for (let i = 0; i < w.length - 1; i++) {
    const a = w[i], b = w[i + 1];
    const la = foilPoint(a, 0, 1), lb = foilPoint(b, 0, 1), ta = foilPoint(a, 1, 1), tb = foilPoint(b, 1, 1);
    const inside = centroid([la, lb, ta, tb, foilPoint(a, RIDGE, 1), foilPoint(a, RIDGE, -1), foilPoint(b, RIDGE, 1), foilPoint(b, RIDGE, -1)]);
    for (const side of [1, -1] as const) {
      const ra = foilPoint(a, RIDGE, side), rb = foilPoint(b, RIDGE, side), tag = side > 0 ? 't' : 'b';
      const eps = 1e-3 * side, lift = (p: V3, f: Foil): V3 => [p[0] + f.up[0] * eps, p[1] + f.up[1] * eps, p[2]];
      out.push(...skin(`${prefix}_${i}${tag}f`, [lift(la, a), lift(lb, b), rb, ra], SKIN(spec), inside));
      out.push(...skin(`${prefix}_${i}${tag}r`, [ra, rb, lift(tb, b), lift(ta, a)], SKIN(spec), inside));
    }
  }
  const e = w[w.length - 1]!;
  const tip: V3[] = [foilPoint(e, 0, 1), foilPoint(e, RIDGE, 1), foilPoint(e, 1, 1), foilPoint(e, RIDGE, -1)];
  if (e.c * e.tc > 0.03) out.push(plate(`${prefix}_tip`, 'hull', tip, SKIN(spec), foilPoint(w[0]!, 0.4, 1)));
  return out;
}
export const pair = (ps: ArmorPlate[]): ArmorPlate[] => ps.flatMap((p) => {
  const l = { ...p, id: `${p.id}_l` };
  return [l, mirror(l)];
});

export interface AirLines {
  fuselage: Body;
  wing: Foil[];
  tailplane: Foil[];
  fin: Foil[];
}
