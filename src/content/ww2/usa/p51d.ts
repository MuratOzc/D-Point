import type { AirDef } from '../../../core/types/vehicles.ts';
import { plate } from '../../blueprint.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines } from '../../air/lines.ts';
import { armour, armourGlass, crew, mod, mods, wings } from '../../air/parts.ts';
import { AN_M64, HVAR, M2_API, drop, guns, lr } from '../../air/stores.ts';

export const P51_LINES: AirLines & { scoop: ReturnType<typeof body> } = {
  fuselage: body([
    [2.95, 0.02, 0.365, 0.37, 0.42, 2.1, 2.2], [2.6, 0.02, 0.395, 0.42, 0.5, 2.25, 2.3], [2, 0.02, 0.42, 0.475, 0.565, 2.4, 2.5],
    [1.3, 0.02, 0.44, 0.515, 0.6, 2.5, 2.7], [0.6, 0.02, 0.455, 0.555, 0.62, 2.5, 2.8], [-0.4, 0.02, 0.455, 0.56, 0.62, 2.5, 2.8],
    [-1.5, 0.02, 0.425, 0.57, 0.58, 2.3, 2.6], [-2.7, 0.04, 0.34, 0.5, 0.5, 2.2, 2.4], [-3.9, 0.08, 0.235, 0.37, 0.36, 2.1, 2.3],
    [-5, 0.12, 0.125, 0.27, 0.24, 2, 2.1], [-5.7, 0.16, 0.05, 0.2, 0.17, 2, 2],
  ]),
  scoop: body([[-0.42, -0.72, 0.3, 0.22, 0.24, 3, 3.4], [-0.9, -0.7, 0.36, 0.26, 0.33, 3, 3], [-1.6, -0.68, 0.38, 0.26, 0.37, 2.8, 2.7], [-2.5, -0.6, 0.32, 0.24, 0.32, 2.6, 2.6], [-3.3, -0.48, 0.24, 0.2, 0.2, 2.6, 2.8]]),
  wing: wing([
    [0.3, -0.5, 1.02, 3, 0.15, 1], [1.28, -0.4, 0.6, 2.34, 0.15, 1], [3.4, -0.215, 0.455, 1.82, 0.135, 0.2], [5.42, -0.04, 0.32, 1.32, 0.12, -1], [5.64, -0.02, 0.18, 0.92, 0.09, -1],
  ]),
  tailplane: wing([[0.08, 0.27, -4.5, 1.26, 0.1, 0, 0], [1.86, 0.27, -4.78, 0.86, 0.09, 0, 0], [2.01, 0.27, -4.92, 0.56, 0.07, 0, 0]]),
  fin: fin([[0, 0.22, -4.15, 1.82, 0.1], [0, 1.42, -5.02, 1.1, 0.085], [0, 1.6, -5.2, 0.72, 0.07]]),
};

