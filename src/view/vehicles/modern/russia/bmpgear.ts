import * as THREE from 'three';
import type { V3 } from '../../../../core/types/ids.ts';
import type { PartGeo } from '../../kit.ts';
import { model } from '../detail.ts';

const AXLE = new THREE.Matrix4().makeRotationY(Math.PI / 2);

export interface DiscStyle { r: number; w: number; tyre: number; hub: number; ribs: number; dish?: number; bolts?: number; seg?: number; }
export function discWheel(s: DiscStyle): PartGeo {
  const d = model(), seg = s.seg ?? 26, W = s.w / 2, ri = s.r - s.tyre, f = W - (s.dish ?? 0.03), mid = (s.hub * 1.9 + ri - 0.03) / 2, span = ri - 0.03 - s.hub * 1.9;
  d.within(AXLE, () => {
    d.turned('rubber', [[ri, -W], [s.r, -W], [s.r, W - 0.014], [s.r - 0.012, W], [ri, W - 0.002]], seg);
    d.turned('base', [[ri + 0.002, W - 0.006], [ri - 0.014, W - 0.002], [ri - 0.026, f + 0.004], [s.hub * 1.8, f + 0.012], [s.hub * 1.7, f + 0.03], [s.hub, f + 0.034], [s.hub * 0.9, f + 0.065], [0, f + 0.07]], seg);
    d.turned('base', [[0.03, -W + 0.03], [ri, -W + 0.012]], 14);
    d.stand([0, 0, f + 0.032], [0, 0, 1], () => { d.boltRing([0, 0, 0], s.hub * 1.36, s.bolts ?? 0, 0.009, 'base'); }, [0, 1, 0]);
    for (let i = 0; i < s.ribs; i++) { const a = (i / s.ribs) * Math.PI * 2; d.stand([Math.cos(a) * mid, Math.sin(a) * mid, f + 0.004], [0, 0, 1], () => { d.block('base', [0, 0, 0], [span, 0.007, 0.036], { top: [span * 0.94, 0.02], ch: 0 }); }, [-Math.sin(a), Math.cos(a), 0]); }
  });
  return d.parts();
}
export function spokedWheel(s: { r: number; w: number; rim: number; hub: number; spokes: number; wide: number }): PartGeo {
  const d = model(), W = s.w / 2, ri = s.r - s.rim, n = s.spokes;
  d.within(AXLE, () => {
    for (const k of [1, -1]) d.turned('base', k > 0 ? [[ri, W - 0.05], [s.r, W - 0.05], [s.r, W], [ri, W - 0.006], [ri, W - 0.05]] : [[ri, -W], [s.r, -W], [s.r, -W + 0.05], [ri, -W + 0.05], [ri, -W]], 24);
    d.turned('base', [[s.hub, -W + 0.02], [s.hub, W - 0.02], [s.hub * 0.7, W - 0.012], [s.hub * 0.6, W + 0.014], [0, W + 0.018]], 16);
    d.stand([0, 0, W - 0.016], [0, 0, 1], () => { d.boltRing([0, 0, 0], s.hub * 0.84, 8, 0.01, 'base'); }, [0, 1, 0]);
    for (const [z, t] of [[W - 0.036, 0.03], [-W + 0.02, 0.02]] as const) for (let i = 0; i < n; i++) {
      const a = Math.PI / 2 + (i / n) * Math.PI * 2, p = (q: number, side: number, h: number): V3 => [Math.cos(a) * q - Math.sin(a) * side, Math.sin(a) * q + Math.cos(a) * side, h];
      d.panel('base', [p(s.hub * 0.8, -s.wide * 0.4, z), p(ri + 0.006, -s.wide * 0.56, z), p(ri + 0.006, s.wide * 0.56, z), p(s.hub * 0.8, s.wide * 0.4, z)], t, { ch: 0.005 });
    }
  });
  return d.parts();
}
