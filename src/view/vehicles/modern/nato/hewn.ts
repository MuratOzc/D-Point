import type { V3 } from '../../../../core/types/ids.ts';
import { centroid, plate } from '../../../../content/blueprint.ts';
import { plateGeometry, type MatKey } from '../../kit.ts';
import type { Detailer } from '../detail.ts';

export function hewn(d: Detailer, mat: MatKey, rings: V3[][], bevel = 0.012, caps: [boolean, boolean] = [true, true]): Detailer {
  const c = centroid(rings.flat()), n = rings[0]!.length, faces: V3[][] = [];
  rings.slice(1).forEach((b, i) => { const a = rings[i]!; for (let k = 0; k < n; k++) { const j = (k + 1) % n; faces.push([a[k]!, a[j]!, b[j]!, b[k]!]); } });
  if (caps[0]) faces.push(rings[0]!);
  if (caps[1]) faces.push(rings.at(-1)!);
  return d.put(mat, plateGeometry(faces.map((v, i) => plate(`f${i}`, 'hull', v, { mm: 1 }, c)), bevel));
}
export const along = (x: [number, number][], z: number): V3[] => x.map(([a, y]): V3 => [a, y, z]);
