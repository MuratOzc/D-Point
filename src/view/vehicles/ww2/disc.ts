import * as THREE from 'three';
import type { Shop } from './shop.ts';

const TAU = Math.PI * 2;
export type Holes = [n: number, at: number, r: number, phase: number];

/** Flat ring that faces outwards along x, with round holes in it. */
export function piercedDisc(s: Shop, x: number, out: number, bore: number, holes: Holes[], seg: number, cuts: [number, number][][] = []): void {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, out, 0, TAU, false);
  shape.holes.push(new THREE.Path().absarc(0, 0, bore, 0, TAU, true));
  for (const [n, at, r, phase] of holes) for (let i = 0; i < n; i++) {
    const a = phase + (i / n) * TAU;
    shape.holes.push(new THREE.Path().absarc(Math.cos(a) * at, Math.sin(a) * at, r, 0, TAU, true));
  }
  for (const cut of cuts) shape.holes.push(new THREE.Path(cut.map((p) => new THREE.Vector2(...p))));
  s.at([x, 0, 0], [0, Math.PI / 2, 0], () => { s.add(s.g, 'base', new THREE.ShapeGeometry(shape, seg)); });
}
