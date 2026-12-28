import * as THREE from 'three';
import type { V3 } from '../../../../core/types/ids.ts';
import type { PartGeo, RunningGear, WheelSpot } from '../../kit.ts';
import { model, type BlockShape } from '../detail.ts';
import { roller } from '../running.ts';
import { unit3 } from '../soup.ts';

const AXLE = new THREE.Matrix4().makeRotationY(Math.PI / 2), PITCH = 0.184, OFFSET = 0.045, DOWN: BlockShape['rot'] = [Math.PI, 0, 0];
export const LEO2_LINK = { w: 0.635, pitch: PITCH };

export interface DishWheel { r: number; w: number; gap: number; tyre: number; hub: number; deep: number; bolts: number; ring: number; cap: number; seg?: number; red?: boolean; }
export function dishWheel(o: DishWheel): PartGeo {
  const d = model(), seg = o.seg ?? 20, W = o.w / 2, g = o.gap / 2, ri = o.r - o.tyre, f = W - o.deep;
  d.within(AXLE, () => {
    d.turned('rubber', [[ri, g], [o.r, g], [o.r, W - 0.012], [o.r - 0.012, W], [ri, W]], seg).turned('rubber', [[ri, -W], [o.r, -W], [o.r, -g], [ri, -g]], 14);
    d.turned('base', [[ri + 0.003, W - 0.004], [ri - 0.012, W - 0.004], [ri - 0.03, f + 0.03], [o.ring + 0.03, f], [o.hub + 0.02, f + 0.006], [o.hub, f + 0.022]], seg);
    d.turned('base', [[o.hub, f + 0.022], [o.hub * 0.92, f + 0.035], [o.hub * 0.62, f + o.cap * 0.7], [o.hub * 0.5, f + o.cap], [0, f + o.cap]], 12);
    if (o.red) d.turned('red', [[o.hub * 0.26, f + o.cap + 0.002], [0, f + o.cap + 0.002]], 6);
    d.turned('base', [[0.03, g + 0.02], [ri, g + 0.004]], 11).turned('base', [[0.03, -W + 0.05], [ri, -W + 0.006]], 12).turned('base', [[ri, -g - 0.004], [0.03, -g - 0.02]], 11);
    d.turned('dark', [[o.hub, -g - 0.02], [o.hub, g + 0.02]], 10);
    d.stand([0, 0, f + 0.002], [0, 0, 1], () => { d.boltRing([0, 0, 0], o.ring, o.bolts, 0.015, 'base'); }, [0, 1, 0]);
  });
  return d.parts();
}

export function ringSprocket(r: number, w: number, teeth: number, o: { spokes: number; hub: number }): PartGeo {
  const d = model(), f = w / 2 - 0.03, step = (Math.PI * 2) / teeth, rows = [[0, 0.88], [0.22, 0.92], [0.38, 1.1], [0.62, 1.1], [0.78, 0.92], [1, 0.88]] as const;
  const disc = (z: number, side: 1 | -1) => d.soup('steel', (s) => {
    const p = (a: number, k: number, q: number): V3 => [Math.cos(a) * r * k, Math.sin(a) * r * k, z + q * 0.018];
    for (let i = 0; i < teeth; i++) for (let k = 0; k < rows.length - 1; k++) {
      const [t0, r0] = rows[k]!, [t1, r1] = rows[k + 1]!, a = Math.PI / 2 + (i - 0.5 + t0) * step, b = Math.PI / 2 + (i - 0.5 + t1) * step, m = (a + b) / 2;
      s.quad(p(a, 0.7, side), p(b, 0.7, side), p(b, r1, side), p(a, r0, side), [0, 0, side], [0, 0, 0.7, 0.7]);
      s.quad(p(a, r0, 1), p(b, r1, 1), p(b, r1, -1), p(a, r0, -1), unit3([Math.cos(m), Math.sin(m), 0]), 0.7);
    }
  });
  d.within(AXLE, () => {
    disc(w / 2 - 0.05, 1); disc(-w / 2 + 0.05, -1);
    d.turned('base', [[r * 0.74, -w / 2 + 0.05], [r * 0.74, w / 2 - 0.05]], 20).turned('dark', [[r * 0.74, f - 0.09], [0, f - 0.09]], 20).turned('base', [[0, -w / 2 + 0.06], [r * 0.74, -w / 2 + 0.06]], 14);
    d.turned('base', [[r * 0.9, f - 0.002], [r * 0.88, f + 0.01], [r * 0.7, f + 0.01], [r * 0.69, f - 0.03]], 24);
    d.turned('base', [[o.hub + 0.01, f - 0.08], [o.hub, f + 0.004], [o.hub * 0.96, f + 0.012], [0, f + 0.012]], 20);
    for (let i = 0; i < o.spokes; i++) { const a = ((i + 0.5) / o.spokes) * Math.PI * 2, u: V3 = [Math.cos(a), Math.sin(a), 0]; d.bar('base', [u[0] * o.hub * 0.97, u[1] * o.hub * 0.97, f - 0.018], [u[0] * r * 0.72, u[1] * r * 0.72, f - 0.018], 0.04, 0.045, [0, 0, 1], false); }
    d.stand([0, 0, f + 0.01], [0, 0, 1], () => { d.boltRing([0, 0, 0], r * 0.79, o.spokes, 0.014, 'base').boltRing([0, 0.002, 0], o.hub * 0.78, 10, 0.015, 'base').boltRing([0, 0.002, 0], o.hub * 0.42, 5, 0.013, 'base'); }, [0, 1, 0]);
  });
  return d.parts();
}

