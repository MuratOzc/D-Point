import type { AirDef } from '../../../core/types/vehicles.ts';
import { boxPlates, plate } from '../../blueprint.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines, type Body } from '../../air/lines.ts';
import { armour, armourGlass, crew, mod, mods } from '../../air/parts.ts';
import { AGM114K, HYDRA, M789, drop, guns, lr } from '../../air/stores.ts';

export const AH64_LINES: AirLines & { bay: Body; nacelle: Body; spine: Body } = {
  fuselage: body([
    [4.56, -0.14, 0.34, 0.36, 0.38, 2.6, 3], [4.1, -0.16, 0.5, 0.51, 0.49, 3.4, 3.4], [3.5, -0.18, 0.56, 0.54, 0.55, 5, 4], [2.4, -0.2, 0.58, 0.62, 0.61, 5, 5], [1.5, -0.2, 0.58, 0.78, 0.67, 5, 5],
    [1.15, -0.2, 0.58, 1.42, 0.69, 3.6, 5], [0.2, -0.2, 0.58, 1.44, 0.77, 3.6, 5], [-0.9, -0.2, 0.58, 1.24, 0.82, 3.2, 5], [-1.9, -0.25, 0.58, 0.96, 0.84, 3, 5], [-2.7, -0.35, 0.57, 0.7, 0.81, 2.8, 4.6],
    [-3.5, -0.5, 0.54, 0.52, 0.69, 2.6, 4], [-5.1, -0.7, 0.45, 0.5, 0.56, 2.6, 3.6], [-7, -0.9, 0.36, 0.45, 0.42, 2.6, 3.2], [-8.1, -1.0, 0.31, 0.36, 0.35, 2.6, 3], [-8.7, -1.08, 0.27, 0.28, 0.29, 2.6, 3],
  ]),
  bay: body([
    [4.3, -0.42, 0.05, 0.3, 0.26, 3, 3, 0.47], [4.2, -0.42, 0.13, 0.38, 0.31, 3.6, 3.6, 0.54], [3.95, -0.43, 0.22, 0.42, 0.32, 4, 4, 0.63], [3.55, -0.45, 0.29, 0.45, 0.33, 4.4, 4.4, 0.7], [2.6, -0.48, 0.32, 0.49, 0.37, 4.6], [1, -0.5, 0.32, 0.52, 0.43, 4.6], [-0.4, -0.52, 0.29, 0.5, 0.44, 4], [-1.2, -0.52, 0.19, 0.33, 0.33, 3], [-1.66, -0.52, 0.04, 0.05, 0.05, 2],
  ], 0.72),
  nacelle: body([
    [-0.3, 0.36, 0.36, 0.4, 0.42, 3], [-0.45, 0.35, 0.42, 0.46, 0.48, 3.4], [-1.4, 0.34, 0.43, 0.47, 0.51, 3.6], [-2.2, 0.3, 0.42, 0.46, 0.5, 3.6], [-2.78, 0.26, 0.38, 0.42, 0.44, 3.6],
  ], 0.94),
  spine: body([
    [1.44, 1.13, 0.06, 0.07, 0.04, 2.2], [1.4, 1.13, 0.2, 0.15, 0.07, 2.6], [1.24, 1.12, 0.38, 0.21, 0.1, 3.2], [1, 1.1, 0.5, 0.2, 0.1, 4], [-0.5, 1.08, 0.5, 0.18, 0.1, 4], [-1.3, 0.96, 0.4, 0.16, 0.1, 3.4], [-2.6, 0.5, 0.2, 0.1, 0.06, 2.6],
  ]),
  wing: wing([[0.5, -0.1, 0.5, 1.18, 0.17, 1, 0.01], [2.42, -0.04, 0.42, 0.99, 0.16, 0, 0.01], [2.51, -0.04, 0.38, 0.9, 0.12, 0, 0.01]]),
  tailplane: wing([[0.1, -0.71, -8.64, 1.06, 0.13, 0, 0], [1.68, -0.71, -8.72, 0.92, 0.12, 0, 0], [1.75, -0.71, -8.8, 0.78, 0.08, 0, 0]]),
  fin: fin([[0, -0.85, -7.7, 1.24, 0.24], [0, 0.4, -8.45, 1.1, 0.2], [0, 1.62, -9.18, 0.94, 0.17], [0, 1.74, -9.34, 0.8, 0.12]]),
};
const BORON = { ke: 1.4, ce: 1.4 };

