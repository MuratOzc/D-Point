import type { ArmorMaterial, PartGroup } from '../../core/types/armour.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { centroid, polyNormal } from '../../content/blueprint.ts';

const SKIP = new Set<ArmorMaterial>(['era', 'track', 'glass', 'spaced', 'structural']);
const FACES: { name: string; dir: V3 }[] = [{ name: 'front', dir: [0, 0, 1] }, { name: 'side', dir: [1, 0, 0] }, { name: 'rear', dir: [0, 0, -1] }];

export interface Face { name: string; mm: number; slope: number; ke: number; ce: number; }
const area = (vs: readonly V3[]) => {
  const c = centroid(vs);
  let s = 0;
  vs.forEach((a, i) => { const b = vs[(i + 1) % vs.length], u = [a[0] - c[0], a[1] - c[1], a[2] - c[2]] as const, v = [b[0] - c[0], b[1] - c[1], b[2] - c[2]] as const; s += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; });
  return s;
};
export function faces(def: VehicleDef): Face[] {
  const out: Face[] = [];
  for (const [group, label] of [['hull', 'Hull'], ['turret', 'Turret']] as [PartGroup, string][]) for (const f of FACES) {
    let best: Face | null = null, score = 0;
    for (const p of def.plates) {
      if (p.group !== group || SKIP.has(p.material)) continue;
      const n = polyNormal(p.verts), cos = n[0] * f.dir[0] + n[1] * f.dir[1] + n[2] * f.dir[2];
      if (cos < 0.3) continue;
      const s = area(p.verts) * cos;
      if (s > score) { score = s; best = { name: `${label} ${f.name}`, mm: p.thicknessMm, slope: (Math.acos(Math.min(1, cos)) * 180) / Math.PI, ke: (p.thicknessMm * (p.ke ?? 1)) / cos, ce: (p.thicknessMm * (p.ce ?? 1)) / cos }; }
    }
    if (best) out.push(best);
  }
  return out;
}
