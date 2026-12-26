import type { AirDef } from '../../../core/types/vehicles.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines } from '../../air/lines.ts';
import { armour, crew, mod, mods, wings } from '../../air/parts.ts';
import { plate } from '../../blueprint.ts';
import { AN_M64, M2_API, NUKE_WW2, drop, guns } from '../../air/stores.ts';

const nacelle = (x: number, y: number, z: number) => body([
  [z, y, 0.62, 0.62, 0.7, 2, 2.2], [z - 0.3, y, 0.72, 0.72, 0.84, 2, 2.2], [z - 1.1, y - 0.02, 0.77, 0.74, 0.95, 2.1, 2.3], [z - 2.2, y - 0.02, 0.76, 0.7, 0.98, 2.1, 2.4],
  [z - 3.8, y, 0.66, 0.5, 0.92, 2.2, 2.4], [z - 5.6, y + 0.02, 0.46, 0.3, 0.62, 2.1, 2.2], [z - 7.4, y + 0.06, 0.12, 0.08, 0.16, 2],
], x);
export const B29_LINES: AirLines & { inner: ReturnType<typeof body>; outer: ReturnType<typeof body> } = {
  fuselage: body([
    [10.62, -0.12, 0.03, 0.03, 0.03], [10.56, -0.12, 0.28, 0.28, 0.27], [10.38, -0.11, 0.55, 0.55, 0.54], [10.05, -0.09, 0.82, 0.82, 0.8], [9.5, -0.06, 1.07, 1.08, 1.05], [8.7, -0.02, 1.27, 1.29, 1.27],
    [7.6, 0, 1.4, 1.42, 1.41], [6, 0, 1.45, 1.45, 1.45], [-4.5, 0, 1.45, 1.45, 1.45], [-8, 0.08, 1.33, 1.36, 1.32], [-12, 0.3, 1.02, 1.1, 0.98], [-16, 0.55, 0.64, 0.75, 0.62], [-18.6, 0.68, 0.42, 0.5, 0.42], [-19.4, 0.7, 0.33, 0.38, 0.34],
  ]),
  wing: wing([
    [0.6, 0.38, 2.05, 5.2, 0.2, 3], [3.2, 0.58, 1.72, 4.75, 0.19, 3], [8.9, 1.03, 1.02, 3.98, 0.165, 2.5], [15.5, 1.55, 0.2, 3.05, 0.13, 1.5], [20.6, 1.95, -0.43, 2.32, 0.1, 0.5], [21.3, 2, -0.68, 1.75, 0.09, 0.5], [21.52, 2.02, -1.1, 0.95, 0.08, 0.5],
  ]),
  tailplane: wing([[0.2, 0.72, -14.7, 3.5, 0.12, 0, 0], [5.7, 0.72, -15.6, 1.95, 0.1, 0, 0], [6.35, 0.72, -15.95, 1.35, 0.09, 0, 0], [6.55, 0.72, -16.4, 0.7, 0.07, 0, 0]]),
  fin: fin([[0, 0.9, -13.6, 5.7, 0.11], [0, 3.6, -15.05, 4.15, 0.1], [0, 5.5, -15.95, 2.95, 0.09], [0, 6.05, -16.45, 2.2, 0.08], [0, 6.28, -17.05, 1.3, 0.06]]),
  inner: nacelle(4.35, 0.5, 5.35),
  outer: nacelle(8.7, 0.86, 4.75),
};

