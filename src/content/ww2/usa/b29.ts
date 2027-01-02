import type { AirDef } from '../../../core/types/vehicles.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines, type SecRow } from '../../air/lines.ts';
import { armour, crew, mod, mods, wings } from '../../air/parts.ts';
import { plate } from '../../blueprint.ts';
import { AN_M64, M2_API, NUKE_WW2, drop, guns } from '../../air/stores.ts';

const nacelle = (x: number, y: number, z: number, tail: SecRow[]) => body([
  [z, y - 0.18, 0.57, 0.73, 0.75, 2.1, 2.2], [z - 0.07, y - 0.18, 0.63, 0.78, 0.8, 2.1, 2.3], [z - 0.25, y - 0.18, 0.69, 0.84, 0.87, 2.1, 2.4], [z - 0.75, y - 0.18, 0.76, 0.91, 0.98, 2.1, 2.5],
  [z - 1.35, y - 0.18, 0.81, 0.95, 1.06, 2.1, 2.5], [z - 2.05, y - 0.18, 0.84, 0.93, 1.1, 2.1, 2.5], ...tail.map(([dz, dy, ...r]): SecRow => [z + dz, y + dy, ...r]),
], x);
export const B29_LINES: AirLines & { inner: ReturnType<typeof body>; outer: ReturnType<typeof body> } = {
  fuselage: body([
    [10.62, -0.02, 0.03, 0.03, 0.03], [10.56, -0.04, 0.28, 0.28, 0.27], [10.38, -0.05, 0.55, 0.55, 0.54], [10.05, -0.05, 0.82, 0.82, 0.8], [9.5, -0.04, 1.07, 1.08, 1.05], [8.7, -0.02, 1.27, 1.29, 1.27],
    [7.6, 0, 1.4, 1.42, 1.41], [6, 0, 1.47, 1.47, 1.47], [-3.6, 0, 1.47, 1.47, 1.47], [-6, 0.05, 1.45, 1.42, 1.37], [-8, 0.17, 1.35, 1.3, 1.25], [-10, 0.3, 1.2, 1.16, 1.13], [-12, 0.42, 1.04, 1, 0.98],
    [-14, 0.55, 0.88, 0.85, 0.83], [-16, 0.68, 0.72, 0.71, 0.67], [-18, 0.84, 0.57, 0.58, 0.54], [-18.95, 0.92, 0.5, 0.51, 0.49], [-19.2, 0.94, 0.46, 0.47, 0.44], [-19.4, 0.95, 0.34, 0.35, 0.33], [-19.52, 0.95, 0.16, 0.16, 0.16], [-19.55, 0.95, 0.03, 0.03, 0.03],
  ]),
  wing: wing([
    [0.6, -0.1, 2.05, 5.55, 0.2, 3], [1.6, -0.03, 1.87, 5.33, 0.19, 3], [4.75, 0.2, 1.5, 4.93, 0.18, 3], [5.7, 0.27, 1.385, 4.58, 0.178, 3], [9.49, 0.57, 0.93, 4, 0.165, 2.5], [15, 1, 0.28, 3.2, 0.14, 1.5], [20.6, 1.43, -0.39, 2.36, 0.105, 0.5],
    [21.3, 1.49, -0.62, 1.95, 0.09, 0.5], [21.52, 1.51, -1, 1.15, 0.08, 0.5],
  ]),
  tailplane: wing([[0.2, 1.25, -14.63, 3.52, 0.11, 0, 0], [5.6, 1.27, -15.99, 1.69, 0.1, 0, 0], [6.3, 1.27, -16.31, 1.14, 0.09, 0, 0], [6.57, 1.27, -16.75, 0.3, 0.07, 0, 0]]),
  fin: fin(([
    [1.2, -8.5, -18.86, 0.34], [1.5, -9.3, -18.86, 0.4], [1.66, -10.05, -18.85, 0.44], [1.93, -11.05, -18.82, 0.5], [2.32, -12, -18.73, 0.52], [2.87, -13, -18.58, 0.5], [3.25, -13.5, -18.49, 0.47], [3.67, -13.98, -18.38, 0.44], [4.19, -14.46, -18.25, 0.4],
    [4.85, -14.93, -18.08, 0.34], [5.3, -15.17, -17.96, 0.3], [5.79, -15.43, -17.76, 0.25], [6.05, -15.62, -17.58, 0.21], [6.3, -15.89, -17.28, 0.16], [6.44, -16.15, -16.98, 0.1], [6.5, -16.4, -16.7, 0.04],
  ] as const).map(([y, le, te, w]) => [0, y, le, le - te, w / (le - te)])),
  inner: nacelle(4.33, 0.18, 4.19, [[-3.55, -0.24, 0.82, 0.68, 0.98, 2.1, 2.4], [-4.95, -0.3, 0.72, 0.46, 0.77, 2.1, 2.3], [-6.3, -0.3, 0.53, 0.22, 0.57, 2], [-7.1, -0.28, 0.36, 0.15, 0.41, 2], [-7.8, -0.3, 0.17, 0.11, 0.2, 2], [-8.08, -0.32, 0.03, 0.03, 0.04, 2]]),
  outer: nacelle(9.49, 0.58, 3.59, [[-2.75, -0.2, 0.8, 0.8, 1, 2.1, 2.4], [-3.6, -0.2, 0.68, 0.52, 0.82, 2.1, 2.3], [-4.6, -0.2, 0.48, 0.25, 0.56, 2], [-5.4, -0.18, 0.24, 0.12, 0.26, 2], [-5.75, -0.2, 0.05, 0.04, 0.06, 2]]),
};

