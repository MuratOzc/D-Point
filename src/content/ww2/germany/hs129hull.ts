import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { centroid, plate, polyNormal, type PlateSpec } from '../../blueprint.ts';
import { secAt } from '../../air/lines.ts';

type Row = [z: number, side: number, w: number, top: number, floor: number, roof: number, round: number, m: number];
const ROWS: Row[] = [
  [2.5, -0.385, 0.012, -0.372, -0.398, 0.004, 0.006, 2], [2.48, -0.385, 0.09, -0.315, -0.43, 0.05, 0.07, 2], [2.4, -0.38, 0.215, -0.185, -0.472, 0.135, 0.15, 2.2], [2.25, -0.375, 0.34, -0.05, -0.515, 0.21, 0.2, 2.4],
  [2, -0.365, 0.45, 0.1, -0.545, 0.26, 0.21, 2.6], [1.75, -0.36, 0.5, 0.215, -0.56, 0.262, 0.15, 2.9], [1.46, -0.37, 0.512, 0.335, -0.568, 0.262, 0.05, 3.1], [1.32, -0.385, 0.515, 0.675, -0.57, 0.165, 0.03, 3.2],
  [0.17, -0.42, 0.517, 0.675, -0.57, 0.165, 0.03, 3.5], [-0.8, -0.43, 0.517, 0.675, -0.57, 0.165, 0.03, 3.6], [-2.4, -0.47, 0.513, 0.652, -0.572, 0.162, 0.04, 3.6], [-3, -0.43, 0.495, 0.622, -0.55, 0.162, 0.07, 3.2], [-3.57, -0.37, 0.472, 0.59, -0.522, 0.17, 0.11, 2.8],
  [-4.15, -0.28, 0.44, 0.55, -0.486, 0.18, 0.15, 2.5], [-4.75, -0.17, 0.387, 0.505, -0.44, 0.19, 0.18, 2.2], [-5.43, -0.09, 0.32, 0.45, -0.362, 0.16, 0.16, 2], [-5.8, -0.05, 0.278, 0.38, -0.325, 0.12, 0.13, 2], [-6.3, 0, 0.21, 0.31, -0.25, 0.07, 0.1, 2],
  [-6.75, 0.015, 0.14, 0.26, -0.15, 0.04, 0.06, 2], [-7, 0.015, 0.08, 0.19, -0.07, 0.025, 0.04, 2], [-7.2, 0.01, 0.028, 0.06, -0.025, 0.01, 0.02, 2], [-7.25, 0.01, 0.006, 0.018, 0.002, 0.003, 0.005, 2],
];
const TABLE = ROWS.map(([z, y, w, t, b, n, x, m]) => ({ z, y, w, t, b, n, x, m })).sort((p, q) => p.z - q.z);
export const HULL_Z = TABLE.map((r) => r.z);
export const CABIN = { back: 0.17, top: 1.32, foot: 1.46 };

export function hullAt(z: number) {
  const { y: side, w, t: top, b: floor, n: roof, x: round, m } = secAt(TABLE, z), l = Math.hypot(w - roof, top - side), r = Math.min(round, roof, l * 0.8);
  const wall = (y: number): number => roof + ((top - y) / (top - side)) * (w - roof);
  const corner = (u: number): [number, number] => { const p = (1 - u) * (1 - u), q = u * u; return [roof - r * p + ((w - roof) / l) * r * q, top - ((top - side) / l) * r * q]; };
  const chine = (a: number): [number, number] => [w * Math.cos(a) ** (2 / m), side - (side - floor) * Math.sin(a) ** (2 / m)];
  return { side, w, top, floor, roof, wall, corner, chine, shoulder: top - ((top - side) / l) * r };
}

export type HullPart = 'roof' | 'side' | 'chine' | 'floor';
export function hullShell(zs: number[], spec: (bay: number, part: HullPart) => PlateSpec | null, front: PlateSpec, rear: PlateSpec): ArmorPlate[] {
  const PARTS: HullPart[] = ['side', 'chine', 'floor', 'chine', 'side', 'roof'];
  const rings = zs.map((z): V3[] => { const h = hullAt(z), [x, y] = h.chine(0.85); return [[h.roof, h.top, z], [h.w, h.side, z], [x, y, z], [-x, y, z], [-h.w, h.side, z], [-h.roof, h.top, z]]; });
  const skin = (p: PlateSpec): PlateSpec => ({ mat: 'structural', hidden: true, ...p }), out: ArmorPlate[] = [];
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < 6; k++) {
    const s = spec(i, PARTS[k]), j = (k + 1) % 6, f = rings[i], r = rings[i + 1];
    if (!s) continue;
    const q = [r[k], r[j], f[j], f[k]], n = polyNormal(q), c = centroid(q), mid = centroid([...f, ...r]);
    const flat = q.every((v) => Math.abs((v[0] - c[0]) * n[0] + (v[1] - c[1]) * n[1] + (v[2] - c[2]) * n[2]) < 0.004);
    if (flat) out.push(plate(`fus_${i}_${k}`, 'hull', q, skin(s), mid));
    else out.push(plate(`fus_${i}_${k}a`, 'hull', [q[0], q[1], q[2]], skin(s), mid), plate(`fus_${i}_${k}b`, 'hull', [q[0], q[2], q[3]], skin(s), mid));
  }
  const ends: [V3[], PlateSpec, string, number][] = [[rings[0], front, 'front', -1], [rings[rings.length - 1], rear, 'rear', 1]];
  for (const [ring, s, tag, d] of ends) { const c = centroid(ring); out.push(plate(`fus_${tag}`, 'hull', ring, skin(s), [c[0], c[1], c[2] + d])); }
  return out;
}
