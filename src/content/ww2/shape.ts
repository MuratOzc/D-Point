import type { ArmorPlate, CrewDef, CrewRole, ModuleDef, ModuleType, PartGroup } from '../../core/types/armour.ts';
import type { V3 } from '../../core/types/ids.ts';
import { centroid, plate, polyNormal, ringPlates, withMirror, type PlateSpec } from '../blueprint.ts';

export interface Edge { y: number; o: number; lo: number; hi: number; }
export interface Inset extends PlateSpec { id: string; name: string; lo: number; hi: number; v0: number; v1: number; }

export function panel(id: string, group: PartGroup, axis: 'x' | 'z', a: Edge, b: Edge, spec: PlateSpec, insets: Inset[] = [], inside?: V3): ArmorPlate[] {
  const mix = (p: number, q: number, t: number) => p + (q - p) * t;
  const at = (c: number, v: number): V3 => (axis === 'x' ? [c, mix(a.y, b.y, v), mix(a.o, b.o, v)] : [mix(a.o, b.o, v), mix(a.y, b.y, v), c]);
  const cuts = [...new Set([0, 1, ...insets.flatMap((i) => [i.v0, i.v1])])].sort((p, q) => p - q);
  const out: ArmorPlate[] = [];
  let n = 0;
  for (let r = 0; r + 1 < cuts.length; r++) {
    const v0 = cuts[r], v1 = cuts[r + 1];
    const row = insets.filter((i) => i.v0 <= v0 + 1e-6 && i.v1 >= v1 - 1e-6).sort((p, q) => p.lo - q.lo);
    const lines: [number, number][] = [[mix(a.lo, b.lo, v0), mix(a.lo, b.lo, v1)]];
    for (const i of row) lines.push([i.lo, i.lo], [i.hi, i.hi]);
    lines.push([mix(a.hi, b.hi, v0), mix(a.hi, b.hi, v1)]);
    for (let k = 0; k < lines.length; k += 2) {
      const l = lines[k]!, h = lines[k + 1]!;
      if (h[0] - l[0] < 1e-4 && h[1] - l[1] < 1e-4) continue;
      out.push(plate(n ? `${id}_${n}` : id, group, [at(l[0], v0), at(h[0], v0), at(h[1], v1), at(l[1], v1)], { name: id.replaceAll('_', ' '), ...spec }, inside));
      n++;
    }
  }
  for (const i of insets) out.push(plate(i.id, group, [at(i.lo, i.v0), at(i.hi, i.v0), at(i.hi, i.v1), at(i.lo, i.v1)], i, inside));
  return out;
}

export const both = (list: ArmorPlate[]): ArmorPlate[] => list.flatMap((p) => withMirror({ ...p, id: p.id.endsWith('_l') ? p.id : `${p.id}_l` }));

export function ringDeck(id: string, group: PartGroup, y: number, outer: [number, number][], c: [number, number], r: number, spec: PlateSpec, up = true, seg = 16): ArmorPlate[] {
  const turn = Math.PI * 2;
  const norm = (a: number) => ((a % turn) + turn) % turn;
  const corners = outer.map((p) => norm(Math.atan2(p[1] - c[1], p[0] - c[0])));
  const apart = (a: number, b: number) => { const g = Math.abs(a - b); return Math.min(g, turn - g); };
  const spokes = Array.from({ length: seg }, (_, i) => (i / seg) * turn);
  const rays = [
    ...corners.map((a) => ({ a, inner: spokes.find((s) => apart(s, a) < 0.03) ?? a })),
    ...spokes.filter((s) => corners.every((k) => apart(s, k) >= 0.03)).map((a) => ({ a, inner: a })),
  ].sort((p, q) => p.a - q.a);
  const rim = (a: number): [number, number] => {
    const half = turn / seg / 2, rr = (r * Math.cos(half)) / Math.cos((a % (half * 2)) - half);
    return [c[0] + Math.cos(a) * rr, c[1] + Math.sin(a) * rr];
  };
  const hit = (a: number): [number, number] => {
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    let best = Infinity;
    outer.forEach((p, i) => {
      const q = outer[(i + 1) % outer.length];
      const [ex, ez] = [q[0] - p[0], q[1] - p[1]];
      const det = dx * ez - dz * ex;
      if (Math.abs(det) < 1e-9) return;
      const t = ((p[0] - c[0]) * ez - (p[1] - c[1]) * ex) / det, u = ((p[0] - c[0]) * dz - (p[1] - c[1]) * dx) / det;
      if (t > 0 && u > -1e-6 && u < 1 + 1e-6) best = Math.min(best, t);
    });
    return [c[0] + dx * best, c[1] + dz * best];
  };
  return rays.map((s, i) => {
    const e = rays[(i + 1) % rays.length], p = hit(s.a), q = hit(e.a), [m, n] = [rim(e.inner), rim(s.inner)];
    return plate(`${id}_${i}`, group, [[p[0], y, p[1]], [q[0], y, q[1]], [m[0], y, m[1]], [n[0], y, n[1]]], spec, [c[0], y + (up ? -1 : 1), c[1]]);
  });
}

