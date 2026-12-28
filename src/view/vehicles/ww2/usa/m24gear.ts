import * as THREE from 'three';
import type { V3 } from '../../../../core/types/ids.ts';
import { M24_TRACK, m24Half } from '../../../../content/ww2/usa/m24hull.ts';
import { xf, type PartGeo, type RunningGear } from '../../kit.ts';
import { part, row, swingArm, teeth } from '../running.ts';
import type { Shop } from '../shop.ts';

const HALF = Math.PI / 2, PITCH = 0.1397, GAP = 0.075;
export interface M24Gear { ahead: number; step: number; rollers: number[] }
const AXLE = 0.387, R = 0.324, PIVOT: [number, number] = [0.13, 0.33], SPROCKET = { y: 0.75, z: 2.13, r: 0.263 }, IDLER = { y: 0.71, z: -2.08, r: 0.285 }, ROLLER = 0.14;

function dish(r: number, w: number, o: { tyre: number; rim: number; deep: number; flange: number; nuts: number; nut: number; seg: number; plain?: boolean }): PartGeo {
  return part((s) => {
    const a = GAP / 2, b = a + w, ri = r - o.tyre, floor = b - o.deep;
    s.spin('rubber', [[ri, a], [r, a], [r, b - 0.012], [r - 0.012, b], [ri, b]], o.seg);
    const face: [number, number][] = o.plain
      ? [[ri + 0.002, b - 0.004], [ri - 0.012, b - 0.004], [ri - 0.02, floor], [o.flange, floor], [o.flange * 0.6, b - 0.01], [0, b - 0.006]]
      : [[ri + 0.002, b - 0.004], [ri - 0.014, b - 0.002], [ri - 0.02, b - 0.028], [ri - o.rim, b - 0.03], [ri - o.rim - 0.036, floor], [o.flange * 1.1, floor - 0.004], [o.flange, floor + 0.018], [o.flange * 0.6, floor + 0.02], [o.flange * 0.46, b - 0.01], [0, b - 0.006]];
    s.spin('base', face, o.seg);
    s.spin('base', [[0.03, a + 0.03], [ri, a + 0.006]], o.plain ? 9 : 12);
    s.spin('rubber', [[ri, -b], [r, -b], [r, -a], [ri, -a]], o.plain ? 13 : 17);
    s.spin('base', [[0.03, -b + 0.04], [ri, -b + 0.006]], o.plain ? 9 : 12).spin('base', [[ri, -a - 0.004], [0.06, -a - 0.05]], 9);
    s.spin('dark', [[0.07, -a - 0.05], [0.07, a + 0.04]], 7);
    if (o.nuts) s.spokes(o.nuts, () => { s.bolt([floor + 0.014, o.flange * 0.82, 0], [1, 0, 0], o.nut, o.nut * 1.5, 'base'); });
    s.block('base', [b, 0, 0], [0.024, o.flange * 0.36, o.flange * 0.36], 'XYyZz', { X: 0.6 });
  });
}

const drive = (): PartGeo => part((s) => {
  for (const x of [0.165, -0.165]) teeth(s, 'steel', 13, 0.258, 0.334, 0.034, x, 0.172);
  s.spin('base', [[0.2, -0.15], [0.2, 0.15]], 26);
  s.spin('base', [[0.185, 0.182], [0.185, 0.2], [0.172, 0.2], [0.165, 0.06], [0.1, 0.05], [0.09, 0.09], [0.06, 0.1], [0, 0.1]], 24);
  s.spin('base', [[0.03, -0.15], [0.2, -0.16]], 14);
  s.spokes(13, () => { s.bolt([0.181, 0.221, 0], [1, 0, 0], 0.017, 0.018, 'base'); }, Math.PI / 13);
  s.spokes(8, () => { s.add('hull', 'dark', new THREE.CircleGeometry(0.024, 7).rotateY(HALF), xf([0.062, 0.133, 0], [0, 0, 0.15])); });
});