export const b29: AirDef = {
  kind: 'air', id: 'b29', era: 'ww2', cls: 'bomber', name: 'B-29 Superfortress', short: 'B-29', nation: 'USA', cost: 1100, alwaysLoaded: true,
  blurb: 'Pressurised, enormous and guarded by remote-controlled turrets. One pass can erase a capture point, provided someone keeps the flak busy.',
  tips: [
    'Line up two kilometres out. She answers the controls slowly and drifts wide.',
    'Bombs leave in sticks of ten; hold level flight until the last one is gone.',
    'Stay above 2,000 m, where light flak is guessing and fighters have to climb.',
  ],
  dims: [43.05, 9.02, 30.18], paint: { base: 0xbfc2c4, camo: [0xb7bbbd, 0xc7c9ca] },
  crew: [
    crew('pilot', 'Pilot', [0.62, 0.15, 8.1], [0.55, 1.05, 0.65]), crew('pilot', 'Co-pilot', [-0.62, 0.15, 8.1], [0.55, 1.05, 0.65]),
    crew('gunner', 'Bombardier', [0, -0.35, 9.35], [0.55, 0.9, 0.6]), crew('radio', 'Flight engineer', [-0.75, 0, 6.6], [0.55, 1, 0.6]),
    crew('commander', 'Central fire control', [0, 0.65, -6.4], [0.55, 1, 0.6]), crew('tailgunner', 'Tail gunner', [0, 1.3, -18.3], [0.5, 0.75, 0.6]),
  ],
  modules: [
    ...mods('eng_in', 'engine', 'inner engine', [4.33, 0.08, 3.2], [1.3, 1.3, 1.5], 110), ...mods('eng_out', 'engine', 'outer engine', [9.49, 0.48, 2.6], [1.3, 1.3, 1.5], 110),
    ...mods('fuel_in', 'fuel', 'inner wing tank', [3, 0.02, -0.5], [2.2, 0.5, 2.6], 70), ...mods('fuel_out', 'fuel', 'outer wing tank', [6.9, 0.31, -0.8], [2.4, 0.45, 2.2], 70),
    ...wings([12, 0.72, -1.2], [16, 0.7, 3.4], 220),
    mod('tail', 'tail', 'Tail', [0, 3.1, -16.8], [10, 5.2, 3.2], 150),
    mod('controls', 'controls', 'Control runs', [0, 0.9, -9.5], [0.4, 0.3, 9], 60),
    mod('bay_fwd', 'ammo', 'Forward bomb bay', [0, -0.35, 2.4], [1.7, 1.6, 3.2], 80, { rounds: 20, order: 1 }), mod('bay_aft', 'ammo', 'Aft bomb bay', [0, -0.35, -3.7], [1.7, 1.6, 3.2], 80, { rounds: 20, order: 0 }),
    ...mods('gear', 'gear', 'main gear', [4.33, -0.4, 0.6], [0.8, 0.7, 1.6], 50),
  ],
  plates: [
    ...bodyShell('fus', B29_LINES.fuselage, [10.56, 10.06, 8.7, 7.9, -1, -8, -12, -16, -19.4], (bay, k) => (bay < 1 || (bay < 3 && k < 4) ? { mm: 12, name: 'Nose glazing', mat: 'glass', ke: 0.15 } : { mm: 1.8, name: 'Fuselage skin' }), 8, { front: { mm: 12, name: 'Nose glazing', mat: 'glass', ke: 0.15 }, rear: { mm: 2, name: 'Tail turret' } }),
    ...pair(wingShell('wing', [0, 2, 3, 4, 5, 6, 7].map((i) => B29_LINES.wing[i]), { mm: 3, name: 'Left wing skin' })),
    ...pair(bodyShell('ni', B29_LINES.inner, [4.19, 3.4, 0.64, -2.1, -3.8], { mm: 1.5, name: 'Left inner nacelle' }, 8, { front: { mm: 1.5, name: 'Left inner nacelle' } })),
    ...pair(bodyShell('no', B29_LINES.outer, [3.59, 2.8, 0, -1.8], { mm: 1.5, name: 'Left outer nacelle' }, 8, { front: { mm: 1.5, name: 'Left outer nacelle' } })),
    ...pair(wingShell('stab', B29_LINES.tailplane.slice(0, 3), { mm: 1.5, name: 'Left tailplane' })),
    ...wingShell('fin', [2, 4, 7, 9, 11, 13].map((i) => B29_LINES.fin[i]), { mm: 1.5, name: 'Fin' }),
    plate('pilot_floor', 'hull', [[0.95, -0.5, 8.9], [-0.95, -0.5, 8.9], [-0.95, -0.5, 7.4], [0.95, -0.5, 7.4]], armour('Cockpit floor armour', 6), [0, 0.3, 8]),
    plate('pilot_back', 'hull', [[0.95, -0.4, 7.55], [-0.95, -0.4, 7.55], [-0.95, 0.75, 7.55], [0.95, 0.75, 7.55]], armour('Pilot back armour', 10), [0, 0.2, 9]),
    plate('tail_glass', 'hull', [[0.3, 1.5, -18.84], [-0.3, 1.5, -18.84], [-0.3, 2.02, -18.84], [0.3, 2.02, -18.84]], { mm: 60, name: 'Tail gunner glass', mat: 'glass', ke: 0.35, hidden: true }, [0, 1.5, -17]),
  ],
  weapons: [
    guns('nose_guns', '4 × .50 forward turret', 'mg', [[0.33, 1.63, 7.5], [-0.33, 1.63, 7.5], [0.12, 1.63, 7.5], [-0.12, 1.63, 7.5]], M2_API, 2000, 3000, 3),
    drop('bombs', '500 lb bombs', 'bombs', [[0.45, -1.6, 2.4], [-0.45, -1.6, 2.4], [0.45, -1.6, -3.7], [-0.45, -1.6, -3.7]], AN_M64, 40, { reloadS: 4, salvo: 10, salvos: [1, 5, 10, 20, 40], salvoGapS: 0.11, mrad: 18 }),
    drop('nuke', 'Mark I atomic bomb', 'nuke', [[0, -1.75, 2.4]], NUKE_WW2, 1, { reloadS: 1 }),
  ],
  massKg: 48500, wingArea: 161.3, wingSpan: 43.05,
  aero: { clAlpha: 5.2, clMax: 1.55, cd0: 0.0215, k: 0.0325, machCrit: 0.65 },
  thrust: { dry: 132000, wet: 146000, prop: true }, rates: { rollDegS: 16, pitchDegS: 9, yawDegS: 5 },
  gLimit: [-1, 2.7], vne: 165, stallMs: 55.8, cornerMs: 92, engines: [[4.33, 0.18, 3.2], [-4.33, 0.18, 3.2], [9.49, 0.58, 2.6], [-9.49, 0.58, 2.6]], cockpit: [0.62, 0.62, 8.2], gearHeight: 2.55, flares: 0, nuclear: true,
  flaps: { steps: [[2, 25], [3, 45]], limits: [[25, 89], [45, 75]], lift: 0.8, drag: 0.07, runS: 18 },
  turrets: [
    { pivot: [0, 1.63, 6.37], dir: [0, 0.45, 0.89], arcDeg: 90, rpm: 1500, shell: M2_API, rangeM: 450 },
    { pivot: [0, 1.62, -7.52], dir: [0, 0.45, -0.89], arcDeg: 90, rpm: 1000, shell: M2_API, rangeM: 450 },
    { pivot: [0, -1.6, 5.95], dir: [0, -0.45, 0.89], arcDeg: 90, rpm: 1000, shell: M2_API, rangeM: 450 },
    { pivot: [0, -0.62, -12.65], dir: [0, -0.45, -0.89], arcDeg: 90, rpm: 1000, shell: M2_API, rangeM: 450 },
    { pivot: [0, 0.95, -19.75], dir: [0, 0, -1], arcDeg: 40, rpm: 1000, shell: M2_API, rangeM: 500 },
  ],
};
