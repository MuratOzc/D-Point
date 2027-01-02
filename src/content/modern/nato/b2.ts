import type { AirDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate } from '../../blueprint.ts';
import { body, fin, pair, wing, wingShell, type AirLines, type FoilRow } from '../../air/lines.ts';
import { armourGlass, crew, mod, mods, wings } from '../../air/parts.ts';
import { MK84, NUKE_MODERN, PGU28, drop, lr } from '../../air/stores.ts';
import { B2_PLAN as P, b2Edge, b2Lead, b2Pod, b2Shape, b2Trail } from './b2shape.ts';

const row = (x: number, tc: number, camber = 0): FoilRow => {
  const e = b2Edge(x), c = Math.max(0.05, e.le - e.te);
  return [x, b2Lead(x), e.le, c, tc, (-Math.atan2(b2Trail(x) - b2Lead(x), c) * 180) / Math.PI, camber];
};
export const B2_LINES: AirLines = {
  fuselage: body([
    [9.6, 0.15, 0.2, 0.1, 0.1], [8.3, 0.15, 0.9, 0.7, 0.6, 2.2], [7.3, 0.15, 1.5, 1.3, 1.1, 2.2], [5, 0.15, 2, 2, 1.35, 2.2], [0, 0.15, 2.2, 1.8, 1.35, 2.2], [-4, 0.15, 2, 1.1, 0.8, 2.2], [-8, 0.15, 1.2, 0.35, 0.25, 2.2], [-10, 0.15, 0.2, 0.05, 0.05, 2],
  ]),
  wing: wing([row(0, 0.1), row(P.notch, 0.105), row(P.tooth, 0.1), row(P.kink, 0.13, 0.006), row(P.tip, 0.105, 0.006), row(26.1, 0.07)]),
  tailplane: wing([[0, 0, -9.6, 1, 0.05, 0, 0], [1, 0, -9.9, 0.5, 0.05, 0, 0]]),
  fin: fin([[0, 0, -9, 1, 0.05], [0, 0.1, -9, 1, 0.05]]),
};
export const B2_SHAPE = b2Shape(B2_LINES.wing);
const COLS = [0, 1.25, 2.5, 3.85, 5.2, 7, 9.5, P.kink], ROWS = [0, 0.07, 0.16, 0.3, 0.5, 0.72, 1];
function shell() {
  const at = (x: number, t: number, up: boolean): V3 => {
    const { le, te } = b2Edge(x), z = le + (te - le) * t, pod = x > 2.5 && x < 5.2 && z < 3.5 && z > -4.6 ? b2Pod(x, z) : 0;
    return [x, t % 1 ? (up ? B2_SHAPE.top(x, z) + pod : B2_SHAPE.bottom(x, z)) : (t ? b2Trail(x) : b2Lead(x)) + (up ? 0.01 : -0.01), z];
  };
  return COLS.slice(1).flatMap((x1, i) => ROWS.slice(1).flatMap((t1, k) => [true, false].flatMap((up) => {
    const x0 = COLS[i]!, t0 = ROWS[k]!, a = at(x0, t0, up), b = at(x1, t0, up), c = at(x1, t1, up), d = at(x0, t1, up), mid = (x0 + x1) / 2, glass = up && i < 1 && (k === 1 || k === 2);
    const spec = { ...(glass ? armourGlass('Windscreen', 24) : { mm: 3, name: mid < 2.5 ? 'Centre body skin' : mid < 5.2 && up ? 'Engine bay skin' : 'Left wing skin' }), mat: 'structural' as const, hidden: true }, inside: V3 = [mid, a[1] + (up ? -9 : 9), a[2]], id = `skin_${i}_${k}${up ? 't' : 'b'}`;
    return [plate(`${id}a`, 'hull', [a, b, c], spec, inside), plate(`${id}b`, 'hull', [a, c, d], spec, inside)];
  })));
}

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
    ...mods('eng_in', 'engine', 'inner F118 engine', [3.2, 0.5, -1], [1.1, 1.1, 2.8], 110), ...mods('eng_out', 'engine', 'outer F118 engine', [4.5, 0.5, -1], [1.1, 1.1, 2.8], 110),
    ...mods('fuel_in', 'fuel', 'inner tank', [7.2, 0.1, -0.6], [2, 0.8, 4.5], 80), ...mods('fuel_out', 'fuel', 'outer tank', [11, 0.2, -1.8], [4.5, 0.5, 3], 80),
    ...mods('bay', 'ammo', 'bomb bay', [1.25, -0.4, 0.25], [1.5, 1.2, 5.6], 90, { rounds: 8, order: 0 }),
    ...wings([17, 0.35, -4.7], [15, 0.4, 5], 200),
    mod('tail', 'tail', 'Beaver tail and elevons', [0, 0.2, -8.7], [3, 0.5, 2.2], 110),
    mod('controls', 'controls', 'Flight computers', [0, 0.1, 4.2], [1.4, 0.7, 0.9], 70),
    mod('radar_l', 'radar', 'Left radar array', [2.4, -0.15, 6.4], [0.8, 0.4, 0.5], 40),
    ...mods('gear', 'gear', 'main gear', [6.08, -0.2, 0], [0.8, 0.5, 2.4], 60),
  ],
  plates: pair([...shell(), ...wingShell('wing', B2_LINES.wing.slice(3), { mm: 3, name: 'Left wing skin' })]),
  weapons: [
    { id: 'no_gun', name: 'No gun fitted', kind: 'mg', mount: 'fixed', muzzles: [[0, 0.2, 9.95]], ammo: [{ shell: PGU28, count: 0 }], reloadS: 0, rpm: 60, dispersionMrad: 1 },
    drop('mk84', 'Mk 84 bombs', 'bombs', lr([1.25, -1.35, 1.9], [1.25, -1.35, -1.4]), MK84, 16, { reloadS: 4, salvo: 4, salvos: [1, 2, 4, 8, 16], salvoGapS: 0.14, mrad: 6 }),
    drop('nuke', 'B61 strategic bomb', 'nuke', [[-1.25, -1.35, 0.25]], NUKE_MODERN, 1, { reloadS: 1 }),
  ],
  massKg: 122000, wingArea: 478, wingSpan: 52.43,
  aero: { clAlpha: 4.6, clMax: 1.15, cd0: 0.0092, k: 0.062, machCrit: 0.82 },
  thrust: { dry: 308000, wet: 308000, prop: false }, rates: { rollDegS: 24, pitchDegS: 10, yawDegS: 4 },
  gLimit: [-1, 2.5], vne: 255, stallMs: 59.6, cornerMs: 94, engines: [[3.2, 0.45, -5], [-3.2, 0.45, -5], [4.5, 0.45, -5], [-4.5, 0.45, -5]], cockpit: [0.62, 1.28, 6.25], gearHeight: 2.91, flares: 48, nuclear: true,
};