export type Half = [x: number, z: number][];
export interface Section { y: number | number[]; pts: Half; }
export function ringOf(s: Section): V3[] {
  const left = s.pts.map((p, i): V3 => [p[0], typeof s.y === 'number' ? s.y : s.y[i]!, p[1]]);
  return [...left, ...[...left].reverse().filter((p) => p[0] > 1e-6).map((p): V3 => [-p[0], p[1], p[2]])];
}
// Collar and underside must share one polygon that clears the deck hole, or shells slip between hull and turret.
export function turretBase(r: number, y: number, ring0: V3[], collar: PlateSpec, under: PlateSpec): ArmorPlate[] {
  const rc = r / Math.cos(Math.PI / 16) + 0.004;
  const loop = ring0.map((p): [number, number] => [p[0], p[2]]);
  return [
    ...(y > 0.001 ? ringPlates('turret_collar', 'turret', [0, 0, 0], rc, rc, y, 16, { name: 'Turret ring', hidden: true, ...collar }, 'y') : []),
    ...ringDeck('turret_under', 'turret', y, loop, [0, 0], rc, { name: 'Turret underside', ...under }, false),
  ];
}

export type SpecAt = (segment: number, level: number, c: V3) => PlateSpec | null;
const flatQuad = (q: V3[]) => {
  const n = polyNormal(q), c = centroid(q);
  return q.every((v) => Math.abs((v[0] - c[0]) * n[0] + (v[1] - c[1]) * n[1] + (v[2] - c[2]) * n[2]) < 1e-6);
};
// Warped quads must stay split into triangles, or rays slip between neighbouring plates.
export function loftPlates(prefix: string, group: PartGroup, rings: V3[][], spec: SpecAt, inside: V3): ArmorPlate[] {
  const out: ArmorPlate[] = [];
  for (let l = 0; l + 1 < rings.length; l++) {
    const lo = rings[l], hi = rings[l + 1];
    lo.forEach((p, i) => {
      const j = (i + 1) % lo.length;
      const q = [p, lo[j], hi[j], hi[i]];
      const s = spec(i, l, centroid(q));
      if (!s) return;
      const id = `${prefix}_${l}_${i}`;
      if (flatQuad(q)) out.push(plate(id, group, q, s, inside));
      else out.push(plate(id, group, [q[0]!, q[1]!, q[2]!], s, inside), plate(`${id}b`, group, [q[0]!, q[2]!, q[3]!], s, inside));
    });
  }
  return out;
}
export function strips(prefix: string, group: PartGroup, half: V3[], spec: (i: number) => PlateSpec, inside: V3): ArmorPlate[] {
  const out: ArmorPlate[] = [];
  for (let i = 0; i + 1 < half.length; i++) {
    const a = half[i], b = half[i + 1];
    const vs = [a, b, [-b[0], b[1], b[2]], [-a[0], a[1], a[2]]].filter((v, k, all): v is V3 => all.findIndex((w) => Math.hypot(w[0] - v[0], w[2] - v[2]) < 1e-6) === k);
    if (vs.length > 2) out.push(plate(`${prefix}_${i}`, group, vs, spec(i), inside));
  }
  return out;
}