export const b29: AirDef = {
  kind: 'air', id: 'b29', era: 'ww2', cls: 'bomber', name: 'B-29 Superfortress', short: 'B-29', nation: 'USA', cost: 1100, alwaysLoaded: true,
  blurb: 'Pressurised, enormous and guarded by remote-controlled turrets. One pass can erase a capture point, provided someone keeps the flak busy.',
  tips: [
    'Line up two kilometres out. She answers the controls slowly and drifts wide.',
    'Bombs leave in sticks of ten; hold level flight until the last one is gone.',
    'Stay above 2,000 m, where light flak is guessing and fighters have to climb.',
  ],
  dims: [43.05, 9, 30.18], paint: { base: 0xbfc2c4, camo: [0xb7bbbd, 0xc7c9ca] },
  crew: [
    crew('pilot', 'Pilot', [0.62, 0.15, 8.1], [0.55, 1.05, 0.65]), crew('pilot', 'Co-pilot', [-0.62, 0.15, 8.1], [0.55, 1.05, 0.65]),
    crew('gunner', 'Bombardier', [0, -0.35, 9.35], [0.55, 0.9, 0.6]), crew('radio', 'Flight engineer', [-0.75, 0, 6.6], [0.55, 1, 0.6]),
    crew('commander', 'Central fire control', [0, 0.65, -6], [0.55, 1, 0.6]), crew('tailgunner', 'Tail gunner', [0, 0.7, -18.7], [0.5, 0.75, 0.6]),
  ],
  modules: [
    ...mods('eng_in', 'engine', 'inner engine', [4.35, 0.5, 4.35], [1.3, 1.3, 1.5], 110), ...mods('eng_out', 'engine', 'outer engine', [8.7, 0.86, 3.75], [1.3, 1.3, 1.5], 110),
    ...mods('fuel_in', 'fuel', 'inner wing tank', [3, 0.5, -0.1], [2.2, 0.5, 2.6], 70), ...mods('fuel_out', 'fuel', 'outer wing tank', [6.6, 0.8, -0.3], [2.4, 0.45, 2.2], 70),
    ...wings([11.5, 1.2, -1.1], [16, 0.7, 3.4], 220),
    mod('tail', 'tail', 'Tail', [0, 2.6, -17], [10, 5.2, 3.2], 150),
    mod('controls', 'controls', 'Control runs', [0, 0.9, -9.5], [0.4, 0.3, 9], 60),
    mod('bay_fwd', 'ammo', 'Forward bomb bay', [0, -0.35, 3.8], [1.7, 1.6, 3.2], 80, { rounds: 20, order: 1 }), mod('bay_aft', 'ammo', 'Aft bomb bay', [0, -0.35, -3.2], [1.7, 1.6, 3.2], 80, { rounds: 20, order: 0 }),
    ...mods('gear', 'gear', 'main gear', [4.35, -0.1, 0.6], [0.8, 0.7, 1.6], 50),
  ],
  plates: [
    ...bodyShell('fus', B29_LINES.fuselage, [10.56, 9.9, 8.7, 6, -1, -8, -12, -16, -19.4], (bay, k) => (bay < 2 && k !== 5 ? { mm: 12, name: 'Nose glazing', mat: 'glass', ke: 0.15 } : { mm: 1.8, name: 'Fuselage skin' }), 8, { front: { mm: 12, name: 'Nose glazing', mat: 'glass', ke: 0.15 }, rear: { mm: 2, name: 'Tail turret' } }),
    ...pair(wingShell('wing', [0, 1, 2, 3, 4, 5].map((i) => B29_LINES.wing[i]), { mm: 3, name: 'Left wing skin' })),
    ...pair(bodyShell('ni', B29_LINES.inner, [5.35, 4.2, 1.5, -1.2], { mm: 1.5, name: 'Left inner nacelle' }, 8, { front: { mm: 1.5, name: 'Left inner nacelle' } })),
    ...pair(bodyShell('no', B29_LINES.outer, [4.75, 3.6, 0.9, -1.8], { mm: 1.5, name: 'Left outer nacelle' }, 8, { front: { mm: 1.5, name: 'Left outer nacelle' } })),
    ...pair(wingShell('stab', B29_LINES.tailplane.slice(0, 3), { mm: 1.5, name: 'Left tailplane' })),
    ...wingShell('fin', B29_LINES.fin.slice(0, 4), { mm: 1.5, name: 'Fin' }),
    plate('pilot_floor', 'hull', [[0.95, -0.5, 8.9], [-0.95, -0.5, 8.9], [-0.95, -0.5, 7.4], [0.95, -0.5, 7.4]], armour('Cockpit floor armour', 6), [0, 0.3, 8]),
    plate('pilot_back', 'hull', [[0.95, -0.4, 7.55], [-0.95, -0.4, 7.55], [-0.95, 0.75, 7.55], [0.95, 0.75, 7.55]], armour('Pilot back armour', 10), [0, 0.2, 9]),
    plate('tail_glass', 'hull', [[0.26, 0.72, -18.35], [-0.26, 0.72, -18.35], [-0.22, 1.12, -18.3], [0.22, 1.12, -18.3]], { mm: 60, name: 'Tail gunner glass', mat: 'glass', ke: 0.35, hidden: true }, [0, 0.7, -17]),
  ],
  weapons: [
    guns('nose_guns', '4 × .50 forward turret', 'mg', [[0.33, 1.72, 7.1], [-0.33, 1.72, 7.1], [0.12, 1.72, 7.1], [-0.12, 1.72, 7.1]], M2_API, 2000, 3000, 3),
    drop('bombs', '500 lb bombs', 'bombs', [[0.45, -1.6, 4.4], [-0.45, -1.6, 4.4], [0.45, -1.6, -2.6], [-0.45, -1.6, -2.6]], AN_M64, 40, { reloadS: 4, salvo: 10, salvos: [1, 5, 10, 20, 40], salvoGapS: 0.11, mrad: 18 }),
    drop('nuke', 'Mark I atomic bomb', 'nuke', [[0, -1.75, 3.6]], NUKE_WW2, 1, { reloadS: 1 }),
  ],
  massKg: 48500, wingArea: 161.3, wingSpan: 43.05,
  aero: { clAlpha: 5.2, clMax: 1.55, cd0: 0.0215, k: 0.0325, machCrit: 0.65 },
  thrust: { dry: 132000, wet: 146000, prop: true }, rates: { rollDegS: 16, pitchDegS: 9, yawDegS: 5 },
  gLimit: [-1, 2.7], vne: 165, stallMs: 55.8, cornerMs: 92, engines: [[4.35, 0.5, 4.35], [-4.35, 0.5, 4.35], [8.7, 0.86, 3.75], [-8.7, 0.86, 3.75]], cockpit: [0.62, 0.62, 8.2], gearHeight: 3.1, flares: 0, nuclear: true,
  flaps: { steps: [[2, 25], [3, 45]], limits: [[25, 89], [45, 75]], lift: 0.8, drag: 0.07, runS: 18 },
  turrets: [
    { pivot: [0, 1.62, 6.2], dir: [0, 0.45, 0.89], arcDeg: 90, rpm: 1500, shell: M2_API, rangeM: 450 },
    { pivot: [0, 1.58, -6.9], dir: [0, 0.45, -0.89], arcDeg: 90, rpm: 1000, shell: M2_API, rangeM: 450 },
    { pivot: [0, -1.6, 6.3], dir: [0, -0.45, 0.89], arcDeg: 90, rpm: 1000, shell: M2_API, rangeM: 450 },
    { pivot: [0, -1.45, -8.4], dir: [0, -0.45, -0.89], arcDeg: 90, rpm: 1000, shell: M2_API, rangeM: 450 },
    { pivot: [0, 0.7, -19.75], dir: [0, 0, -1], arcDeg: 40, rpm: 1000, shell: M2_API, rangeM: 500 },
  ],
};