export const m24Link = (): PartGeo => part((s) => {
  const t = 0.034, p = PITCH;
  for (const k of [1, -1]) {
    const x = k * 0.106;
    s.block('track', [x, 0.004, 0], [0.176, 0.02, p * 0.9], 'Yy', { Y: 0.3 });
    for (const z of [0.3, -0.3]) s.block('track', [x, -0.006, z * p], [0.176, t * 1.25, p * 0.27], 'XxyZz', { y: 0.7 });
    s.block('track', [k * 0.135, -0.03, 0], [0.05, 0.024, p * 0.8], 'XxyZz', { y: 0.9 });
    s.block('steel', [k * (M24_TRACK / 2 - 0.008), 0, p * 0.5], [0.034, 0.05, p * 0.72], `${k > 0 ? 'X' : 'x'}YyZz`, { Y: 0.5, y: 0.6 });
  }
  s.block('track', [0, 0, p * 0.5], [0.06, t, p * 0.6], 'YyZz', { Y: 0.3, y: 0.6 });
  s.block('track', [0, t / 2 + 0.042, p * 0.5], [0.04, 0.09, p * 0.4], 'XxYZz', { Y: 0.6 });
});

const wheels = (g: M24Gear, dx?: number) => row(5, 0.026 + g.step * 2, g.step, AXLE, R, dx);
export const m24Running = (g: M24Gear): RunningGear => ({
  roadWheels: wheels(g), wheelGeo: dish(R, 0.115, { tyre: 0.042, rim: 0.03, deep: 0.095, flange: 0.15, nuts: 10, nut: 0.016, seg: 27 }),
  sprocket: { ...SPROCKET, z: SPROCKET.z + g.ahead }, sprocketGeo: drive(),
  idler: { ...IDLER, z: IDLER.z - g.ahead }, idlerGeo: dish(IDLER.r, 0.105, { tyre: 0.03, rim: 0.022, deep: 0.08, flange: 0.13, nuts: 8, nut: 0.015, seg: 23 }),
  rollers: g.rollers.map((z) => ({ y: 0.88, z, r: ROLLER })), rollerGeo: dish(ROLLER, 0.085, { tyre: 0.026, rim: 0.004, deep: 0.036, flange: 0.055, nuts: 5, nut: 0.011, seg: 15, plain: true }),
  arms: [{ spots: wheels(g, -0.22), geo: swingArm(PIVOT, 0.075, 0.11, 0.08), from: PIVOT }],
  linkGeo: m24Link(), linkPitch: PITCH, linkOffset: 0.026, sag: 0.03,
});

export function m24Suspension(s: Shop, g: M24Gear): void {
  const at = (y: number, z: number): V3 => [m24Half(y), y, z];
  for (const [i, { z }] of wheels(g).entries()) {
    s.spin('base', [[0.115, 0], [0.11, 0.06], [0.07, 0.08], [0, 0.08]], 16, at(AXLE + PIVOT[0], z + PIVOT[1]));
    if (i !== 2) { const k = i < 2 ? -1 : 1; s.rod('base', [1.03, 0.62, z + k * 0.08], [1.03, 0.92, z + k * 0.27], 0.036, 9).rod('steel', [1.03, 0.5, z + k * 0.01], [1.03, 0.62, z + k * 0.08], 0.02, 7).slab('base', [1.0, 0.94, z + k * 0.28], [0.12, 0.09, 0.09], 0.015); }
    s.slab('base', [0.98, 0.79, z + 0.03], [0.14, 0.09, 0.1], 0.015);
  }
  for (const z of g.rollers) s.slab('base', [1.03, 0.88, z], [0.16, 0.08, 0.09], 0.015);
  s.spin('cast', [[0.25, 0], [0.24, 0.05], [0.16, 0.09], [0, 0.09]], 22, at(SPROCKET.y, SPROCKET.z + g.ahead)).slab('cast', [0.96, 0.66, IDLER.z - g.ahead + 0.16], [0.1, 0.12, 0.36], [0.2, 0, 0], 0.03);
}
