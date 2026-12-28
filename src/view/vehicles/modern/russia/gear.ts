import * as THREE from 'three';
import type { V3 } from '../../../../core/types/ids.ts';
import type { PartGeo, RunningGear, WheelSpot } from '../../kit.ts';
import { model, type Detailer } from '../detail.ts';
import { roller } from '../running.ts';
import { unit3 } from '../soup.ts';

const AXLE = new THREE.Matrix4().makeRotationY(Math.PI / 2), PITCH = 0.164, TEETH = 12, FRONT: V3 = [0, 0, 1];

export interface Disc { r: number; w: number; gap: number; tyre: number; hub: number; deep: number; ribs?: number; hollows?: number; nuts: number; nut: number; seg?: number; }
export function disc(o: Disc): PartGeo {
  const d = model(), seg = o.seg ?? 30, W = o.w / 2, tw = (o.w - o.gap) / 2, ri = o.r - o.tyre, floor = W - o.deep, foot = o.hub * 1.35;
  const depth = (r: number) => floor + ((r - foot) / (ri - 0.03 - foot)) ** 2 * (o.deep - 0.012);
  d.within(AXLE, () => {
    d.turned('rubber', [[o.r - 0.003, W - tw], [o.r, W - 0.014], [o.r - 0.012, W], [ri, W - 0.002]], seg);
    d.turned('rubber', [[ri, -W], [o.r - 0.003, -W], [o.r - 0.003, tw - W]], 18);
    const mid = (foot + ri - 0.03) / 2;
    d.turned('base', [[ri + 0.002, W - 0.003], [ri - 0.012, W + 0.004], [ri - 0.03, W - 0.012], [mid, depth(mid)], [foot, floor], [foot - 0.002, floor + 0.022], [o.hub, floor + 0.026]], seg);
    d.turned('base', [[o.hub, floor + 0.026], [o.hub * 0.96, floor + 0.05], [o.hub * 0.72, floor + 0.082], [o.hub * 0.3, floor + 0.096], [0, floor + 0.098]], 16);
    d.turned('dark', [[0, tw - W], [ri, tw - W]], 14).turned('base', [[ri * 0.4, -W + 0.05], [ri, -W + 0.01]], 14);
    d.stand([0, 0, floor + 0.022], FRONT, () => { d.boltRing([0, 0, 0], (o.hub + foot) / 2 + 0.004, o.nuts, o.nut, 'base'); }, [0, 1, 0]);
    spokes(o.ribs ?? 0, (a) => {
      const at = (r: number, side: number, up: number): V3 => { const w = 0.012 + (r - foot) * 0.11; return [Math.cos(a) * r - Math.sin(a) * side * w, Math.sin(a) * r + Math.cos(a) * side * w, up]; }, [r0, r1] = [foot - 0.004, ri - 0.034];
      d.soup('base', (s) => {
        const n = (k: number): V3 => unit3([-Math.sin(a) * k, Math.cos(a) * k, 0.8]), top = (r: number) => depth(r) + 0.03 * (1 - (r - r0) / (r1 - r0)) + 0.004;
        for (const [p, q] of [[r0, (r0 + r1) / 2], [(r0 + r1) / 2, r1]] as const) for (const k of [-1, 1]) s.quad(at(p, k * 2, depth(p) - 0.004), at(q, k * 2, depth(q) - 0.004), at(q, k * 0.5, top(q)), at(p, k * 0.5, top(p)), n(k));
        for (const [p, q] of [[r0, (r0 + r1) / 2], [(r0 + r1) / 2, r1]] as const) s.quad(at(p, -0.5, top(p)), at(q, -0.5, top(q)), at(q, 0.5, top(q)), at(p, 0.5, top(p)), FRONT);
      });
    });
    spokes(o.hollows ?? 0, (a) => {
      const r = (foot + ri) / 2 - 0.004, h = (ri - foot) / 2 - 0.03, c: V3 = [Math.cos(a) * r, Math.sin(a) * r, 0];
      d.soup('base', (s) => {
        const ring = (k: number, up: number): V3[] => Array.from({ length: 8 }, (_, i): V3 => { const t = ((i + 0.5) / 8) * Math.PI * 2, u = Math.cos(t) * h * k, v = Math.sin(t) * h * k * (1.15 + 0.35 * Math.cos(t)); return [c[0] + Math.cos(a) * u - Math.sin(a) * v, c[1] + Math.sin(a) * u + Math.cos(a) * v, depth(r + u) + up]; });
        const [lip, top, low] = [ring(1.12, -0.002), ring(1, 0.01), ring(0.72, 0.002)];
        for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, out = unit3([lip[i]![0] - c[0], lip[i]![1] - c[1], 0.2]); s.quad(lip[i]!, lip[j]!, top[j]!, top[i]!, out); s.quad(top[i]!, top[j]!, low[j]!, low[i]!, unit3([-out[0], -out[1], 0.35])); }
      });
    });
  });
  return d.parts();
}
function spokes(n: number, f: (a: number) => void) { for (let i = 0; i < n; i++) f(((i + 0.5) / n) * Math.PI * 2); }

