import type { PerspectiveCamera } from 'three';

export interface Spot { x: number; y: number; depth: number; }
export const spot = (): Spot => ({ x: 0, y: 0, depth: 0 });
export function toScreen(cam: PerspectiveCamera, w: number, h: number, x: number, y: number, z: number, out: Spot): Spot {
  const v = cam.matrixWorldInverse.elements, p = cam.projectionMatrix.elements;
  const ex = v[0] * x + v[4] * y + v[8] * z + v[12], ey = v[1] * x + v[5] * y + v[9] * z + v[13], ez = v[2] * x + v[6] * y + v[10] * z + v[14];
  const d = Math.max(Math.abs(ez), 0.01);
  out.x = (0.5 + (0.5 * p[0] * ex) / d) * w;
  out.y = (0.5 - (0.5 * p[5] * ey) / d) * h;
  out.depth = -ez;
  return out;
}
