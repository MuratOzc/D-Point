import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate } from '../../blueprint.ts';
import { both, panel, type Edge, type Inset } from '../shape.ts';

export const M24_BOW = { floor: 0.46, foot: 1.96, edge: 0.95, nose: 2.45, brow: 1.43, browZ: 1.62, roof: 1.54, roofZ: 0.98 };
const B = M24_BOW;
export const m24Half = (y: number): number => 0.86 + (y - B.floor) * 0.2126;
export const m24Edge = (y: number, o: number): Edge => ({ y, o, lo: -m24Half(y), hi: m24Half(y) });
export const m24Wall = (y: number, z: number): V3 => [m24Half(y), y, z];
const HATCHES: Inset[] = [
  { id: 'driver_hatch', name: "Driver's hatch", mm: 13, ke: 0.95, lo: 0.24, hi: 0.82, v0: 0.12, v1: 0.92 },
  { id: 'codriver_hatch', name: "Assistant driver's hatch", mm: 13, ke: 0.95, lo: -0.82, hi: -0.24, v0: 0.12, v1: 0.92 },
];
export const m24Bow = (mm: number, ahead = 0, insets: Inset[] = []): ArmorPlate[] => [
  ...panel('Lower front plate', 'hull', 'x', m24Edge(B.floor, B.foot + ahead), m24Edge(B.edge, B.nose + ahead), { mm }),
  ...panel('Glacis', 'hull', 'x', m24Edge(B.edge, B.nose + ahead), m24Edge(B.brow, B.browZ + ahead), { mm }, insets),
  ...panel('Hull roof', 'hull', 'x', m24Edge(B.roof, B.roofZ + ahead), m24Edge(B.brow, B.browZ + ahead), { mm: 13 }, HATCHES),
];
export const m24Sides = (mm: number, end: number, ahead = 0): ArmorPlate[] => both([
  plate('side_front', 'hull', [m24Wall(B.floor, B.foot + ahead), m24Wall(B.edge, B.nose + ahead), m24Wall(B.brow, B.browZ + ahead), m24Wall(B.roof, B.roofZ + ahead), m24Wall(B.roof, end), m24Wall(B.floor, end)], { mm, name: 'Left hull side' }),
]);
export const M24_GAUGE = 2.44, M24_TRACK = 0.406;
