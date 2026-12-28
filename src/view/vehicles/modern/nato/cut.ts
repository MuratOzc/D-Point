import * as THREE from 'three';
import type { MatKey } from '../../kit.ts';
import type { Detailer } from '../detail.ts';

export type Outline = readonly (readonly [x: number, y: number])[];
export const disc = (x: number, y: number, r: number, n = 18): Outline => Array.from({ length: n }, (_, i) => { const a = ((i + 0.5) / n) * Math.PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r] as const; });

export function cut(d: Detailer, mat: MatKey, outline: Outline, holes: readonly Outline[], z: number, depth: number): Detailer {
  const points = (o: Outline) => o.map(([x, y]) => new THREE.Vector2(x, y)), shape = new THREE.Shape(points(outline));
  shape.holes = holes.map((h) => new THREE.Path(points(h)));
  return d.put(mat, new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, z));
}