export function padLink(w: number, l: number, o: { pad: [w: number, l: number, h: number]; low: number; horn?: number }): PartGeo {
  const d = model(), [pw, pl, ph] = o.pad, x = pw / 2 + 0.022;
  d.bx('track', [0, 0, 0], [w * 0.88, o.low * 0.9, l * 0.72]);
  for (const k of [1, -1]) {
    d.block('rubber', [k * x, -o.low + ph, 0], [pw, ph, pl], { rot: DOWN, top: [pw * 0.95, pl * 0.9], ch: 0 });
    d.block('track', [k * (w / 2 - 0.024), o.low * 0.75, l * 0.5], [0.048, o.low * 1.65, l * 0.62], { rot: DOWN, top: [0.044, l * 0.46], ch: 0, edge: 0.6 });
  }
  d.block('track', [0, o.low * 0.6, l * 0.5], [0.04, o.low * 1.45, l * 0.6], { rot: DOWN, top: [0.034, l * 0.46], ch: 0, edge: 0.6 });
  d.bar('steel', [-w * 0.45, 0, l * 0.5], [w * 0.45, 0, l * 0.5], 0.024, 0.024, [0, 0.7, 0.7], false);
  d.block('track', [0, o.low * 0.4, 0], [0.055, o.horn ?? 0.075, l * 0.5], { top: [0.03, l * 0.22], ch: 0, edge: 0.7 });
  return d.parts();
}

export const spots = (z: readonly number[], y: number, r: number): WheelSpot[] => z.map((at) => ({ y, z: at, r }));
export const leo2Gear = (): RunningGear => ({
  roadWheels: spots([2.47, 1.615, 0.832, 0.054, -0.794, -1.642, -2.475], 0.445, 0.35),
  wheelGeo: dishWheel({ r: 0.35, w: 0.56, gap: 0.11, tyre: 0.05, hub: 0.078, deep: 0.1, bolts: 8, ring: 0.165, cap: 0.125, red: true }),
  sprocket: { y: 0.77, z: -3.24, r: 0.3064 }, sprocketGeo: ringSprocket(0.335, 0.6, 12, { spokes: 10, hub: 0.18 }),
  idler: { y: 0.78, z: 3.2, r: 0.3 }, idlerGeo: dishWheel({ r: 0.3, w: 0.52, gap: 0.11, tyre: 0.028, hub: 0.07, deep: 0.08, bolts: 8, ring: 0.14, cap: 0.05, seg: 18 }),
  rollers: spots([2.05, 0.82, -0.82, -2.05], 0.97, 0.08), rollerGeo: roller(0.08, 0.4),
  linkGeo: padLink(LEO2_LINK.w, PITCH, { pad: [0.245, 0.15, 0.024], low: 0.05 }), linkPitch: PITCH, linkOffset: OFFSET, sag: 0.03, grip: PITCH / 2,
});