export const p51d: AirDef = {
  kind: 'air', id: 'p51d', era: 'ww2', cls: 'fighter', name: 'P-51D-25 Mustang', short: 'P-51D', nation: 'USA', cost: 540, storesCost: 120,
  blurb: 'Laminar wing, Merlin engine and six heavy machine guns. It keeps speed better than anything else propeller-driven here, so height and patience win its fights.',
  tips: [
    'Turn fights drain it. Dive, shoot, climb away and come back with the speed you kept.',
    'The .50s are harmonised near 300 m; closer or further and the streams miss on both sides.',
    'HVARs open thin roofs and light tanks. Against heavies, bomb the engine deck.',
  ],
  dims: [11.28, 3.7, 9.83], paint: { base: 0xc3c6c7, camo: [0xb9bdbf, 0xcbcdcd] },
  crew: [crew('pilot', 'Pilot', [0, 0.42, -0.55])],
  modules: [
    mod('engine', 'engine', 'V-1650-7 engine', [0, 0.02, 1.9], [0.7, 0.75, 1.9], 70),
    mod('radiator', 'radiator', 'Coolant radiator', [0, -0.72, -1.6], [0.6, 0.45, 0.7], 35),
    mod('fuel_aft', 'fuel', 'Fuselage tank', [0, 0, -1.55], [0.6, 0.65, 0.6], 40),
    ...mods('fuel', 'fuel', 'wing tank', [1.35, -0.42, -0.45], [1.3, 0.2, 1], 40),
    ...wings([3.3, -0.23, -0.4], [4.4, 0.24, 1.7], 70),
    mod('tail', 'tail', 'Tail', [0, 0.6, -5.2], [3.6, 1.6, 1.4], 60),
    mod('controls', 'controls', 'Control cables', [0, -0.05, -3.2], [0.2, 0.2, 2.6], 35),
    ...mods('gear', 'gear', 'main gear', [1.5, -0.5, 0.15], [0.6, 0.22, 0.6], 30),
  ],
  plates: [
    ...bodyShell('fus', P51_LINES.fuselage, [2.95, 1.3, 0.6, -0.4, -1.5, -3.3, -5.7], (bay) => ({ mm: bay === 0 ? 1.6 : 1.2, name: bay === 0 ? 'Engine cowling' : 'Fuselage skin' }), 8, { front: { mm: 1.6, name: 'Engine cowling' }, rear: { mm: 1, name: 'Tail cone' } }),
    ...bodyShell('scoop', P51_LINES.scoop, [-0.42, -1.6, -3.3], (_, k) => (k > 2 ? { mm: 1, name: 'Radiator duct' } : null)),
    ...pair(wingShell('wing', P51_LINES.wing, { mm: 1.6, name: 'Left wing skin' })),
    ...pair(wingShell('stab', P51_LINES.tailplane, { mm: 1, name: 'Left tailplane' })),
    ...wingShell('fin', P51_LINES.fin, { mm: 1, name: 'Fin' }),
    plate('firewall', 'hull', [[0.38, -0.5, 1], [-0.38, -0.5, 1], [-0.38, 0.46, 1], [0.38, 0.46, 1]], armour('Firewall plate', 6), [0, 0, 0]),
    plate('seat_back', 'hull', [[0.27, 0, -0.92], [-0.27, 0, -0.92], [-0.24, 0.98, -1.02], [0.24, 0.98, -1.02]], armour('Seat armour', 9), [0, 0.4, 0]),
    plate('windscreen', 'hull', [[0.2, 0.58, 0.55], [-0.2, 0.58, 0.55], [-0.16, 0.98, 0.12], [0.16, 0.98, 0.12]], armourGlass('Armoured windscreen', 38), [0, 0.4, -0.5]),
  ],
  weapons: [
    guns('m2', '6 × .50 AN/M2', 'mg', lr([2.12, -0.3, 0.62], [2.36, -0.28, 0.6], [2.6, -0.26, 0.58]), M2_API, 1880, 4800, 2.4),
    drop('bombs', '500 lb bombs', 'bombs', lr([1.95, -0.78, 0]), AN_M64, 2, { reloadS: 0.6, salvos: [1, 2], mrad: 5 }),
    drop('hvar', '5 in HVAR', 'rockets', lr([3.05, -0.56, 0.1], [3.45, -0.52, 0.08], [3.85, -0.48, 0.06]), HVAR, 6, { reloadS: 0.35, salvo: 2, salvos: [1, 2, 6], salvoGapS: 0.06, mrad: 6 }),
  ],
  massKg: 4400, wingArea: 21.8, wingSpan: 11.28,
  aero: { clAlpha: 4.6, clMax: 1.42, cd0: 0.0178, k: 0.067, machCrit: 0.75 },
  thrust: { dry: 17000, wet: 18800, prop: true }, rates: { rollDegS: 98, pitchDegS: 38, yawDegS: 12 },
  gLimit: [-4, 8], vne: 226, stallMs: 47.7, cornerMs: 135, engines: [[0, 0.02, 1.9]], cockpit: [0, 0.87, -0.42], gearHeight: 1.9, flares: 0,
  flaps: { steps: [[1, 10], [2, 20], [3, 50]], limits: [[10, 179], [20, 123], [50, 74]], lift: 0.45, drag: 0.075, runS: 11 },
};
