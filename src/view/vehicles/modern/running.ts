import * as THREE from 'three';
import type { V3 } from '../../../core/types/ids.ts';
import type { PartGeo, RunningGear, WheelSpot } from '../kit.ts';
import { model, type BlockShape, type Detailer } from './detail.ts';
import { unit3 } from './soup.ts';

const AXLE = new THREE.Matrix4().makeRotationY(Math.PI / 2);

export interface WheelStyle {
  r: number;
  w: number; gap: number; tyre: number;
  hub: number; dish: number;
  bolts?: number;
  ribs?: number;
  holes?: number;
  seg?: number;
}
export function roadWheel(s: WheelStyle): PartGeo {
  const d = model(), seg = s.seg ?? 22, W = s.w / 2, tw = (s.w - s.gap) / 2, ri = s.r - s.tyre, f = W - s.dish;
  d.within(AXLE, () => {
    d.turned('rubber', [[s.r - 0.004, W - tw], [s.r, W - 0.018], [s.r - 0.016, W], [ri, W - 0.004]], seg);
    d.turned('rubber', [[ri, -W + 0.004], [s.r - 0.004, -W], [s.r - 0.004, tw - W]], 16);
    d.turned('base', [[ri + 0.004, W - 0.006], [ri - 0.014, W + 0.002], [ri - 0.038, f + 0.012], [s.hub + 0.055, f - 0.006], [s.hub + 0.045, f + 0.018], [s.hub, f + 0.02]], seg);
    d.turned('base', [[s.hub, f + 0.02], [s.hub * 0.88, f + 0.085], [0, f + 0.094]], 14);
    d.turned('dark', [[0, tw - W + 0.004], [ri * 0.9, tw - W + 0.004]], 12).turned('base', [[ri * 0.5, -W + 0.03], [ri, -W + 0.01]], 12);
    const span = ri - s.hub - 0.1, mid = s.hub + 0.058 + span / 2;
    d.stand([0, 0, f], [0, 0, 1], () => { d.boltRing([0, 0.018, 0], s.hub + 0.026, s.bolts ?? 0, 0.013, 'base'); }, [0, 1, 0]);
    for (let i = 0; i < (s.ribs ?? 0); i++) { const a = (i / s.ribs!) * Math.PI * 2; d.stand([Math.cos(a) * mid, Math.sin(a) * mid, f - 0.006], [0, 0, 1], () => { d.block('base', [0, 0, 0], [span, 0.034, 0.03], { top: [span * 0.9, 0.016], ch: 0.003 }); }, [-Math.sin(a), Math.cos(a), 0]); }
    for (let i = 0; i < (s.holes ?? 0); i++) { const a = ((i + 0.5) / s.holes!) * Math.PI * 2; d.turned('dark', [[span * 0.36, 0], [0, 0]], [Math.cos(a) * mid, Math.sin(a) * mid, f - 0.001], 8).turned('base', [[span * 0.44, -0.004], [span * 0.4, 0.007], [span * 0.35, 0.002]], [Math.cos(a) * mid, Math.sin(a) * mid, f], 8); }
    d.stand([0, s.hub * 0.7, f + 0.088], [0, 0, 1], () => { d.nut([0, 0, 0], 0.011); }, [0, 1, 0]);
  });
  return d.parts();
}

export function sprocket(r: number, w: number, teeth: number, hub = 0.12): PartGeo {
  const d = model(), f = w / 2 - 0.03, step = (Math.PI * 2) / teeth, out = (z: number, side: 1 | -1) => {
    d.soup('steel', (s) => {
      const t = 0.018, p = (a: number, k: number, q: number): V3 => [Math.cos(a) * r * k, Math.sin(a) * r * k, z + q * t], profile = [[0, 0.9], [0.24, 0.93], [0.38, 1.05], [0.62, 1.05], [0.76, 0.93], [1, 0.9]] as const;
      for (let i = 0; i < teeth; i++) for (let k = 0; k < profile.length - 1; k++) {
        const [t0, r0] = profile[k]!, [t1, r1] = profile[k + 1]!, a = Math.PI / 2 + (i - 0.5 + t0) * step, b = Math.PI / 2 + (i - 0.5 + t1) * step, m = (a + b) / 2;
        s.quad(p(a, 0.62, side), p(b, 0.62, side), p(b, r1, side), p(a, r0, side), [0, 0, side], [0, 0, 0.7, 0.7]);
        s.quad(p(a, r0, 1), p(b, r1, 1), p(b, r1, -1), p(a, r0, -1), unit3([Math.cos(m), Math.sin(m), 0]), 0.7);
      }
    });
  };
  d.within(AXLE, () => {
    out(w / 2 - 0.07, 1); out(-w / 2 + 0.07, -1);
    d.turned('base', [[r * 0.78, -w / 2 + 0.09], [r * 0.78, w / 2 - 0.09]], 20);
    d.turned('base', [[r * 0.8, f - 0.02], [r * 0.78, f - 0.006], [r * 0.62, f - 0.006], [r * 0.56, f - 0.05], [hub + 0.03, f - 0.04], [hub, f + 0.02], [hub * 0.8, f + 0.045], [0, f + 0.05]], 22);
    d.stand([0, 0, f - 0.006], [0, 0, 1], () => { d.boltRing([0, 0, 0], r * 0.7, 11, 0.015).boltRing([0, 0.03, 0], hub * 0.62, 6, 0.01); }, [0, 1, 0]);
  });
  return d.parts();
}

