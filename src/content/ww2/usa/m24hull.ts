import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate } from '../../blueprint.ts';
import { both, panel, type Edge, type Inset } from '../shape.ts';

export const M24_BOW = { floor: 0.46, foot: 1.96, edge: 0.99, nose: 2.5, brow: 1.4, browZ: 1.745, roof: 1.54, apex: 0.09, apexZ: 1.487, roofZ: 0.45 };
const B = M24_BOW, HATCH = [0.27, 0.9] as const;
export const m24Half = (y: number): number => 0.86 + (y - B.floor) * 0.2126;
export const m24Edge = (y: number, o: number): Edge => ({ y, o, lo: -m24Half(y), hi: m24Half(y) });
export const m24Wall = (y: number, z: number): V3 => [m24Half(y), y, z];
const mix = (a: V3, b: V3, x: number): V3 => { const t = (x - a[0]) / (b[0] - a[0]); return [x, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
export const m24Slant = (ahead = 0): [V3, V3, V3] => [m24Wall(B.brow, B.browZ + ahead), [B.apex, B.roof, B.apexZ + ahead], m24Wall(B.roof, B.roofZ + ahead)];

export const m24Bow = (mm: number, ahead = 0, insets: Inset[] = []): ArmorPlate[] => {
  const [side, apex, rear] = m24Slant(ahead), [lo, hi] = HATCH, top = (x: number) => mix(apex, side, x), back = (x: number) => mix(apex, rear, x);
  return [
    ...panel('Lower front plate', 'hull', 'x', m24Edge(B.floor, B.foot + ahead), m24Edge(B.edge, B.nose + ahead), { mm }),
    ...panel('Glacis', 'hull', 'x', m24Edge(B.edge, B.nose + ahead), m24Edge(B.brow, B.browZ + ahead), { mm }, insets),
    plate('glacis_top', 'hull', [side, apex, [-apex[0], apex[1], apex[2]], [-side[0], side[1], side[2]]], { mm, name: 'Glacis' }),
    ...both([
      plate('roof_mid', 'hull', [apex, top(lo), back(lo)], { mm: 13, name: 'Hull roof' }),
      plate('roof_edge', 'hull', [top(hi), side, rear, back(hi)], { mm: 13, name: 'Hull roof' }),
    ]),
    plate('driver_hatch', 'hull', [top(lo), top(hi), back(hi), back(lo)], { mm: 13, ke: 0.95, name: "Driver's hatch" }),
    plate('codriver_hatch', 'hull', [top(lo), top(hi), back(hi), back(lo)].map((p): V3 => [-p[0]!, p[1]!, p[2]!]), { mm: 13, ke: 0.95, name: "Assistant driver's hatch" }),
  ];
};
export const m24Sides = (mm: number, end: V3, ahead = 0): ArmorPlate[] => both([
  plate('side_front', 'hull', [m24Wall(B.floor, B.foot + ahead), m24Wall(B.edge, B.nose + ahead), m24Wall(B.brow, B.browZ + ahead), m24Wall(B.roof, B.roofZ + ahead), end, m24Wall(B.floor, end[2])], { mm, name: 'Left hull side' }),
]);
export const M24_GAUGE = 2.44, M24_TRACK = 0.406;
