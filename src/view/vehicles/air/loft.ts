import type { V3 } from '../../../core/types/ids.ts';
import { secAt, secPoint, type Body } from '../../../content/air/lines.ts';
import { rgba, type Geo, type Pen, type RGBA, type Style } from './pen.ts';
import { bodyNormal, ringAngle } from './surfaces.ts';
import { add, cross, mix, norm } from './vec.ts';

export interface LoftOpts extends Style {
  z0?: number; z1?: number;
  seg?: number; step?: number;
  cuts?: number[];
  range?: [number, number];
  surf?: string;
  sCuts?: number[];
  cell?: (z: number, s: number, p: V3) => string | null;
  paint?: (z: number, s: number, p: V3) => Style | null;
  skip?: (z: number, s: number, p: V3) => boolean;
  inside?: boolean;
  offset?: number;
  capF?: Style; capR?: Style;
}
export interface BowOpts extends Style { range?: [number, number]; out?: number; depth?: number; seg?: number; lean?: number; }
export interface RailOpts extends Style { out?: number; depth?: number; step?: number; }

export function skinLoft(pen: Pen, body: Body, o: LoftOpts) {
  const lo = o.z0 ?? body[0].z, hi = o.z1 ?? body[body.length - 1].z;
  const step = o.step ?? 0.3;
  const eps = 1e-4;
  const keys = [...new Set([lo, hi, ...body.map((s) => s.z), ...(o.cuts ?? [])])].filter((z) => z >= lo - eps && z <= hi + eps).sort((a, b) => a - b);
  const zs = [keys[0]];
  for (let i = 1; i < keys.length; i++) {
    const d = keys[i] - keys[i - 1];
    if (d < 1e-3) continue;
    const n = Math.max(d < 0.12 ? 1 : 2, Math.ceil(d / step));
    for (let k = 1; k <= n; k++) zs.push(keys[i - 1] + (d * k) / n);
  }
  const [ra, rb] = o.range ?? [0, 4];
  const cols = Math.max(4, Math.round((o.seg ?? 12) * (rb - ra)));
  const base: Style = { mat: o.mat, color: o.color, a: o.a };
  const sgn = o.inside ? -1 : 1;
  const turn = Array.from({ length: cols + 1 }, (_, j) => ra + ((rb - ra) * j) / cols);
  for (const c of o.sCuts ?? []) {
    let best = 1;
    for (let k = 1; k < cols; k++) if (Math.abs(turn[k] - c) < Math.abs(turn[best] - c)) best = k;
    turn[best] = c;
  }
  const rings = zs.map((z) => {
    const s = secAt(body, z), pts: V3[] = [], ns: V3[] = [];
    for (const q of turn) {
      const n = bodyNormal(body, s, secPoint(s, ringAngle(s, q)));
      pts.push(add(secPoint(s, ringAngle(s, q)), n, o.offset ?? 0));
      ns.push([n[0] * sgn, n[1] * sgn, n[2] * sgn]);
    }
    return { z, pts, ns };
  });
  const memo = new Map<string, number>();
  const at = (g: Geo, i: number, j: number, c: RGBA, key: string): number => {
    const k = `${i},${j},${key}`;
    let id = memo.get(k);
    if (id === undefined) memo.set(k, (id = pen.vert(g, rings[i].pts[j], rings[i].ns[j], c)));
    return id;
  };
  for (let i = 0; i < zs.length - 1; i++) {
    for (let j = 0; j < cols; j++) {
      const z = (zs[i] + zs[i + 1]) / 2, s = (turn[j] + turn[j + 1]) / 2;
      const mid = mix(rings[i].pts[j], rings[i + 1].pts[j + 1], 0.5);
      if (o.skip?.(z, s, mid)) continue;
      const slot = o.cell?.(z, s, mid) ?? pen.slot, g = pen.geo(o.mat ?? 'paint', slot);
      const st = o.paint?.(z, s, mid) ?? base, c = rgba({ ...st, mat: o.mat }), key = `${st.color ?? ''}/${st.a ?? ''}/${slot}`;
      const a = at(g, i, j, c, key), b = at(g, i, j + 1, c, key), d = at(g, i + 1, j + 1, c, key), e = at(g, i + 1, j, c, key);
      if (o.inside) { pen.tri(g, a, d, b); pen.tri(g, a, e, d); } else { pen.tri(g, a, b, d); pen.tri(g, a, d, e); }
    }
  }
  const cap = (st: Style | undefined, i: number, dir: 1 | -1): void => {
    if (!st) return;
    const cg = pen.geo(st.mat ?? 'paint'), r = rings[i], n: V3 = [0, 0, dir * sgn], c = rgba(st);
    const s = secAt(body, r.z), mid = pen.vert(cg, [s.x, s.y + (s.t - s.b) / 2, r.z], n, c);
    const ids = r.pts.map((p) => pen.vert(cg, p, n, c));
    for (let j = 0; j < cols; j++) if ((dir > 0) !== !!o.inside) pen.tri(cg, mid, ids[j], ids[j + 1]); else pen.tri(cg, mid, ids[j + 1], ids[j]);
  };
  cap(o.capF, zs.length - 1, 1);
  cap(o.capR, 0, -1);
}
export function bowRings(body: Body, z: number, width: number, o: BowOpts): V3[][] {
  const [a, b] = o.range ?? [0, 2], n = Math.max(6, Math.round((o.seg ?? 14) * (b - a)));
  const ring = (k: number): V3[] => {
    const s = a + ((b - a) * k) / n;
    const pt = (dz: number, out: number): V3 => {
      const sec = secAt(body, z + dz), p0 = secPoint(sec, ringAngle(sec, s)), nn = bodyNormal(body, sec, p0);
      const p = add(p0, nn, out);
      return [p[0], p[1], p[2] + (o.lean ?? 0) * (p[1] - sec.y)];
    };
    const w = width / 2, up = o.out ?? 0.008, dn = -(o.depth ?? 0.03);
    return [pt(-w, up), pt(w, up), pt(w, dn), pt(-w, dn)];
  };
  return Array.from({ length: n + 1 }, (_, k) => ring(k));
}
export function railRings(body: Body, s: number, z0: number, z1: number, width: number, o: RailOpts): V3[][] {
  const n = Math.max(3, Math.ceil(Math.abs(z1 - z0) / (o.step ?? 0.12)));
  return Array.from({ length: n + 1 }, (_, k) => {
    const z = z0 + ((z1 - z0) * k) / n, sec = secAt(body, z);
    const p = secPoint(sec, ringAngle(sec, s)), nn = bodyNormal(body, sec, p), side = norm(cross([0, 0, 1], nn));
    const w = width / 2, up = o.out ?? 0.008, dn = -(o.depth ?? 0.03);
    return [add(add(p, nn, up), side, -w), add(add(p, nn, up), side, w), add(add(p, nn, dn), side, w), add(add(p, nn, dn), side, -w)];
  });
}
