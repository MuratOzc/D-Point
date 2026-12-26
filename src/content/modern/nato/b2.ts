import type { AirDef } from '../../../core/types/vehicles.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines, type FoilRow } from '../../air/lines.ts';
import { armourGlass, crew, mod, mods, wings } from '../../air/parts.ts';
import { MK84, NUKE_MODERN, PGU28, drop, lr } from '../../air/stores.ts';

const SWEEP = 0.6494, NOSE = 9.9;
export const B2_PLAN = { sweep: SWEEP, nose: NOSE, tail: 21.03, notchIn: 4.9, point: 8.6, notchOut: 17.55, tip: 24.1, span: 26.2 };
const aft = (x: number) => {
  const p = B2_PLAN;
  const n1 = p.tail - SWEEP * p.notchIn, pt = n1 + SWEEP * (p.point - p.notchIn), n2 = pt - SWEEP * (p.notchOut - p.point);
  if (x <= p.notchIn) return p.tail - SWEEP * x;
  if (x <= p.point) return n1 + SWEEP * (x - p.notchIn);
  if (x <= p.notchOut) return pt - SWEEP * (x - p.point);
  return Math.min(n2 + SWEEP * (x - p.notchOut), SWEEP * p.span + SWEEP * (p.span - x));
};
export const b2Edge = (x: number): { le: number; te: number } => ({ le: NOSE - SWEEP * x, te: NOSE - aft(x) });
const row = (x: number, y: number, tc: number): FoilRow => {
  const e = b2Edge(x);
  return [x, y, e.le, Math.max(0.05, e.le - e.te), tc, 0, 0];
};
export const B2_LINES: AirLines = {
  fuselage: body([
    [8.4, 0.05, 0.15, 0.2, 0.1], [7.4, 0.1, 0.95, 0.95, 0.4, 2.2], [6, 0.1, 1.5, 1.5, 0.7, 2.2], [3.6, 0.1, 1.85, 1.75, 0.95, 2.2], [0, 0.1, 1.95, 1.55, 1, 2.2], [-4, 0.1, 1.7, 1, 0.75, 2.2], [-8, 0.05, 0.9, 0.35, 0.3, 2.2], [-9.6, 0, 0.2, 0.1, 0.1, 2],
  ]),
  wing: wing([row(0, 0, 0.1), row(4.9, 0, 0.115), row(8.6, 0, 0.09), row(13, 0.02, 0.09), row(17.55, 0.05, 0.1), row(24.1, 0.1, 0.09), row(25.9, 0.12, 0.07)]),
  tailplane: wing([[0, 0, -9.6, 1, 0.05, 0, 0], [1, 0, -9.9, 0.5, 0.05, 0, 0]]),
  fin: fin([[0, 0, -9, 1, 0.05], [0, 0.1, -9, 1, 0.05]]),
};

export const b2: AirDef = {
  kind: 'air', id: 'b2', era: 'modern', cls: 'bomber', name: 'B-2A Spirit', short: 'B-2A', nation: 'USA', cost: 1100, alwaysLoaded: true,
  blurb: 'A 52 metre flying wing with no tail and no guns. Missile seekers and radar struggle to hold it, and two bays of bombs rewrite the ground below.',
  tips: [
    'No gun and few flares. Fly high, stay quiet and leave the moment the bays are empty.',
    'Turns are wide. Plan the exit heading before the bomb run starts.',
    'Each pass drops four 2,000 lb bombs. Put the middle of the stick on the target and make four passes.',
  ],
  dims: [52.43, 5.18, 21.03], paint: { base: 0x3f4448, camo: [0x3a3f43, 0x44494d] },
  crew: [crew('pilot', 'Mission pilot', [0.62, 0.75, 6], [0.55, 1, 0.8]), crew('pilot', 'Mission commander', [-0.62, 0.75, 6], [0.55, 1, 0.8])],
  modules: [
    ...mods('eng_in', 'engine', 'inner F118 engine', [3.1, 0.35, -1.6], [1.1, 1.1, 2.8], 110), ...mods('eng_out', 'engine', 'outer F118 engine', [4.5, 0.3, -1.9], [1.1, 1.1, 2.8], 110),
    ...mods('fuel_in', 'fuel', 'inner tank', [6.6, 0, -0.6], [2, 0.8, 4.5], 80), ...mods('fuel_out', 'fuel', 'outer tank', [11, 0, -2.4], [4.5, 0.5, 3], 80),
    ...mods('bay', 'ammo', 'bomb bay', [1, -0.25, 1], [1.5, 1.2, 5.6], 90, { rounds: 8, order: 0 }),
    ...wings([16.5, 0.05, -5.2], [15, 0.4, 5], 200),
    mod('tail', 'tail', 'Beaver tail and elevons', [0, 0.1, -9.6], [3, 0.5, 2.2], 110),
    mod('controls', 'controls', 'Flight computers', [0, 0.1, 4.2], [1.4, 0.7, 0.9], 70),
    mod('radar_l', 'radar', 'Left radar array', [1.9, -0.05, 7.6], [0.8, 0.4, 0.5], 40),
    ...mods('gear', 'gear', 'main gear', [3.8, -0.5, 1.2], [0.8, 0.5, 2.4], 60),
  ],
  plates: [
    ...bodyShell('hump', B2_LINES.fuselage, [7.4, 6, 3.6, 0, -4, -8], (bay, seg) => (bay === 0 && seg < 4 ? armourGlass('Windscreen', 24) : { mm: 3, name: 'Centre body skin' }), 10, { front: { mm: 4, name: 'Nose skin' } }),
    ...pair(wingShell('wing', B2_LINES.wing, { mm: 3, name: 'Left wing skin' })),
  ],
  weapons: [
    { id: 'no_gun', name: 'No gun fitted', kind: 'mg', mount: 'fixed', muzzles: [[0, 0.2, 9.95]], ammo: [{ shell: PGU28, count: 0 }], reloadS: 0, rpm: 60, dispersionMrad: 1 },
    drop('mk84', 'Mk 84 bombs', 'bombs', lr([1, -1.25, 2.6], [1, -1.25, 0.4]), MK84, 16, { reloadS: 4, salvo: 4, salvos: [1, 2, 4, 8, 16], salvoGapS: 0.14, mrad: 6 }),
    drop('nuke', 'B61 strategic bomb', 'nuke', [[-1, -1.25, 1.5]], NUKE_MODERN, 1, { reloadS: 1 }),
  ],
  massKg: 122000, wingArea: 478, wingSpan: 52.43,
  aero: { clAlpha: 4.6, clMax: 1.15, cd0: 0.0092, k: 0.062, machCrit: 0.82 },
  thrust: { dry: 308000, wet: 308000, prop: false }, rates: { rollDegS: 24, pitchDegS: 10, yawDegS: 4 },
  gLimit: [-1, 2.5], vne: 255, stallMs: 59.6, cornerMs: 94, engines: [[3.1, 0.6, -5], [-3.1, 0.6, -5], [4.5, 0.55, -5], [-4.5, 0.55, -5]], cockpit: [0.62, 1.28, 6.25], gearHeight: 2.9, flares: 48, nuclear: true,
};
