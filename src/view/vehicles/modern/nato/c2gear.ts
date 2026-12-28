import * as THREE from 'three';
import type { V3 } from '../../../../core/types/ids.ts';
import type { PartGeo, RunningGear } from '../../kit.ts';
import { model } from '../detail.ts';
import { roller } from '../running.ts';
import { unit3 } from '../soup.ts';

const AXLE = new THREE.Matrix4().makeRotationY(Math.PI / 2), PITCH = 0.182, WIDE = 0.65, TEETH = 13;

function wheel(r: number, w: number, o: { tyre: number; plate: number; nuts?: number; holes?: number }): PartGeo {
  const d = model(), h = w / 2, tw = w * 0.4, ri = r - o.tyre, f = h - 0.15;
  d.within(AXLE, () => {
    d.turned('rubber', [[r, h - tw], [r, h - 0.014], [r - 0.014, h], [ri, h]], 22).turned('rubber', [[ri, -h], [r, -h], [r, tw - h], [ri * 0.95, tw - h]], 18);
    d.turned('base', [[ri + 0.003, h - 0.004], [ri - 0.022, h + 0.004], [ri - 0.034, h - 0.008], [o.plate + 0.03, f + 0.012], [o.plate, f], [0.13, f]], 22);
    d.turned('base', [[0.13, f + 0.03], [0.112, f + 0.036], [0.108, f + 0.012]], 8).turned('base', [[0.13, f], [0.13, f + 0.03]], 8);
    d.turned('base', [[0.108, f + 0.012], [0.088, f + 0.012], [0.082, f + 0.04], [0.036, f + 0.13], [0.03, f + 0.145], [0, f + 0.147]], 14);
    d.turned('base', [[0.06, 0.02 - h], [ri, 0.012 - h]], 14).turned('dark', [[0, tw - h + 0.004], [ri * 0.95, tw - h + 0.004]], 14);
    d.stand([0, 0, f], [0, 0, 1], () => { d.boltRing([0, 0, 0], (o.plate + 0.13) / 2 + 0.004, o.nuts ?? 0, 0.02, 'base'); }, [0, 1, 0]);
    for (let i = 0; i < (o.holes ?? 0); i++) { const a = (i / o.holes!) * Math.PI * 2; d.turned('dark', [[0.036, 0], [0, 0]], [Math.cos(a) * 0.185, Math.sin(a) * 0.185, f + 0.004], 7); }
  });
  return d.parts();
}

function drive(r: number, w: number): PartGeo {
  const d = model(), step = (Math.PI * 2) / TEETH, h = w / 2 - 0.02;
  d.within(AXLE, () => {
    for (const s of [1, -1] as const) d.soup('steel', (q) => {
      const p = (a: number, k: number, z: number): V3 => [Math.cos(a) * r * k, Math.sin(a) * r * k, s * h + z], rim = [[0, 0.84], [0.2, 0.86], [0.34, 1.07], [0.66, 1.07], [0.8, 0.86], [1, 0.84]] as const;
      for (let i = 0; i < TEETH; i++) for (let k = 0; k < rim.length - 1; k++) {
        const [t0, r0] = rim[k]!, [t1, r1] = rim[k + 1]!, a = Math.PI / 2 + (i - 0.5 + t0) * step, b = Math.PI / 2 + (i - 0.5 + t1) * step, m = (a + b) / 2;
        for (const z of s > 0 ? [0.016, -0.016] : [-0.016]) q.quad(p(a, 0.52, z), p(b, 0.52, z), p(b, r1, z), p(a, r0, z), [0, 0, Math.sign(z)], [0, 0, 0.6, 0.6]);
        q.quad(p(a, r0, 0.016), p(b, r1, 0.016), p(b, r1, -0.016), p(a, r0, -0.016), unit3([Math.cos(m), Math.sin(m), 0]), 0.6);
      }
    });
    for (let i = 0; i < TEETH; i++) { const a = Math.PI / 2 + (i + 0.5) * step; d.turned('dark', [[0.034, 0], [0, 0]], [Math.cos(a) * r * 0.74, Math.sin(a) * r * 0.74, h + 0.019], 7); }
    d.turned('base', [[r * 0.56, -h], [r * 0.56, h + 0.012], [r * 0.54, h + 0.03], [r * 0.36, h + 0.03], [r * 0.33, h - 0.02], [r * 0.24, h - 0.02], [r * 0.22, h + 0.012], [0, h + 0.012]], 20);
    d.stand([0, 0, h + 0.03], [0, 0, 1], () => { d.boltRing([0, 0, 0], r * 0.45, 12, 0.018, 'base').boltRing([0, -0.018, 0], r * 0.13, 6, 0.011, 'base'); }, [0, 1, 0]);
  });
  return d.parts();
}

