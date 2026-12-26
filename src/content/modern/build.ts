import type { ArmorPlate, CrewDef, CrewRole, ModuleDef, ModuleType, PartGroup } from '../../core/types/armour.ts';
import type { V3 } from '../../core/types/ids.ts';
import { mirror, plate, polyNormal, ringPlates, type PlateSpec } from '../blueprint.ts';

export type Axis = 0 | 1 | 2;
interface Half { n: V3; d: number; }
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function clip(vs: readonly V3[], h: Half): V3[] {
  const out: V3[] = [];
  vs.forEach((a, i) => {
    const b = vs[(i + 1) % vs.length];
    const da = dot(h.n, a) - h.d, db = dot(h.n, b) - h.d;
    if (da <= 1e-7) out.push(a);
    if ((da < -1e-7 && db > 1e-7) || (da > 1e-7 && db < -1e-7)) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    }
  });
  return tidy(out);
}
function tidy(vs: V3[]): V3[] {
  const r = vs.filter((v, i) => {
    const p = vs[(i + vs.length - 1) % vs.length]!;
    return Math.hypot(v[0] - p[0], v[1] - p[1], v[2] - p[2]) > 1e-4;
  });
  return r.length >= 3 && area(r) > 2e-5 ? r : [];
}
export function area(vs: readonly V3[]): number {
  let x = 0, y = 0, z = 0;
  for (let i = 1; i < vs.length - 1; i++) {
    const [a, b, c] = [vs[0], vs[i], vs[i + 1]];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    x += u[1] * w[2] - u[2] * w[1]; y += u[2] * w[0] - u[0] * w[2]; z += u[0] * w[1] - u[1] * w[0];
  }
  return Math.hypot(x, y, z) / 2;
}
const flip = (h: Half): Half => ({ n: [-h.n[0], -h.n[1], -h.n[2]], d: -h.d });
const unit = (axis: Axis, s: number): V3 => [axis === 0 ? s : 0, axis === 1 ? s : 0, axis === 2 ? s : 0];

export function bands(p: ArmorPlate, axis: Axis, stops: number[], specs: PlateSpec[]): ArmorPlate[] {
  const out: ArmorPlate[] = [];
  let rest = p.verts;
  const side = p.id.endsWith('_l') ? '_l' : '';
  const base = side ? p.id.slice(0, -2) : p.id;
  specs.forEach((s, i) => {
    const stop = stops[i];
    const verts = stop === undefined ? rest : clip(rest, { n: unit(axis, -1), d: -stop });
    if (stop !== undefined) rest = clip(rest, { n: unit(axis, 1), d: stop });
    if (verts.length) out.push(respec({ ...p, id: `${base}_${i}${side}`, verts }, s));
  });
  return out;
}
export const respec = (p: ArmorPlate, s: PlateSpec): ArmorPlate => ({
  ...p, thicknessMm: s.mm, material: s.mat ?? p.material, name: s.name ?? p.name, ke: s.ke, ce: s.ce, hidden: s.hidden ?? p.hidden,
});

export type Region = Partial<Record<'x' | 'y' | 'z', [number, number]>>;
function subtract(plates: ArmorPlate[], target: string, halves: Half[], inner?: (verts: V3[], from: ArmorPlate) => ArmorPlate): ArmorPlate[] {
  return plates.flatMap((p) => {
    if (!p.id.startsWith(target)) return [p];
    let core = p.verts;
    const pieces: V3[][] = [];
    for (const h of halves) {
      const outside = clip(core, flip(h));
      core = clip(core, h);
      if (!core.length) return [p];
      if (outside.length) pieces.push(outside);
    }
    const out = pieces.map((verts, i): ArmorPlate => ({ ...p, id: `${p.id}.${i}`, verts }));
    if (inner) out.push(inner(core, p));
    return out;
  });
}
export function carve(plates: ArmorPlate[], target: string, id: string, spec: PlateSpec, r: Region): ArmorPlate[] {
  const halves: Half[] = [];
  (['x', 'y', 'z'] as const).forEach((k, i) => {
    const range = r[k];
    if (range) halves.push({ n: unit(i as Axis, 1), d: range[1] }, { n: unit(i as Axis, -1), d: -range[0] });
  });
  let n = 0;
  return subtract(plates, target, halves, (verts, from) => respec({ ...from, id: n++ ? `${id}.${n}` : id, verts }, spec));
}
const RING_SIDES = 10;
/** Must stay the same polygon as turretRing, or the joint leaks shots. */
export function punch(plates: ArmorPlate[], target: string, cx: number, cz: number, radius: number): ArmorPlate[] {
  const halves = Array.from({ length: RING_SIDES }, (_, i): Half => {
    const a = ((i + 0.5) / RING_SIDES) * Math.PI * 2, nx = Math.cos(a), nz = Math.sin(a);
    return { n: [nx, 0, nz], d: nx * cx + nz * cz + radius };
  });
  return subtract(plates, target, halves);
}