export function insetHalf(half: Half, off: number[]): Half {
  const ring = ringOf({ y: 0, pts: half }).map((p): [number, number] => [p[0], p[2]]);
  const n = ring.length, h = half.length;
  const edge = (i: number): [number, number] => { const k = ((i % n) + n) % n; return [k, (k + 1) % n]; };
  const offAt = (i: number) => {
    const k = ((i % n) + n) % n;
    if (k === n - 1) return off[0];
    if (k < h - 1) return off[k + 1];
    const shared = half[h - 1][0] < 1e-6;
    if (!shared && k === h - 1) return off[h];
    return off[n - 1 - k];
  };
  const line = (i: number): { p: [number, number]; d: [number, number] } => {
    const [a, b] = edge(i).map((k) => ring[k]) as [[number, number], [number, number]];
    const d: [number, number] = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d);
    let nrm: [number, number] = [-d[1] / l, d[0] / l];
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (nrm[0] * mid[0] + nrm[1] * mid[1] > 0) nrm = [-nrm[0], -nrm[1]];
    return { p: [a[0] + nrm[0] * offAt(i), a[1] + nrm[1] * offAt(i)], d };
  };
  return half.map((_, i) => {
    const a = line(i - 1), b = line(i);
    const det = a.d[0] * b.d[1] - a.d[1] * b.d[0];
    const t = ((b.p[0] - a.p[0]) * b.d[1] - (b.p[1] - a.p[1]) * b.d[0]) / det;
    return [Math.abs(half[i][0]) < 1e-6 ? 0 : a.p[0] + a.d[0] * t, a.p[1] + a.d[1] * t];
  });
}
export function facetTop(bottom: Half, y0: number, h: number, off: number[], yTop: number[]): Section {
  const top = insetHalf(bottom, off);
  return { y: yTop, pts: bottom.map((b, i) => { const t = (yTop[i] - y0) / h; return [b[0] + (top[i][0] - b[0]) * t, b[1] + (top[i][1] - b[1]) * t]; }) };
}

export function bent(id: string, group: PartGroup, profile: [number, number][], halfW: number, spec: (i: number) => PlateSpec, insets: (i: number) => Inset[] = () => [], caps?: PlateSpec): ArmorPlate[] {
  const c = centroid(profile.map((p): V3 => [0, p[0], p[1]]));
  const inside: V3 = [0, c[1], Math.min(...profile.map((p) => p[1])) - 0.02];
  const out = profile.slice(0, -1).flatMap((p, i) => {
    const q = profile[i + 1]!;
    return panel(`${id}_${i}`, group, 'x', { y: p[0], o: p[1], lo: -halfW, hi: halfW }, { y: q[0], o: q[1], lo: -halfW, hi: halfW }, spec(i), insets(i), inside);
  });
  if (caps) out.push(...both([plate(`${id}_cap_l`, group, profile.map((p): V3 => [halfW, p[0], p[1]]), caps, [0, c[1], c[2]])]));
  return out;
}
export const arc = (r: number, a0: number, a1: number, n: number, y = 0, z = 0): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; return [y + Math.sin(a) * r, z + Math.cos(a) * r]; });

export const crew = (role: CrewRole, name: string, group: PartGroup, center: V3, size: V3, id: string = role): CrewDef => ({ id, role, name, group, center, size });
type Extra = Partial<Pick<ModuleDef, 'shape' | 'rounds' | 'order' | 'blowout' | 'gap'>>;
export const mod = (id: string, type: ModuleType, name: string, group: PartGroup, center: V3, size: V3, hp: number, extra: Extra = {}): ModuleDef => ({ id, type, name, group, center, size, hp, ...extra });
export const tracks = (gauge: number, w: number, h: number, len: number, hp: number, z = 0): ModuleDef[] => [
  mod('track_l', 'track_l', 'Left track', 'hull', [gauge / 2, h / 2, z], [w, h, len], hp),
  mod('track_r', 'track_r', 'Right track', 'hull', [-gauge / 2, h / 2, z], [w, h, len], hp),
];
export const barrel = (from: number, to: number, d: number, hp = 60): ModuleDef => mod('barrel', 'barrel', 'Gun barrel', 'gun', [0, 0, (from + to) / 2], [d, d, to - from], hp, { shape: 'cylZ' });
export function wall(seg: number, h: number, shared = false): { side: 'front' | 'left' | 'rear' | 'right'; k: number } {
  const n = shared ? 2 * h - 1 : 2 * h;
  if (seg === n - 1) return { side: 'front', k: 0 };
  if (seg < h - 1) return { side: 'left', k: seg };
  if (!shared && seg === h - 1) return { side: 'rear', k: 0 };
  return { side: 'right', k: n - 2 - seg };
}
export const sideName = (s: 'left' | 'right', what: string): string => `${s === 'left' ? 'Left' : 'Right'} ${what}`;