function star(r: number, w: number, holes: number, hub: number): PartGeo {
  const d = model(), step = (Math.PI * 2) / TEETH, tooth = [[0, 0.9], [0.2, 0.93], [0.36, 1.16], [0.5, 1.2], [0.64, 1.16], [0.8, 0.93], [1, 0.9]] as const, inner = 0.72;
  const crown = (d1: Detailer, z: number, side: 1 | -1, open: boolean) => d1.soup('base', (s) => {
    const t = 0.02, p = (a: number, k: number, q: number): V3 => [Math.cos(a) * r * k, Math.sin(a) * r * k, z + q * t];
    for (let i = 0; i < TEETH; i++) for (let k = 0; k < tooth.length - 1; k++) {
      const [t0, r0] = tooth[k]!, [t1, r1] = tooth[k + 1]!, a = Math.PI / 2 + (i - 0.5 + t0) * step, b = Math.PI / 2 + (i - 0.5 + t1) * step, m = (a + b) / 2;
      s.quad(p(a, inner, side), p(b, inner, side), p(b, r1, side), p(a, r0, side), [0, 0, side]);
      s.quad(p(a, r0, 1), p(b, r1, 1), p(b, r1, -1), p(a, r0, -1), unit3([Math.cos(m), Math.sin(m), 0]), 0.6);
    }
    if (!open) return;
    for (let i = 0; i < holes; i++) {
      const a = (i / holes) * Math.PI * 2, wide = (Math.PI / holes) * 0.62, q = (b: number, k: number, up: number): V3 => [Math.cos(b) * k, Math.sin(b) * k, z + up];
      const [n0, n1, f0, f1] = [q(a - 0.42, hub, 0.03), q(a + 0.42, hub, 0.03), q(a - wide, r * 0.74, 0.02), q(a + wide, r * 0.74, 0.02)];
      s.quad(n0, n1, f1, f0, FRONT);
      for (const [e, g, k] of [[n0, f0, -1], [n1, f1, 1]] as const) s.quad(e, g, [g[0], g[1], z - 0.03], [e[0], e[1], z - 0.03], [-Math.sin(a) * k, Math.cos(a) * k, 0]);
    }
  });
  d.within(AXLE, () => {
    crown(d, w / 2 - 0.06, 1, true); crown(d, -w / 2 + 0.06, -1, false);
    d.turned('dark', [[r * 0.72, -w / 2 + 0.05], [r * 0.72, w / 2 - 0.05]], 16).turned('dark', [[hub, 0], [r * 0.72, 0]], 14);
    d.turned('base', [[hub, -0.02], [hub * 1.1, w / 2 - 0.05], [hub * 1.1, w / 2 - 0.02], [hub * 0.7, w / 2 - 0.01], [hub * 0.62, w / 2 + 0.012], [0, w / 2 + 0.016]], 18);
    d.stand([0, 0, w / 2 - 0.042], FRONT, () => { d.boltRing([0, 0, 0], r * 0.83, TEETH, 0.016, 'base'); }, [0, 1, 0]);
  });
  return d.parts();
}

function shoe(w: number): PartGeo {
  const d = model(), l = PITCH;
  for (const k of [1, -1]) {
    d.bx('dark', [k * w * 0.235, 0.002, 0], [w * 0.37, 0.034, l * 0.74]);
    d.bar('track', [k * w * 0.06, -0.022, -0.1 * l], [k * w * 0.41, -0.022, -0.1 * l], 0.05, 0.02, [0, 1, 0], false);
    d.block('dark', [k * w * 0.462, -0.028, l * 0.5], [w * 0.076, 0.05, l * 0.7], { ch: 0.012 });
  }
  d.bx('dark', [0, 0, l * 0.5], [w * 0.1, 0.044, l * 0.62]);
  d.block('dark', [0, 0.018, l * 0.5], [0.05, 0.075, l * 0.5], { top: [0.022, l * 0.2], ch: 0 });
  return d.parts();
}

export interface GearSpec { r: number; z: number[]; wheel: PartGeo; idler: WheelSpot; sprocket: { y: number; z: number }; holes: number; rollers: { y: number; z: number[] }; }
export const rusGear = (p: GearSpec): RunningGear => ({
  roadWheels: p.z.map((z) => ({ y: p.r + 0.06, z, r: p.r })), wheelGeo: p.wheel,
  idler: p.idler, idlerGeo: disc({ r: p.idler.r, w: 0.4, gap: 0.12, tyre: 0.02, hub: 0.06, deep: 0.05, ribs: 6, nuts: 6, nut: 0.01, seg: 20 }),
  sprocket: { ...p.sprocket, r: 0.283 }, sprocketGeo: star(0.283, 0.54, p.holes, 0.085),
  rollers: p.rollers.z.map((z) => ({ y: p.rollers.y, z, r: 0.09 })), rollerGeo: roller(0.09, 0.22),
  linkGeo: shoe(0.58), linkPitch: PITCH, grip: PITCH / 2, sag: 0.03,
});
const Z72 = [2.14, 1.28, 0.43, -0.42, -1.28, -2.14];
const under72 = { r: 0.375, z: Z72, idler: { y: 0.68, z: 2.86, r: 0.26 }, sprocket: { y: 0.75, z: -2.93 }, holes: 6, rollers: { y: 0.92, z: [1.5, 0, -1.5] } };
export const gear90 = (): RunningGear => rusGear({ ...under72, wheel: disc({ r: 0.375, w: 0.44, gap: 0.1, tyre: 0.05, hub: 0.075, deep: 0.085, ribs: 8, nuts: 6, nut: 0.011 }) });
export const gear72 = (): RunningGear => rusGear({ ...under72, wheel: disc({ r: 0.375, w: 0.44, gap: 0.1, tyre: 0.05, hub: 0.075, deep: 0.085, hollows: 6, nuts: 8, nut: 0.01 }) });
export const gear80 = (): RunningGear => rusGear({ r: 0.335, z: [2.14, 1.34, 0.47, -0.33, -1.23, -2.14], wheel: disc({ r: 0.335, w: 0.44, gap: 0.1, tyre: 0.045, hub: 0.06, deep: 0.1, nuts: 10, nut: 0.017 }), idler: { y: 0.72, z: 2.94, r: 0.25 }, sprocket: { y: 0.75, z: -2.82 }, holes: 5, rollers: { y: 0.94, z: [1.6, 0.1, -1.6] } });