export function roller(r: number, w: number): PartGeo {
  const d = model();
  d.within(AXLE, () => {
    for (const z of [-w * 0.36, w * 0.36]) d.turned('rubber', [[r * 0.6, z - w * 0.13], [r, z - w * 0.13], [r, z + w * 0.13], [r * 0.6, z + w * 0.13]], 14);
    d.rod('rubber', [0, 0, -w * 0.45], [0, 0, w * 0.45], r * 0.6, 10);
  });
  return d.parts();
}

export interface LinkStyle { w: number; pitch: number; pads: 1 | 2; horn?: 'centre' | 'twin'; spread?: number; cast?: boolean; }
export function link(s: LinkStyle): PartGeo {
  const d = model(), l = s.pitch, w = s.w, down: BlockShape['rot'] = [Math.PI, 0, 0];
  if (s.cast) {
    d.bx('track', [0, 0.004, -l * 0.06], [w * 0.98, 0.022, l * 0.72]);
    for (const x of [-0.36, 0.36]) d.block('track', [x * w, -0.007, l * 0.42], [w * 0.28, 0.024, l * 0.34], { ch: 0, edge: 0.6 });
    d.bar('steel', [-w * 0.5, 0.004, l * 0.42], [w * 0.5, 0.004, l * 0.42], 0.018, 0.018, [0, 0.7, 0.7], false);
    for (const z of [-0.16, 0.18]) d.block('track', [0, -0.004, z * l], [w * 0.96, 0.026, 0.016], { rot: down, ch: 0, edge: 0.7 });
  } else {
    d.bx('track', [0, 0.004, 0], [w * 0.86, 0.036, l * 0.8]).bar('steel', [-w * 0.44, 0.004, l * 0.5], [w * 0.44, 0.004, l * 0.5], 0.02, 0.02, [0, 0.7, 0.7], false);
    d.both(() => { d.block('track', [w * 0.465, -0.022, l * 0.5], [w * 0.07, 0.046, l * 0.66], { ch: 0, top: [w * 0.055, l * 0.56], edge: 0.65 }); });
  }
  const pad = (x: number, k: number): void => { d.block('rubber', [x, -0.01, 0], [w * k, 0.021, l * (s.cast ? 0.44 : 0.62)], { rot: down, top: [w * k * 0.9, l * (s.cast ? 0.36 : 0.5)], ch: 0 }); };
  if (s.pads === 2) { pad(w * 0.225, 0.37); pad(-w * 0.225, 0.37); } else pad(0, 0.5);
  const horn = (x: number, t: number) => { d.block('track', [x, 0.016, 0], [t, 0.075, l * 0.52], { top: [t * 0.5, l * 0.2], ch: 0, edge: 0.7 }); };
  if (s.horn === 'twin') { const x = w * (s.spread ?? 0.1); horn(x, 0.03); horn(-x, 0.03); } else horn(0, 0.05);
  return d.parts();
}

export function spares(d: Detailer, s: LinkStyle, n: number): void { const parts = link(s); for (let i = 0; i < n; i++) d.place([0, 0.02, (i - (n - 1) / 2) * s.pitch], [0, 0, Math.PI], () => { for (const [mat, geo] of parts) d.put(mat, geo); }); }

export interface ArmPlan { from: [y: number, z: number]; dx: number; w: number; r: number; }
function swingArm({ from: [y, z], w, r }: ArmPlan): PartGeo {
  const d = model(), h = w / 2, drum = (c: V3, q: number, k: number) => { d.turned('base', [[0, -h * k], [q * 0.8, -h * k], [q, -h * k + 0.01], [q, h * k - 0.01], [q * 0.8, h * k], [0, h * k]], c, [0, Math.PI / 2, 0], 9); };
  drum([0, 0, 0], r * 1.5, 1.2); drum([0, -y, -z], r * 1.25, 1);
  d.bar('base', [0, 0, 0], [0, -y, -z], w * 0.8, r * 1.7, [0, 1, 0], false);
  return d.parts();
}

export interface GearPlan {
  r: number; z: number[]; wheel: PartGeo;
  sprocket: WheelSpot; sprocketGeo: PartGeo;
  idler: WheelSpot; idlerGeo?: PartGeo;
  rollers?: { y: number; z: number[]; r: number; w: number };
  link: LinkStyle; sag?: number; arm?: ArmPlan;
}
export const trackGear = (p: GearPlan): RunningGear => ({
  roadWheels: p.z.map((z) => ({ y: p.r + 0.06, z, r: p.r })), wheelGeo: p.wheel,
  sprocket: p.sprocket, sprocketGeo: p.sprocketGeo, idler: p.idler, idlerGeo: p.idlerGeo,
  rollers: p.rollers?.z.map((z) => ({ y: p.rollers!.y, z, r: p.rollers!.r })), rollerGeo: p.rollers && roller(p.rollers.r, p.rollers.w),
  arms: p.arm && [{ spots: p.z.map((z) => ({ y: p.r + 0.06, z, r: p.r, dx: p.arm!.dx })), geo: swingArm(p.arm), from: p.arm.from }],
  linkGeo: link(p.link), linkPitch: p.link.pitch, grip: p.link.pitch * (p.link.cast ? 0.42 : 0.5), sag: p.sag ?? 0.03,
});
