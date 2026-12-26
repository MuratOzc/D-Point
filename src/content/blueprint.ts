import type { ArmorMaterial, ArmorPlate, PartGroup } from '../core/types/armour.ts';
import type { V3 } from '../core/types/ids.ts';

export interface PlateSpec {
  mm: number;
  name?: string;
  mat?: ArmorMaterial;
  ke?: number;
  ce?: number;
  hidden?: boolean;
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const centroid = (vs: readonly V3[]): V3 => {
  let x = 0, y = 0, z = 0;
  for (const v of vs) { x += v[0]; y += v[1]; z += v[2]; }
  return [x / vs.length, y / vs.length, z / vs.length];
};
export const polyNormal = (vs: readonly V3[]): V3 => {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < vs.length; i++) {
    const a = vs[i], b = vs[(i + 1) % vs.length];
    x += (a[1] - b[1]) * (a[2] + b[2]);
    y += (a[2] - b[2]) * (a[0] + b[0]);
    z += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};

export function plate(id: string, group: PartGroup, verts: V3[], spec: PlateSpec, inside: V3 = [0, 0.8, 0]): ArmorPlate {
  const out = dot(polyNormal(verts), sub(centroid(verts), inside)) >= 0 ? verts : [...verts].reverse();
  return {
    id, group, verts: out,
    name: spec.name ?? id.replaceAll('_', ' '),
    material: spec.mat ?? 'rha',
    thicknessMm: spec.mm,
    ke: spec.ke, ce: spec.ce, hidden: spec.hidden,
  };
}

export function mirror(p: ArmorPlate): ArmorPlate {
  return {
    ...p,
    id: p.id.endsWith('_l') ? `${p.id.slice(0, -2)}_r` : `${p.id}_m`,
    name: p.name.replace(/left/i, (m) => (m === 'Left' ? 'Right' : 'right')),
    verts: [...p.verts].reverse().map((v): V3 => [-v[0], v[1], v[2]]),
  };
}
export const withMirror = (p: ArmorPlate): ArmorPlate[] => [p, mirror(p)];

export interface Station { z: number; y: number; halfW: number; }
export function profileShell(prefix: string, group: PartGroup, ring: Station[], edges: PlateSpec[], side: PlateSpec): ArmorPlate[] {
  const inside: V3 = [0, ring.reduce((s, r) => s + r.y, 0) / ring.length, ring.reduce((s, r) => s + r.z, 0) / ring.length];
  const plates: ArmorPlate[] = [];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    const spec = edges[i];
    if (!spec) return;
    plates.push(plate(`${prefix}_e${i}`, group, [[a.halfW, a.y, a.z], [-a.halfW, a.y, a.z], [-b.halfW, b.y, b.z], [b.halfW, b.y, b.z]], spec, inside));
  });
  const mid: V3 = [ring.reduce((s, r) => s + r.halfW, 0) / ring.length, inside[1], inside[2]];
  const flat = ring.every((r) => Math.abs(r.halfW - ring[0].halfW) < 1e-4);
  if (flat) {
    plates.push(...withMirror(plate(`${prefix}_side_l`, group, ring.map((r): V3 => [r.halfW, r.y, r.z]), { name: 'Left side', ...side }, inside)));
  } else {
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length]!;
      plates.push(...withMirror(plate(`${prefix}_s${i}_l`, group, [mid, [a.halfW, a.y, a.z], [b.halfW, b.y, b.z]], { name: 'Left side', ...side }, inside)));
    });
  }
  return plates;
}

export function prismShell(
  prefix: string, group: PartGroup,
  bottom: [number, number][], yB: number, top: [number, number][], yT: number | number[],
  walls: PlateSpec[], roof: PlateSpec, floor?: PlateSpec,
): ArmorPlate[] {
  const yTop = (i: number) => (typeof yT === 'number' ? yT : yT[i % yT.length]);
  const c = centroid(bottom.map((p): V3 => [p[0], yB, p[1]]));
  const inside: V3 = [c[0], (yB + yTop(0)) / 2, c[2]];
  const n = bottom.length;
  const plates: ArmorPlate[] = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const spec = walls[i];
    if (!spec) continue;
    plates.push(plate(`${prefix}_w${i}`, group, [
      [bottom[i]![0], yB, bottom[i]![1]], [bottom[j]![0], yB, bottom[j]![1]],
      [top[j]![0], yTop(j), top[j]![1]], [top[i]![0], yTop(i), top[i]![1]],
    ], spec, inside));
  }
  plates.push(plate(`${prefix}_roof`, group, top.map((p, i): V3 => [p[0], yTop(i), p[1]]), { name: 'Turret roof', ...roof }, inside));
  if (floor) plates.push(plate(`${prefix}_floor`, group, bottom.map((p): V3 => [p[0], yB, p[1]]), { name: 'Turret floor', ...floor }, inside));
  return plates;
}

export function boxPlates(prefix: string, group: PartGroup, c: V3, s: V3, faces: (PlateSpec | null)[]): ArmorPlate[] {
  const [hx, hy, hz] = [s[0] / 2, s[1] / 2, s[2] / 2];
  const p = (x: number, y: number, z: number): V3 => [c[0] + x * hx, c[1] + y * hy, c[2] + z * hz];
  const quads: V3[][] = [
    [p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), p(-1, -1, 1)],
    [p(1, -1, -1), p(1, 1, -1), p(-1, 1, -1), p(-1, -1, -1)],
    [p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), p(1, -1, 1)],
    [p(-1, -1, -1), p(-1, 1, -1), p(-1, 1, 1), p(-1, -1, 1)],
    [p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), p(-1, 1, 1)],
    [p(1, -1, 1), p(1, -1, -1), p(-1, -1, -1), p(-1, -1, 1)],
  ];
  const tag = ['front', 'rear', 'left', 'right', 'top', 'bottom'];
  return quads.flatMap((q, i) => (faces[i] ? [plate(`${prefix}_${tag[i]}`, group, q, faces[i]!, c)] : []));
}

export function ringPlates(prefix: string, group: PartGroup, c: V3, r0: number, r1: number, len: number, seg: number, spec: PlateSpec, axis: 'z' | 'y' = 'z', cap?: PlateSpec): ArmorPlate[] {
  const at = (r: number, a: number, t: number): V3 =>
    axis === 'z' ? [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2] + t] : [c[0] + Math.cos(a) * r, c[1] + t, c[2] + Math.sin(a) * r];
  const out: ArmorPlate[] = [];
  const inside: V3 = axis === 'z' ? [c[0], c[1], c[2] + len / 2] : [c[0], c[1] + len / 2, c[2]];
  const end: V3[] = [];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2;
    out.push(plate(`${prefix}_${i}`, group, [at(r0, a, 0), at(r0, b, 0), at(r1, b, len), at(r1, a, len)], spec, inside));
    end.push(at(r1, a, len));
  }
  if (cap) out.push(plate(`${prefix}_cap`, group, end, cap, inside));
  return out;
}
