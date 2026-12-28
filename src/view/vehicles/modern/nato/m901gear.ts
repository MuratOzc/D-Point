import * as THREE from 'three';
import type { PartGeo, RunningGear } from '../../kit.ts';
import { model } from '../detail.ts';
import { trackGear } from '../running.ts';
import { cut, disc } from './cut.ts';

const AXLE = new THREE.Matrix4().makeRotationY(Math.PI / 2), TURN = Math.PI * 2, WIDE = 0.381, PITCH = 0.1524;

function wheel(r: number, w: number): PartGeo {
  const d = model(), W = w / 2, tw = 0.115, ri = r - 0.048, f = W - 0.085;
  d.within(AXLE, () => {
    d.turned('rubber', [[r - 0.006, W - tw], [r, W - 0.02], [r - 0.012, W], [ri, W - 0.002]], 26).turned('rubber', [[ri, 0.002 - W], [r - 0.004, -W], [r - 0.004, tw - W]], 18);
    d.turned('base', [[ri + 0.004, W - 0.006], [ri - 0.012, W - 0.004], [ri - 0.03, W - 0.03], [ri - 0.075, f], [0.13, f - 0.004], [0.115, f + 0.01], [0, f + 0.01]], 26);
    d.turned('base', [[0.066, f], [0.066, f + 0.05], [0.05, f + 0.066], [0.05, f + 0.105], [0.036, f + 0.12], [0, f + 0.12]], 14);
    d.turned('dark', [[0, tw - W + 0.004], [ri * 0.92, tw - W + 0.004]], 14).turned('base', [[ri * 0.5, 0.03 - W], [ri, 0.01 - W]], 14);
    d.stand([0, 0, f + 0.01], [0, 0, 1], () => { d.boltRing([0, 0, 0], 0.092, 8, 0.02, 'base'); }, [0, 1, 0]);
  });
  return d.parts();
}
function idler(r: number, w: number): PartGeo {
  const d = model(), W = w / 2;
  d.within(AXLE, () => {
    d.turned('base', [[r - 0.045, -W], [r, -W], [r, W], [r - 0.045, W], [r - 0.045, -W]], 22);
    d.turned('base', [[0, -W + 0.02], [0.05, -W + 0.02], [0.062, W - 0.03], [0.045, W], [0.03, W + 0.03], [0, W + 0.034]], 14);
    for (const z of [W - 0.035, 0.035 - W]) for (let i = 0; i < 5; i++) { const a = (i / 5) * TURN, b = a + 0.32; d.bar('base', [Math.cos(a) * 0.05, Math.sin(a) * 0.05, z], [Math.cos(b) * (r - 0.035), Math.sin(b) * (r - 0.035), z], 0.045, 0.036, [0, 0, 1], false); }
  });
  return d.parts();
}
function sprocket(r: number, w: number, teeth: number): PartGeo {
  const d = model(), step = TURN / teeth, rim: [number, number][] = [];
  for (let i = 0; i < teeth; i++) for (const [t, k] of [[0.08, 0.92], [0.24, 0.94], [0.38, 1.05], [0.62, 1.05], [0.76, 0.94]] as const) { const a = Math.PI / 2 + (i - 0.5 + t) * step; rim.push([Math.cos(a) * r * k, Math.sin(a) * r * k]); }
  d.within(AXLE, () => {
    for (const [z, mat] of [[w / 2 - 0.075, 'base'], [0.04 - w / 2, 'steel']] as const) cut(d, mat, rim, Array.from({ length: 7 }, (_, i) => disc(Math.cos((i / 7) * TURN) * r * 0.63, Math.sin((i / 7) * TURN) * r * 0.63, 0.046, 12)), z, 0.036);
    d.turned('base', [[0.075, 0.05 - w / 2], [0.075, w / 2 - 0.04], [0.085, w / 2 - 0.035], [0.07, w / 2], [0, w / 2 + 0.004]], 16);
    d.stand([0, 0, w / 2 - 0.039], [0, 0, 1], () => { d.boltRing([0, 0, 0], r * 0.86, 10, 0.014); }, [0, 1, 0]);
  });
  return d.parts();
}
function shoe(): PartGeo {
  const d = model(), w = WIDE, l = PITCH;
  d.bx('track', [0, 0.004, 0], [w * 0.84, 0.03, l * 0.62]).bar('steel', [-w * 0.51, 0.004, l * 0.5], [w * 0.51, 0.004, l * 0.5], 0.034, 0.034, [0, 0.7, 0.7]);
  for (const x of [-0.42, -0.3, 0.3, 0.42]) d.bx('track', [x * w, -0.002, l * 0.36], [w * 0.075, 0.042, l * 0.5]);
  d.block('rubber', [0, -0.008, 0], [w * 0.52, 0.036, l * 0.64], { rot: [Math.PI, 0, 0], top: [w * 0.47, l * 0.5], ch: 0 });
  d.block('track', [0, 0.016, 0], [0.05, 0.08, l * 0.5], { top: [0.024, l * 0.18], ch: 0, edge: 0.7 });
  return d.parts();
}

export const carrierGear = (): RunningGear => ({
  ...trackGear({
    r: 0.305, z: [1.334, 0.667, 0, -0.667, -1.334], wheel: wheel(0.305, 0.33),
    sprocket: { y: 0.62, z: 2.02, r: 0.24 }, sprocketGeo: sprocket(0.24, 0.32, 10), idler: { y: 0.57, z: -2.04, r: 0.22, dx: -0.04 }, idlerGeo: idler(0.22, 0.28),
    link: { w: WIDE, pitch: PITCH, pads: 1 }, sag: 0.05, arm: { from: [0.13, 0.3], dx: -0.2, w: 0.08, r: 0.042 },
  }),
  linkGeo: shoe(),
});
