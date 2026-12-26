import type { CROPS } from '../../terrain/ground.ts';

export interface Plot { x: number; z: number; hx: number; hz: number; yaw: number; }
const both = (p: readonly (readonly [number, number, number, number, number])[]): Plot[] => p.flatMap(([x, z, hx, hz, yaw]) => [{ x, z, hx, hz, yaw }, { x, z: -z, hx, hz, yaw: -yaw }]);
export const VINEYARDS: readonly Plot[] = [
  ...both([[640, 215, 34, 52, 0.12], [745, 330, 46, 58, 0.2], [566, 350, 38, 42, 0.1], [820, 180, 44, 62, -0.06], [790, 610, 52, 44, 0.3], [470, 560, 50, 36, 0.05], [950, 250, 40, 56, 0.1]]),
];
const sown: Readonly<Partial<Record<(typeof CROPS)[number], Parameters<typeof both>[0]>>> = {
  stubble: [[960, 720, 74, 62, 0.25], [430, 1160, 90, 62, 0.05], [-60, 1385, 76, 50, 0.02], [905, 555, 48, 40, 0.2], [905, 1335, 78, 60, 0.2], [1360, 260, 66, 58, 0.1]],
  wheat: [[1090, 560, 60, 70, 0.12], [-250, 1180, 84, 58, 0.08], [255, 1405, 92, 54, 0.1], [600, 1075, 56, 50, 0.02], [1085, 95, 58, 52, 0.05], [1190, 1300, 70, 60, 0.2]],
  lavender: [[300, 545, 62, 46, 0.1], [930, 1010, 56, 48, 0.2], [235, 1075, 52, 44, 0.12], [420, 720, 60, 38, 0.05], [-300, 1390, 74, 48, -0.05]],
  barley: [[-330, 560, 60, 40, 0.1], [610, 1395, 76, 58, -0.08], [-450, 1180, 54, 48, 0.12], [1375, 720, 58, 62, 0.15]],
  sunflower: [[-24, 1066, 58, 40, 0.06], [905, 1165, 60, 46, 0.12], [1230, 200, 46, 44, 0.08], [-560, 1395, 58, 50, 0.1]],
};
export const FIELDS: readonly (Plot & { crop: (typeof CROPS)[number] })[] = Object.entries(sown).flatMap(([crop, p]) => both(p).map((q) => ({ ...q, crop: crop as (typeof CROPS)[number] })));
export function inPlot(p: Plot, x: number, z: number): number {
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw), dx = x - p.x, dz = z - p.z;
  return Math.min(p.hx - Math.abs(dx * c - dz * s), p.hz - Math.abs(dx * s + dz * c));
}
export const FIELD_ANGLE = 0.12;
export function rowsAt(x: number, z: number): number {
  for (const p of FIELDS) if (inPlot(p, x, z) > -4) return p.yaw + Math.PI / 2;
  return -FIELD_ANGLE;
}