export const turretRing = (radius: number, y0: number, y1: number, mm: number): ArmorPlate[] => {
  const r = radius / Math.cos(Math.PI / RING_SIDES);
  return ringPlates('ring', 'turret', [0, y0, 0], r, r, y1 - y0, RING_SIDES, { mm, name: 'Turret ring' }, 'y');
};

export interface Face extends PlateSpec { id: string; at: [V3, V3, V3]; sym?: boolean; }
export const at = (axis: Axis, v: number): [V3, V3, V3] =>
  axis === 0 ? [[v, 0, 0], [v, 1, 0], [v, 0, 1]] : axis === 1 ? [[0, v, 0], [1, v, 0], [0, v, 1]] : [[0, 0, v], [1, 0, v], [0, 1, v]];
export function solid(prefix: string, group: PartGroup, inside: V3, faces: Face[]): ArmorPlate[] {
  const all = faces.flatMap((f): Face[] => (f.sym
    ? [{ ...f, id: `${f.id}_l` }, { ...f, id: `${f.id}_r`, name: f.name?.replace('Left', 'Right').replace('left', 'right'), at: f.at.map((v): V3 => [-v[0], v[1], v[2]]) as [V3, V3, V3] }]
    : [f]));
  const halves = all.map((f): Half => {
    const n = polyNormal(f.at), d = dot(n, f.at[0]);
    return dot(n, inside) <= d ? { n, d } : { n: [-n[0], -n[1], -n[2]], d: -d };
  });
  return all.flatMap((f, i) => {
    const { n, d } = halves[i];
    const u: V3 = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const e1c: V3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const l = Math.hypot(...e1c), e1: V3 = [e1c[0] / l, e1c[1] / l, e1c[2] / l];
    const e2: V3 = [n[1] * e1[2] - n[2] * e1[1], n[2] * e1[0] - n[0] * e1[2], n[0] * e1[1] - n[1] * e1[0]];
    const S = 30, p0: V3 = [n[0] * d, n[1] * d, n[2] * d];
    let poly = ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).map(([a, b]): V3 => [p0[0] + (e1[0] * a + e2[0] * b) * S, p0[1] + (e1[1] * a + e2[1] * b) * S, p0[2] + (e1[2] * a + e2[2] * b) * S]);
    halves.forEach((h, k) => { if (k !== i && poly.length) poly = clip(poly, h); });
    return poly.length ? [plate(`${prefix}_${f.id}`, group, poly, f, inside)] : [];
  });
}
export const housing = (prefix: string, x: [number, number], z: [number, number], top: number, base: [V3, V3, V3], spec: PlateSpec): ArmorPlate[] =>
  solid(prefix, 'turret', [(x[0] + x[1]) / 2, top - 0.02, (z[0] + z[1]) / 2], [
    { id: 'front', at: at(2, z[1]), ...spec }, { id: 'rear', at: at(2, z[0]), ...spec }, { id: 'a', at: at(0, x[0]), ...spec }, { id: 'b', at: at(0, x[1]), ...spec },
    { id: 'top', at: at(1, top), ...spec }, { id: 'base', at: base, ...spec },
  ]).filter((p) => p.id !== `${prefix}_base`);
export function frustum(prefix: string, group: PartGroup, c: V3, rb: number, rt: number, h: number, n: number, spec: (deg: number) => PlateSpec, roof?: PlateSpec, floor?: PlateSpec): ArmorPlate[] {
  const p = (r: number, i: number, y: number): V3 => {
    const a = ((i - 0.5) / n) * Math.PI * 2;
    return [c[0] + Math.sin(a) * r, c[1] + y, c[2] + Math.cos(a) * r];
  };
  const inside: V3 = [c[0], c[1] + h / 2, c[2]];
  const out: ArmorPlate[] = [], top: V3[] = [], bot: V3[] = [];
  for (let i = 0; i < n; i++) {
    const deg = (i / n) * 360;
    out.push(plate(`${prefix}_${i}`, group, [p(rb, i, 0), p(rb, i + 1, 0), p(rt, i + 1, h), p(rt, i, h)], spec(deg > 180 ? deg - 360 : deg), inside));
    top.push(p(rt, i, h));
    bot.push(p(rb, i, 0));
  }
  if (roof) out.push(plate(`${prefix}_roof`, group, top, roof, inside));
  if (floor) out.push(plate(`${prefix}_floor`, group, bot, floor, inside));
  return out;
}

