import * as THREE from 'three';
import type { V3 } from '../../../core/types/ids.ts';
import type { MatKey } from '../kit.ts';
import type { Shop } from './shop.ts';

export type Pair = [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];

/** A smooth sheet through pairs of points; seen from outside, the first points are on the right when the row runs upwards. */
export function ruled(s: Shop, mat: MatKey, rows: Pair[], steps = 3): void {
  const at = (i: number) => rows[Math.max(0, Math.min(rows.length - 1, i))]!, pos: number[] = [], idx: number[] = [];
  const mix = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < rows.length; i++) for (let k = 0; k < (i === rows.length - 1 ? 1 : steps); k++) for (let j = 0; j < 6; j++) pos.push(mix(at(i - 1)[j]!, at(i)[j]!, at(i + 1)[j]!, at(i + 2)[j]!, k / steps));
  for (let a = 0; a + 3 < pos.length / 3; a += 2) idx.push(a, a + 3, a + 1, a, a + 2, a + 3);
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  s.add(s.g, mat, g);
}

export function onSkin(skin: THREE.BufferGeometry, y: number, angle: number): V3 {
  const far = new THREE.Vector3(Math.sin(angle) * 4, y, Math.cos(angle) * 4), ray = new THREE.Raycaster(far, new THREE.Vector3(-Math.sin(angle), 0, -Math.cos(angle)));
  const hit = ray.intersectObject(new THREE.Mesh(skin, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })))[0]?.point ?? far;
  return [hit.x, hit.y, hit.z];
}