export const ah64d: AirDef = {
  kind: 'air', id: 'ah64d', era: 'modern', cls: 'helicopter', name: 'AH-64D Apache', short: 'AH-64D', nation: 'USA', cost: 600, storesCost: 180,
  blurb: 'Hides behind a hill, looks over it with the radar on its mast and hits tanks from kilometres away. It hovers, creeps and lands wherever the ground is flat.',
  tips: [
    'Stay low. Whatever cannot see you cannot shoot at you.',
    'Hovering over open ground is the shortest way to a parachute you do not have.',
    'With both engines out keep the ring still: the rotor turns on, and the crew sets it down.',
  ],
  dims: [5.23, 5.05, 17.73], paint: { base: 0x4a4f3b, camo: [0x4a4f3b, 0x4a4f3b] },
  crew: [crew('pilot', 'Pilot', [0, 0.42, 1.72], [0.5, 1, 0.7]), crew('pilot', 'Co-pilot gunner', [0, 0.05, 3.12], [0.5, 0.95, 0.7])],
  modules: [
    mod('rotor', 'rotor', 'Main rotor', [0, 1.86, 0], [1.3, 0.34, 1.3], 130, { shape: 'cylY' }),
    mod('tail_rotor', 'tail_rotor', 'Tail rotor', [0.62, 1.06, -9.1], [0.4, 0.8, 0.8], 60, { shape: 'cylX' }),
    ...mods('engine', 'engine', 'T700 engine', [0.92, 0.32, -1.3], [0.6, 0.62, 1.7], 85),
    mod('gearbox', 'transmission', 'Main gearbox', [0, 0.72, 0], [0.8, 0.8, 0.9], 120),
    mod('fuel_fwd', 'fuel', 'Forward tank', [0, -0.42, 0.75], [0.95, 0.8, 0.8], 70), mod('fuel_aft', 'fuel', 'Aft tank', [0, -0.45, -1.95], [0.95, 0.85, 1.1], 70),
    mod('breech', 'breech', 'M230', [0, -1.02, 2.75], [0.26, 0.28, 1.3], 45),
    mod('optics', 'optics', 'Target sight', [0, -0.05, 4.75], [0.6, 0.7, 0.5], 40),
    mod('radar', 'radar', 'Longbow radar', [0, 2.86, 0], [1.4, 0.42, 1.4], 50, { shape: 'cylY' }),
    mod('tail', 'tail', 'Tail boom', [0, -0.75, -5.8], [0.8, 0.85, 4.8], 190),
    mod('controls', 'controls', 'Control rods', [0, 0.95, -0.95], [0.3, 0.3, 1], 60),
    ...mods('gear', 'gear', 'main gear', [1.05, -1.4, 1.35], [0.3, 0.9, 0.6], 36),
  ],
  plates: [
    ...bodyShell('fus', AH64_LINES.fuselage, [4.56, 3.5, 2.4, 1.5, 1.15, -0.9, -2.7, -5.1, -7, -8.7], { mm: 2, name: 'Fuselage skin' }, 8, { front: { mm: 2, name: 'Nose' }, rear: { mm: 2, name: 'Tail boom' } }),
    ...pair(bodyShell('bay', AH64_LINES.bay, [4.2, 2.6, 1, -0.4, -1.66], { mm: 2, name: 'Left avionics bay' })),
    ...pair(bodyShell('nac', AH64_LINES.nacelle, [-0.3, -1.4, -2.78], { mm: 2.5, name: 'Left engine cowl' }, 8, { front: { mm: 2, name: 'Left intake' }, rear: { mm: 2, name: 'Left exhaust' } })),
    ...pair(wingShell('wing', [AH64_LINES.wing[0], AH64_LINES.wing[1]], { mm: 2.5, name: 'Left stub wing' })),
    ...pair(wingShell('stab', [AH64_LINES.tailplane[0], AH64_LINES.tailplane[1]], { mm: 2, name: 'Left stabilator' })),
    ...wingShell('fin', [AH64_LINES.fin[0], AH64_LINES.fin[1], AH64_LINES.fin[2]], { mm: 2, name: 'Fin' }),
    ...boxPlates('tub', 'hull', [0, -0.12, 2.45], [0.96, 0.72, 2.5], [
      armour('Cockpit armour, front', 9, BORON), armour('Cockpit armour, rear', 9, BORON), armour('Cockpit armour, left', 10, BORON), armour('Cockpit armour, right', 10, BORON), null, armour('Cockpit armour, floor', 10, BORON),
    ]),
    plate('blast', 'hull', [[0.42, 0.24, 2.46], [-0.42, 0.24, 2.46], [-0.34, 0.95, 2.3], [0.34, 0.95, 2.3]], armourGlass('Blast shield', 25), [0, 0.4, 3.2]),
  ],
  weapons: [
    guns('m230', '30 mm M230', 'autocannon', [[0, -1.18, 3.98]], M789, 1200, 625, 3),
    drop('agm114', 'AGM-114K Hellfire missiles', 'atgm', lr([2.53, -0.93, 0.95], [2.53, -1.25, 0.95], [2.19, -0.93, 0.95], [2.19, -1.25, 0.95]), AGM114K, 8, { reloadS: 2 }),
    drop('hydra', 'Hydra 70 rockets', 'rockets', lr([1.6, -0.78, 0.9]), HYDRA, 38, { reloadS: 0.4, salvo: 2, salvos: [2, 4, 8, 38], salvoGapS: 0.07, mrad: 8 }),
  ],
  massKg: 7530, wingArea: 13.5, wingSpan: 5.23,
  aero: { clAlpha: 4, clMax: 1.3, cd0: 0.31, k: 0.1, machCrit: 0.8 },
  thrust: { dry: 60000, wet: 60000, prop: true }, rates: { rollDegS: 75, pitchDegS: 48, yawDegS: 58 },
  gLimit: [-0.5, 3.5], vne: 101, stallMs: 20, cornerMs: 60, engines: [[0.94, 0.3, -2.8], [-0.94, 0.3, -2.8]], cockpit: [0, 0.87, 1.76], gearHeight: 1.95, flares: 60,
  rotor: {
    radius: 7.315, blades: 4, chord: 0.533, rpm: 292, hub: [0, 1.93, 0], inertia: 5900, powerW: 2109e3, plate: 3.75, yawInertia: 49000,
    tail: { hub: [0.76, 1.06, -9.1], radius: 1.4, blades: 4, chord: 0.254, rpm: 1411 },
    wheels: [[1.07, -1.95, 1.27], [0, -1.95, -9.3]],
    chin: { weapon: 0, foot: [0, -1.18, 2.62], yaw: [86, 86], up: 11, down: 60, slewDegS: 60 },
    hull: [[0, -0.95, 4.4], [2.5, -0.2, 0], [0, -1.1, -2.5]],
  },
};