export interface HullShape {
  yb: number; ys: number; yd: number;
  wt: number; ws: number; wd: number;
  belly: [front: number, rear: number]; nose: number; glacis: number; rear: [deck: number, sponson: number];
  ufp: PlateSpec; lfp: PlateSpec; bellyMm: PlateSpec; floor: PlateSpec; rearUp: PlateSpec; rearLow: PlateSpec;
  stops: number[]; side: PlateSpec[]; lower: PlateSpec[]; deck: PlateSpec[];
}
export function hullShell(h: HullShape): ArmorPlate[] {
  const quad = (w0: number, y0: number, z0: number, w1: number, y1: number, z1: number): V3[] => [[w0, y0, z0], [-w0, y0, z0], [-w1, y1, z1], [w1, y1, z1]];
  const mid: V3 = [0, (h.yb + h.ys) / 2, 0], up: V3 = [0, (h.ys + h.yd) / 2, 0];
  const both = (p: ArmorPlate[]): ArmorPlate[] => p.flatMap((q) => [q, mirror(q)]);
  const s0: PlateSpec = { mm: 1 };
  return [
    plate('hull_ufp', 'hull', quad(h.ws, h.ys, h.nose, h.wd, h.yd, h.glacis), { name: 'Upper front plate', ...h.ufp }, up),
    plate('hull_lfp', 'hull', quad(h.wt, h.yb, h.belly[0], h.wt, h.ys, h.nose), { name: 'Lower front plate', ...h.lfp }, mid),
    plate('hull_belly', 'hull', quad(h.wt, h.yb, h.belly[0], h.wt, h.yb, h.belly[1]), { name: 'Belly', ...h.bellyMm }, mid),
    plate('hull_rear', 'hull', quad(h.ws, h.ys, h.rear[1], h.wd, h.yd, h.rear[0]), { name: 'Rear plate', ...h.rearUp }, up),
    plate('hull_rear_low', 'hull', quad(h.wt, h.yb, h.belly[1], h.wt, h.ys, h.rear[1]), { name: 'Lower rear plate', ...h.rearLow }, mid),
    ...bands(plate('hull_deck', 'hull', quad(h.wd, h.yd, h.glacis, h.wd, h.yd, h.rear[0]), { name: 'Hull roof', ...s0 }, up), 2, h.stops, h.deck),
    ...both(bands(plate('hull_lside_l', 'hull', [[h.wt, h.yb, h.belly[0]], [h.wt, h.ys, h.nose], [h.wt, h.ys, h.rear[1]], [h.wt, h.yb, h.belly[1]]], { name: 'Left lower side', ...s0 }, mid), 2, h.stops, h.lower)),
    ...both(bands(plate('hull_side_l', 'hull', [[h.ws, h.ys, h.nose], [h.wd, h.yd, h.glacis], [h.wd, h.yd, h.rear[0]], [h.ws, h.ys, h.rear[1]]], { name: 'Left hull side', ...s0 }, up), 2, h.stops, h.side)),
    ...both([plate('hull_floor_l', 'hull', [[h.wt, h.ys, h.nose], [h.ws, h.ys, h.nose], [h.ws, h.ys, h.rear[1]], [h.wt, h.ys, h.rear[1]]], { name: 'Left sponson floor', ...h.floor }, [h.wt + 0.05, h.ys + 0.1, 0])]),
  ];
}

export const shift = (vs: readonly V3[], by: number): V3[] => {
  const n = polyNormal(vs);
  return vs.map((v): V3 => [v[0] + n[0] * by, v[1] + n[1] * by, v[2] + n[2] * by]);
};
export function sidePanel(id: string, x: number, zy: [number, number][], spec: PlateSpec, group: PartGroup = 'hull'): ArmorPlate[] {
  const p = plate(`${id}_l`, group, zy.map(([z, y]): V3 => [x, y, z]), { mat: 'spaced', hidden: true, ...spec }, [0, 0.5, 0]);
  return [p, mirror(p)];
}
export const bothSides = (id: string, group: PartGroup, verts: V3[], spec: PlateSpec, inside: V3): ArmorPlate[] => {
  const p = plate(`${id}_l`, group, verts, spec, inside);
  return [p, mirror(p)];
};

export const crew = (role: CrewRole, name: string, group: PartGroup, center: V3, size: V3): CrewDef => ({ id: role, role, name, group, center, size });
export const mod = (id: string, type: ModuleType, name: string, group: PartGroup, center: V3, size: V3, hp: number, extra: Partial<ModuleDef> = {}): ModuleDef =>
  ({ id, type, name, group, center, size, hp, ...extra });
export const pair = (id: string, type: ModuleType, name: string, group: PartGroup, c: V3, size: V3, hp: number, extra: Partial<ModuleDef> = {}): ModuleDef[] => [
  mod(`${id}_l`, type, `Left ${name}`, group, c, size, hp, extra), mod(`${id}_r`, type, `Right ${name}`, group, [-c[0], c[1], c[2]], size, hp, extra),
];
export const tracks = (gauge: number, width: number, height: number, length: number, z = 0, what = 'track'): ModuleDef[] => [
  mod('track_l', 'track_l', `Left ${what}`, 'hull', [gauge / 2, height / 2, z], [width, height, length], 90),
  mod('track_r', 'track_r', `Right ${what}`, 'hull', [-gauge / 2, height / 2, z], [width, height, length], 90),
];
