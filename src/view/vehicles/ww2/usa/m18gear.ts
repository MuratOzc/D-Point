import * as THREE from 'three';
import { xf, type PartGeo, type RunningGear } from '../../kit.ts';
import { part, row, swingArm, teeth } from '../running.ts';
import type { Shop } from '../shop.ts';
import { dish } from './m24gear.ts';

const HALF = Math.PI / 2, PITCH = 0.155, WIDE = 0.36, AXLE = 0.39, R = 0.33;
const ROLLERS = [1.12, 0.394, -0.338, -1.06], SPROCKET = { y: 0.7, z: 2.12, r: 0.3194 }, IDLER = { y: 0.69, z: -2.12, r: 0.3 };

const drive = (): PartGeo => part((s) => {
  for (const x of [0.145, -0.145]) teeth(s, 'steel', 14, 0.312, 0.372, 0.03, x, 0.235);
  s.spin('base', [[0.25, -0.13], [0.25, 0.13]], 26);
  s.spin('base', [[0.262, 0.158], [0.262, 0.178], [0.242, 0.182], [0.225, 0.12], [0.15, 0.075], [0.105, 0.075], [0.1, 0.12], [0.08, 0.135], [0, 0.138]], 28);
  s.spin('base', [[0.03, -0.13], [0.25, -0.14]], 14);
  s.spokes(14, () => { s.bolt([0.16, 0.285, 0], [1, 0, 0], 0.014, 0.014, 'base'); }, Math.PI / 14);
  s.spokes(8, () => { s.bolt([0.076, 0.128, 0], [1, 0, 0], 0.016, 0.02, 'base'); });
  s.spokes(6, () => { s.add('hull', 'dark', new THREE.CircleGeometry(0.03, 8).rotateY(HALF), xf([0.103, 0.185, 0], [0, 0, 0.55])); });
});

export const m18Link = (): PartGeo => part((s) => {
  const p = PITCH;
  for (const z of [0.21, -0.21]) s.block('track', [0, 0, z * p], [WIDE * 0.94, 0.036, p * 0.2], 'XxYyZz', { Y: 0.4, y: 0.4 }).block('track', [0, -0.032, z * p], [WIDE * 0.9, 0.028, p * 0.13], 'XxyZz', { y: 1 });
  for (const k of [1, -1]) {
    s.block('track', [k * 0.055, 0, 0], [0.026, 0.026, p * 0.44], 'XxYy', { Y: 0.3, y: 0.4 }, [0, k * 0.55, 0]);
    s.block('track', [k * 0.155, 0, 0], [0.03, 0.03, p * 0.4], 'XxYy', { Y: 0.3, y: 0.4 });
    s.block('steel', [k * (WIDE / 2 - 0.006), 0, p * 0.5], [0.026, 0.04, p * 0.5], `${k > 0 ? 'X' : 'x'}YyZz`, { Y: 0.5, y: 0.6 });
  }
  s.block('track', [0, 0.012, 0], [0.05, 0.05, p * 0.5], 'XxYy', { Y: 0.3 }).block('track', [0, 0.075, 0], [0.036, 0.09, p * 0.34], 'XxYZz', { Y: 0.7 });
});

const wheels = (dx?: number) => row(5, 1.465, 0.7325, AXLE, R, dx);
export const m18Running = (): RunningGear => ({
  roadWheels: wheels(), wheelGeo: dish(R, 0.11, { tyre: 0.045, rim: 0.03, deep: 0.055, flange: 0.15, nuts: 10, nut: 0.017, seg: 28 }),
  sprocket: SPROCKET, sprocketGeo: drive(),
  idler: IDLER, idlerGeo: dish(IDLER.r, 0.1, { tyre: 0.035, rim: 0.025, deep: 0.055, flange: 0.13, nuts: 8, nut: 0.016, seg: 26 }),
  rollers: ROLLERS.map((z) => ({ y: 0.86, z, r: 0.125 })), rollerGeo: dish(0.125, 0.08, { tyre: 0.026, rim: 0.004, deep: 0.03, flange: 0.055, nuts: 5, nut: 0.011, seg: 16, plain: true }),
  arms: [{ spots: wheels(-0.19), geo: swingArm([0.13, -0.27], 0.07, 0.1, 0.07), from: [0.13, -0.27] }],
  linkGeo: m18Link(), linkPitch: PITCH, linkOffset: 0.026, sag: 0.02,
});

export function m18Suspension(s: Shop): void {
  for (const [i, { z }] of wheels().entries()) {
    s.spin('base', [[0.1, 0], [0.095, 0.05], [0.06, 0.07], [0, 0.07]], 12, [0.9, AXLE + 0.13, z - 0.27]);
    if (i !== 2) s.rod('base', [1.0, 0.52, z - 0.1], [1.0, 0.8, z - 0.3], 0.034, 8).rod('steel', [1.0, 0.42, z - 0.03], [1.0, 0.52, z - 0.1], 0.02, 6).slab('base', [0.97, 0.8, z - 0.33], [0.14, 0.08, 0.2], [0.2, 0, 0], 0.02);
  }
  for (const z of ROLLERS) s.block('base', [0.97, 0.86, z], [0.16, 0.07, 0.08]);
  s.spin('cast', [[0.27, 0], [0.26, 0.06], [0.17, 0.12], [0, 0.12]], 20, [0.89, SPROCKET.y, SPROCKET.z]).slab('cast', [0.95, 0.66, IDLER.z + 0.14], [0.1, 0.11, 0.34], [0.2, 0, 0], 0.03);
}
