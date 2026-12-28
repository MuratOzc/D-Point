import type { ArmorPlate } from '../../../../core/types/armour.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { opened, type Detailer } from '../detail.ts';
import { drum, hatch, hinge, scope } from '../fittings.ts';
import { bars, facets, stations, type Station } from './parts.ts';

const Q = Math.PI / 2;
export const cut72 = (shell: ArmorPlate[]): ArmorPlate[] => opened(opened(shell, 'hull_deck_2', { x: [-0.92, 0.92], z: [-2.68, -2.22] }), 'hull_deck_2', { x: [-0.92, 0.92], z: [-3.14, -2.8] });
export function deck72(d: Detailer): void {
  d.well([0, 1.32, -2.45], 1.84, 0.46, 6, { ribs: 4, depth: 0.16, tilt: Math.PI - 1.0, slat: 0.07 }).well([0, 1.32, -2.97], 1.84, 0.34, 9, { ribs: 5, depth: 0.16, tilt: Math.PI - 1.15, slat: 0.045 });
  d.both(() => { hinge(d, [0.5, 1.334, -2.7], 0.24); d.cover([0.55, 1.32, -1.62], 0.95, 0.72).handle([0.55, 1.336, -1.8], 0.16, 0.035).nut([0.2, 1.336, -1.4], 0.03, 0.012); });
  d.vase('paint', [[0.13, 0], [0.13, 0.03], [0.1, 0.045], [0, 0.047]], [0, 1.32, -1.62], 16).boltRing([0, 1.35, -1.62], 0.115, 6, 0.01);
  hatch(d, [0, 1.315, 1.5], 0.235, { h: 0.03, hinge: Q });
  scope(d, [0, 1.25, 1.83], 0, 0.27, 0.085); d.bar('paint', [-0.24, 1.325, 1.72], [0.24, 1.325, 1.72], 0.03, 0.03);
}
/** The closed front mudguard: sloping lid, bevelled sides, a hinge line and a rounded nose with a high lip. */
export function snout(d: Detailer, o: { deck: number; lift?: number; outer?: number; seam?: boolean }): void {
  const e = o.lift ?? 0, x = o.outer ?? 1.8, y = o.deck, rows: Station[] = [
    [1.9, [[1.09, 1.3], [1.09, y], [x - 0.12, y], [x, y - 0.06], [x, 1.1]]],
    [2.66, [[0.97, 1.02], [1.09, 1.31 + e], [x - 0.1, 1.31 + e], [x + 0.01, 1.21 + e], [x + 0.01, 0.94]]],
    [3.3, [[0.88, 0.92], [1.07, 1.13 + e], [x - 0.1, 1.13 + e], [x + 0.02, 0.99 + e, -0.04], [x + 0.02, 0.82, -0.22]]],
    [3.43, [[0.9, 0.9, -0.06], [1.08, 1.0], [x - 0.14, 1.0], [x, 0.92, -0.09], [x + 0.02, 0.81, -0.32]]],
    [3.46, [[0.96, 0.885, -0.07], [1.12, 0.885], [x - 0.3, 0.88], [x - 0.05, 0.85, -0.12], [x + 0.01, 0.8, -0.36]]],
  ];
  d.both(() => {
    facets(d, stations(rows));
    facets(d, [[[1.09, y, 1.9], [x - 0.12, y, 1.9], [x, y - 0.06, 1.9]], [[1.09, 1.1, 1.9], [x - 0.12, 1.1, 1.9], [x, 1.1, 1.9]]]);
    if (o.seam) d.stand([0, 1.18 + e, 3.17], [0, 0.96, 0.27], () => { d.block('paint', [(x + 0.96) / 2, 0, 0], [x - 1.2, 0.012, 0.05], { ch: 0.004 }).bolts([1.14, 0.012, 0], [x - 0.16, 0.012, 0], 7, 0.012); });
    else d.rod('paint', [1.1, 1.14 + e, 3.305], [x - 0.13, 1.14 + e, 3.305], 0.014, 6);
    if (!o.seam) for (let i = 0; i < 6; i++) d.bx('dark', [1.16 + i * 0.1, 1.142 + e, 3.306], [0.012, 0.032, 0.032]);
    d.bx('paint', [(x + 0.99) / 2, 1.314 + e, 2.66], [x - 1.2, 0.012, 0.03]);
    for (const [z, h] of [[2.76, 1.284], [3.2, 1.16]] as const) d.stand([0, h + e, z], [0, 0.96, 0.27], () => { d.bolts([1.18, 0, 0], [x - 0.2, 0, 0], 3, 0.015); });
    for (const [px, py, pz] of [[1.02, 0.93, 3.44], [1.4, 0.93, 3.455]] as V3[]) d.nut([px, py, pz], 0.012);
  });
}
/** Rounded steel mudguard over the end of the track, on the vehicle's left unless mirrored. */
export function tailguard(d: Detailer, top: number, end: number): void {
  const at = (z: number, y: number, low: number, flare = 0): Station => [z, [[1.08, y], [1.62, y], [1.76 + flare * 0.4, y - 0.05], [1.79 + flare, low]]];
  facets(d, stations([at(-2.74, top, 1.1), at(end + 0.42, top - 0.02, 1.08), at(end + 0.2, top - 0.1, 1.04, 0.01), at(end + 0.06, top - 0.22, 1.02, 0.02), at(end, top - 0.36, 1.0, 0.03)]));
}
/** The pressed mudguard of the T-80: closed inside, with a long curved lip. */
export function lipguard(d: Detailer): void {
  d.both(() => {
    facets(d, stations([
      [1.95, [[1.09, 1.3], [1.09, 1.4], [1.69, 1.4], [1.79, 1.34], [1.79, 1.1]]],
      [2.72, [[1.02, 1.1], [1.08, 1.27], [1.71, 1.27], [1.8, 1.19], [1.8, 0.95]]],
      [3.0, [[0.98, 0.96], [1.06, 1.17], [1.72, 1.17], [1.81, 1.07], [1.81, 0.7]]],
      [3.2, [[0.97, 0.85], [1.03, 1.02], [1.73, 1.02], [1.83, 0.9], [1.83, 0.64, -0.12]]],
      [3.36, [[0.99, 0.76], [1.03, 0.82], [1.74, 0.82], [1.85, 0.72, -0.06], [1.85, 0.58, -0.26]]],
      [3.4, [[1.0, 0.745], [1.04, 0.755], [1.74, 0.755], [1.86, 0.68, -0.08], [1.86, 0.56, -0.3]]],
    ]));
    facets(d, [[[1.09, 1.4, 1.95], [1.69, 1.4, 1.95], [1.79, 1.34, 1.95]], [[1.09, 1.1, 1.95], [1.69, 1.1, 1.95], [1.79, 1.1, 1.95]]]);
    d.stand([0, 1.225, 2.85], [0, 0.93, 0.36], () => { d.block('paint', [1.39, 0, 0], [0.62, 0.012, 0.05], { ch: 0.004 }).bolts([1.12, 0.012, 0], [1.66, 0.012, 0], 6, 0.012); });
    for (const x of [1.16, 1.42, 1.66]) d.stand([x, 1.4, 2.2], [0, 1, 0], () => { d.nut([0, -0.02, 0], 0.02, 0.03); });
  });
}
export function drums(d: Detailer, y: number, z: number, r: number, len: number): void {
  d.both(() => {
    drum(d, [len / 2 + 0.05, y, z], len, r);
    for (const x of [0.22, len - 0.1]) {
      d.bar('paint', [x, y - 0.3, -3.27], [x, y - r - 0.02, z - 0.06], 0.05, 0.05).bar('paint', [x, y - 0.62, -3.25], [x, y - r - 0.04, z + 0.08], 0.04, 0.04);
      d.wire('paint', [[x, y - r * 0.4, z - r * 1.02], [x, y - r * 0.85, z - r * 0.72], [x, y - r * 1.08, z], [x, y - r * 0.85, z + r * 0.72], [x, y - r * 0.4, z + r * 1.02]], 0.022, 5);
    }
    d.rod('paint', [0.32, y + r * 0.9, z + 0.02], [0.32, y + r + 0.09, z + 0.07], 0.045, 10);
    d.wire('rubber', [[0.32, y + r + 0.07, z + 0.09], [0.5, y + r + 0.09, z + 0.16], [0.75, y + r * 0.75, z + 0.3], [0.86, y + 0.02, z + 0.46], [0.9, y - 0.12, -3.24]], 0.024, 6);
  });
}
export function screen(d: Detailer, of: ReadonlyMap<string, ArmorPlate>, id: string, posts: number[], wall = 1.77): void { for (const s of ['l', 'r']) { const p = of.get(`${id}_${s}`); if (p) bars(d, p, 0.085, posts, wall); } }
