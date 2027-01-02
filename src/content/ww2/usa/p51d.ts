import type { AirDef } from '../../../core/types/vehicles.ts';
import { plate } from '../../blueprint.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines } from '../../air/lines.ts';
import { armour, armourGlass, crew, mod, mods, wings } from '../../air/parts.ts';
import { AN_M64, HVAR, M2_API, drop, guns, lr } from '../../air/stores.ts';

export const P51_LINES: AirLines & { scoop: ReturnType<typeof body> } = {
  fuselage: body([
    [2.68, 0, 0.355, 0.375, 0.39, 2, 2], [2.3, 0, 0.398, 0.425, 0.53, 2.15, 2.2], [1.75, 0, 0.438, 0.465, 0.66, 2.35, 2.3], [1.25, 0, 0.462, 0.505, 0.725, 2.4, 2.4],
    [0.6, 0, 0.476, 0.555, 0.765, 2.4, 2.5], [0.03, 0, 0.476, 0.59, 0.765, 2.4, 2.6], [-0.5, 0, 0.468, 0.605, 0.75, 2.4, 2.6], [-1.2, 0, 0.45, 0.615, 0.7, 2.3, 2.5],
    [-2, 0, 0.414, 0.61, 0.625, 2.2, 2.4], [-2.7, 0.01, 0.368, 0.57, 0.575, 2.15, 2.3], [-3.4, 0.03, 0.314, 0.51, 0.54, 2.1, 2.2], [-4.1, 0.05, 0.255, 0.47, 0.485, 2.1, 2.2],
    [-4.9, 0.08, 0.175, 0.42, 0.415, 2, 2.1], [-5.5, 0.12, 0.1, 0.36, 0.355, 2, 2], [-5.84, 0.15, 0.045, 0.31, 0.32, 2, 2],
  ]),
  scoop: body([
    [-0.62, -0.95, 0.345, 0.08, 0.125, 3.4, 3.4], [-0.78, -0.93, 0.37, 0.11, 0.18, 3.1, 3], [-1.05, -0.87, 0.385, 0.15, 0.24, 2.8, 2.6], [-1.45, -0.74, 0.4, 0.25, 0.365, 2.6, 2.5],
    [-1.9, -0.6, 0.392, 0.3, 0.47, 2.4, 2.35], [-2.4, -0.47, 0.376, 0.3, 0.51, 2.3, 2.25], [-2.88, -0.39, 0.345, 0.3, 0.445, 2.2, 2.2], [-3.26, -0.33, 0.31, 0.3, 0.325, 2.2, 2.2], [-3.66, -0.27, 0.268, 0.25, 0.22, 2.2, 2.2], [-4.05, -0.22, 0.2, 0.2, 0.16, 2.2, 2.2],
  ]),
  wing: wing([
    [0.3, -0.51, 0.67, 2.69, 0.155, 1], [0.62, -0.485, 0.62, 2.57, 0.155, 1], [1.2, -0.43, 0.548, 2.382, 0.152, 1], [3.37, -0.255, 0.383, 1.794, 0.135, 0.2],
    [5.24, -0.095, 0.241, 1.287, 0.118, -1], [5.45, -0.077, 0.2, 1.208, 0.1, -1], [5.62, -0.062, 0.07, 0.4, 0.08, -1],
  ]),
  tailplane: wing([[0.06, 0.33, -4.56, 1.31, 0.1, 0, 0], [1.67, 0.33, -4.92, 0.8, 0.09, 0, 0], [2, 0.33, -5.16, 0.36, 0.07, 0, 0]]),
  fin: fin([
    [0, -0.165, -5.64, 0.36, 0.08], [0, -0.06, -5.34, 0.89, 0.07], [0, 0.06, -5.08, 1.34, 0.08], [0, 0.26, -4.98, 1.5, 0.09], [0, 0.57, -5.0, 1.44, 0.09],
    [0, 0.81, -5.08, 1.32, 0.09], [0, 1.58, -5.38, 0.9, 0.08], [0, 1.68, -5.455, 0.805, 0.075], [0, 1.73, -5.58, 0.65, 0.06],
  ]),
};

