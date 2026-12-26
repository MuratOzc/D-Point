import { clamp } from '../../core/math.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import { GROUND_IDS, getDef } from '../../content/index.ts';
import { penAt } from '../ballistics.ts';

export interface Worth {
  pace: number;
  hard: number;
  gun: number;
}
interface Face { mm: number; area: number; }
const FROM_M = 500, STEEP = 0.25, known = new Map<GroundDef, Worth>(), bows = new Map<GroundDef, Face[]>();

function bowOf(def: GroundDef) {
  let list = bows.get(def);
  if (list) return list;
  list = [];
  for (const { verts, thicknessMm, ke = 1 } of def.plates) {
    let x = 0, y = 0, z = 0, mid = 0;
    verts.forEach((a, i) => { const b = verts[(i + 1) % verts.length]; x += a[1] * b[2] - a[2] * b[1]; y += a[2] * b[0] - a[0] * b[2]; z += a[0] * b[1] - a[1] * b[0]; mid += a[2] / verts.length; });
    const area = Math.abs(z) / 2, cos = Math.abs(z) / (Math.hypot(x, y, z) || 1);
    if (mid > 0 && cos > STEEP) list.push({ mm: (thicknessMm * ke) / cos, area });
  }
  bows.set(def, list);
  return list;
}
function through(a: GroundDef, b: GroundDef) {
  const pen = Math.max(...a.weapons[0].ammo.map(({ shell }) => penAt(shell, FROM_M)));
  let open = 0, all = 0;
  for (const { mm, area } of bowOf(b)) { all += area; if (mm < pen) open += area; }
  return all ? open / all : 1;
}
const rivals = (def: GroundDef) => GROUND_IDS[def.era].map((id) => getDef(id) as GroundDef).filter((d) => d.cls !== 'spaa' && !d.airscrew && !d.glides);
const mean = (list: GroundDef[], f: (d: GroundDef) => number) => list.reduce((s, d) => s + f(d), 0) / list.length;
export function worthOf(def: GroundDef): Worth {
  let w = known.get(def);
  if (w) return w;
  const others = rivals(def), stops = (d: GroundDef) => 1 - mean(others, (o) => through(o, d));
  w = { pace: (def.topKmh / 3.6) * 0.5, hard: Math.min(1, stops(def) / Math.max(...others.map(stops))), gun: mean(others, (d) => through(def, d)) * clamp(12 / def.weapons[0].reloadS, 0.4, 1) };
  known.set(def, w);
  return w;
}
