import * as THREE from 'three';
import type { V3 } from '../../../../core/types/ids.ts';
import type { PartGeo, RunningGear } from '../../kit.ts';
import { model } from '../detail.ts';
import { roller } from '../running.ts';
import { unit3 } from '../soup.ts';
import { boneLink } from './c2gear.ts';

const AXLE = new THREE.Matrix4().makeRotationY(Math.PI / 2), PITCH = 0.194, TEETH = 11;

function wheel(r: number, w: number): PartGeo {
  const d = model(), h = w / 2, tw = w * 0.4, ri = r - 0.045, f = h - 0.095;
  d.within(AXLE, () => {
    d.turned('rubber', [[r, h - tw], [r, h - 0.014], [r - 0.014, h], [ri, h]], 22).turned('rubber', [[ri, -h], [r, -h], [r, tw - h], [ri * 0.95, tw - h]], 16);
    d.turned('base', [[ri + 0.003, h - 0.006], [ri - 0.018, h + 0.002], [ri - 0.034, h - 0.012], [0.2, f], [0.095, f + 0.012]], 22);
    d.turned('base', [[0.095, f + 0.012], [0.09, f + 0.05], [0.07, f + 0.07], [0.062, f + 0.062], [0, f + 0.062]], 14);
    d.turned('base', [[0.06, 0.02 - h], [ri, 0.012 - h]], 12).turned('dark', [[0, tw - h + 0.004], [ri * 0.95, tw - h + 0.004]], 12);
    d.stand([0, 0, f + 0.004], [0, 0, 1], () => { d.boltRing([0, 0, 0], 0.155, 10, 0.0155, 'base'); }, [0, 1, 0]);
  });
  return d.parts();
}

function drive(r: number, w: number): PartGeo {
  const d = model(), step = (Math.PI * 2) / TEETH, h = w / 2 - 0.02;
  d.within(AXLE, () => {
    for (const s of [1, -1] as const) d.soup('steel', (q) => {
      const p = (a: number, k: number, z: number): V3 => [Math.cos(a) * r * k, Math.sin(a) * r * k, s * h + z], rim = [[0, 0.88], [0.16, 0.9], [0.32, 1.09], [0.44, 1.14], [0.56, 1.14], [0.68, 1.09], [0.84, 0.9], [1, 0.88]] as const;
      for (let i = 0; i < TEETH; i++) for (let k = 0; k < rim.length - 1; k++) {
        const [t0, r0] = rim[k]!, [t1, r1] = rim[k + 1]!, a = Math.PI / 2 + (i - 0.5 + t0) * step, b = Math.PI / 2 + (i - 0.5 + t1) * step, m = (a + b) / 2, in0 = 0.72 + 0.035 * Math.cos(t0 * Math.PI * 2), in1 = 0.72 + 0.035 * Math.cos(t1 * Math.PI * 2);
        q.quad(p(a, in0, 0.018 * s), p(b, in1, 0.018 * s), p(b, r1, 0.018 * s), p(a, r0, 0.018 * s), [0, 0, s], [0.3, 0.3, 0.6, 0.6]);
        q.quad(p(a, r0, 0.018), p(b, r1, 0.018), p(b, r1, -0.018), p(a, r0, -0.018), unit3([Math.cos(m), Math.sin(m), 0]), 0.6);
      }
    });
    d.turned('base', [[r * 0.8, -h], [r * 0.8, h + 0.008], [r * 0.7, h + 0.012], [r * 0.66, h - 0.01], [r * 0.62, h - 0.16], [r * 0.42, h - 0.18], [r * 0.4, h - 0.13], [r * 0.24, h - 0.13], [r * 0.22, h - 0.09], [0, h - 0.09]], 22);
    for (const a of [0.6, 2.7, 4.8]) for (const k of [-0.24, 0, 0.24]) d.turned('dark', [[0.034, 0], [0, 0]], [Math.cos(a + k) * r * 0.53, Math.sin(a + k) * r * 0.53, h - 0.166], 7);
    d.stand([0, 0, h - 0.13], [0, 0, 1], () => { d.boltRing([0, 0, 0], r * 0.32, 11, 0.014, 'base'); }, [0, 1, 0]);
  });
  return d.parts();
}

export const gear = (): RunningGear => ({
  roadWheels: [2.31, 1.389, 0.605, -0.11, -0.853, -1.574, -2.31].map((z) => ({ y: 0.378, z, r: 0.318 })), wheelGeo: wheel(0.318, 0.56),
  idler: { y: 0.7, z: 3.24, r: 0.318 }, idlerGeo: wheel(0.318, 0.56),
  sprocket: { y: 0.8, z: -2.98, r: 0.3096 }, sprocketGeo: drive(0.3096, 0.6),
  rollers: [1.7, -1.2].map((z) => ({ y: 0.94, z, r: 0.09 })), rollerGeo: roller(0.09, 0.4),
  linkGeo: boneLink(PITCH, 0.635), linkPitch: PITCH, grip: PITCH * 0.5, sag: 0.03,
});