export const p51d: AirDef = {
  kind: 'air', id: 'p51d', era: 'ww2', cls: 'fighter', name: 'P-51D-25 Mustang', short: 'P-51D', nation: 'USA', cost: 540,
  blurb: 'Laminar wing, Merlin engine and six heavy machine guns. It keeps speed better than anything else propeller-driven here, so height and patience win its fights.',
  tips: [
    'Turn fights drain it. Dive, shoot, climb away and come back with the speed you kept.',
    'The .50s are harmonised near 300 m; closer or further and the streams miss on both sides.',
    'HVARs open thin roofs and light tanks. Against heavies, bomb the engine deck.',
  ],
  dims: [11.28, 3.7, 9.83], paint: { base: 0xc3c6c7, camo: [0xb9bdbf, 0xcbcdcd] },
  crew: [crew('pilot', 'Pilot', [0, 0.35, -0.9])],
  modules: [
    mod('engine', 'engine', 'V-1650-7 engine', [0, 0, 1.75], [0.7, 0.75, 1.7], 70),
    mod('radiator', 'radiator', 'Coolant radiator', [0, -0.84, -1.9], [0.6, 0.45, 0.7], 35),
    mod('fuel_aft', 'fuel', 'Fuselage tank', [0, 0, -1.95], [0.6, 0.65, 0.6], 40),
    ...mods('fuel', 'fuel', 'wing tank', [1.35, -0.42, -0.45], [1.3, 0.2, 1], 40),
    ...wings([3.3, -0.23, -0.4], [4.4, 0.24, 1.7], 70),
    mod('tail', 'tail', 'Tail', [0, 0.75, -5.4], [3.6, 1.7, 1.5], 60),
    mod('controls', 'controls', 'Control cables', [0, -0.05, -3.2], [0.2, 0.2, 2.6], 35),
    ...mods('gear', 'gear', 'main gear', [1.5, -0.47, 0.25], [0.6, 0.22, 0.6], 30),
  ],
  plates: [
    ...bodyShell('fus', P51_LINES.fuselage, [2.68, 1.75, 1.25, 0.6, -0.5, -2, -3.4, -4.9, -5.84], (bay) => ({ mm: bay < 2 ? 1.6 : 1.2, name: bay < 2 ? 'Engine cowling' : 'Fuselage skin' }), 8, { front: { mm: 1.6, name: 'Engine cowling' }, rear: { mm: 1, name: 'Tail cone' } }),
    ...bodyShell('scoop', P51_LINES.scoop, [-0.62, -1.05, -1.9, -2.88, -3.66, -4.05], (_, k) => (k > 2 ? { mm: 1, name: 'Radiator duct' } : null)),
    ...pair(wingShell('wing', P51_LINES.wing, { mm: 1.6, name: 'Left wing skin' })),
    ...pair(wingShell('stab', P51_LINES.tailplane, { mm: 1, name: 'Left tailplane' })),
    ...wingShell('fin', P51_LINES.fin, { mm: 1, name: 'Fin' }),
    plate('firewall', 'hull', [[0.38, -0.6, 0.9], [-0.38, -0.6, 0.9], [-0.36, 0.44, 0.9], [0.36, 0.44, 0.9]], armour('Firewall plate', 6), [0, 0, 0]),
    plate('seat_back', 'hull', [[0.27, 0, -1.25], [-0.27, 0, -1.25], [-0.2, 0.84, -1.32], [0.2, 0.84, -1.32]], armour('Seat armour', 9), [0, 0.4, 0]),
    plate('windscreen', 'hull', [[0.19, 0.6, -0.04], [-0.19, 0.6, -0.04], [-0.14, 0.83, -0.38], [0.14, 0.83, -0.38]], armourGlass('Armoured windscreen', 38), [0, 0.4, -0.5]),
  ],
  weapons: [
    guns('m2', '6 × .50 AN/M2', 'mg', lr([2.04, -0.385, 0.57], [2.25, -0.37, 0.55], [2.45, -0.35, 0.53]), M2_API, 1880, 4800, 2.4),
    drop('bombs', '500 lb bombs', 'bombs', lr([2.33, -0.84, -0.1]), AN_M64, 2, { reloadS: 0.6, salvos: [1, 2], mrad: 5 }),
    drop('hvar', '5 in HVAR', 'rockets', lr([3.05, -0.6, 0.1], [3.45, -0.55, 0.08], [3.85, -0.5, 0.06]), HVAR, 6, { reloadS: 0.35, salvo: 2, salvos: [1, 2, 6], salvoGapS: 0.06, mrad: 6 }),
  ],
  massKg: 4400, wingArea: 21.8, wingSpan: 11.28,
  aero: { clAlpha: 4.6, clMax: 1.42, cd0: 0.0178, k: 0.067, machCrit: 0.75 },
  thrust: { dry: 17000, wet: 18800, prop: true }, rates: { rollDegS: 98, pitchDegS: 38, yawDegS: 12 },
  gLimit: [-4, 8], vne: 226, stallMs: 47.7, cornerMs: 135, engines: [[0, 0, 1.75]], cockpit: [0, 0.76, -0.77], gearHeight: 1.9, flares: 0,
  flaps: { steps: [[1, 10], [2, 20], [3, 50]], limits: [[10, 179], [20, 123], [50, 74]], lift: 0.45, drag: 0.075, runS: 11 },
};