export function boneLink(l: number, wide: number): PartGeo {
  const d = model(), x = wide / 2;
  d.bx('track', [0, 0.004, 0], [wide * 0.84, 0.034, l * 0.72]);
  for (const z of [-0.28, 0.28]) d.bar('steel', [-x, 0.002, z * l], [x, 0.002, z * l], 0.034, 0.034, [0, 0.7, 0.7], false);
  d.both(() => {
    d.block('rubber', [wide * 0.225, -0.012, 0], [wide * 0.36, 0.024, l * 0.66], { rot: [Math.PI, 0, 0], top: [wide * 0.34, l * 0.54], ch: 0 });
    const c = l * 0.5, bone = [[-0.07, 0.014], [-0.046, 0.032], [-0.02, 0.018], [0.02, 0.018], [0.046, 0.032], [0.07, 0.014], [0.07, -0.014], [0.046, -0.032], [0.02, -0.018], [-0.02, -0.018], [-0.046, -0.032], [-0.07, -0.014]] as const;
    d.soup('track', (s) => {
      const at = (i: number, k: number): V3 => { const [z, y] = bone[(i + 12) % 12]!; return [x - 0.036 + k, y + 0.002, c + z]; };
      for (const [a, b, e, g] of [[11, 0, 1, 10], [1, 2, 9, 10], [2, 3, 8, 9], [3, 4, 7, 8], [4, 5, 6, 7]] as const) s.quad(at(a, 0.04), at(b, 0.04), at(e, 0.04), at(g, 0.04), [1, 0, 0], 0.7);
      for (let i = 0; i < 12; i++) { const [p, q] = [bone[i]!, bone[(i + 1) % 12]!]; s.quad(at(i, 0), at(i + 1, 0), at(i + 1, 0.04), at(i, 0.04), unit3([0, q[0] - p[0], p[1] - q[1]]), 0.4); }
    });
  });
  d.block('track', [0, -0.012, l * 0.5], [0.055, 0.032, l * 0.5], { ch: 0, edge: 0.6 }).block('track', [0, 0.016, l * 0.5], [0.05, 0.085, l * 0.42], { top: [0.024, l * 0.2], ch: 0, edge: 0.7 });
  return d.parts();
}

export const gear = (): RunningGear => ({
  roadWheels: [2.42, 1.51, 0.63, -0.45, -1.34, -2.38].map((z) => ({ y: 0.46, z, r: 0.4 })), wheelGeo: wheel(0.4, 0.6, { tyre: 0.05, plate: 0.225, nuts: 10 }),
  idler: { y: 0.8, z: 3.24, r: 0.3 }, idlerGeo: wheel(0.3, 0.56, { tyre: 0.03, plate: 0.24, holes: 6 }),
  sprocket: { y: 0.7, z: -3.16, r: 0.3466 }, sprocketGeo: drive(0.3466, 0.62),
  rollers: [1.07, -0.9, -1.86].map((z) => ({ y: 0.93, z, r: 0.1 })), rollerGeo: roller(0.1, 0.44),
  linkGeo: boneLink(PITCH, WIDE), linkPitch: PITCH, grip: PITCH * 0.5, sag: 0.03,
});
