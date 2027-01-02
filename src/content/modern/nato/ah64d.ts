import type { AirDef } from '../../../core/types/vehicles.ts';
import { boxPlates, plate } from '../../blueprint.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines, type Body } from '../../air/lines.ts';
import { armour, armourGlass, crew, mod, mods } from '../../air/parts.ts';
import { AGM114K, HYDRA, M789, drop, guns, lr } from '../../air/stores.ts';

export const AH64_LINES: AirLines & { bay: Body; nacelle: Body; spine: Body } = {
  fuselage: body([
    [4.56, -0.14, 0.34, 0.36, 0.38, 2.6, 3], [4.1, -0.16, 0.5, 0.51, 0.47, 3.4, 3.4], [3.5, -0.18, 0.56, 0.54, 0.53, 5, 4], [2.4, -0.2, 0.58, 0.62, 0.61, 5, 5], [1.5, -0.2, 0.58, 0.78, 0.67, 5, 5],
    [1.15, -0.2, 0.58, 1.35, 0.69, 3.6, 5], [0.8, -0.2, 0.58, 1.27, 0.72, 3.8, 5], [0.2, -0.2, 0.58, 1.17, 0.76, 3.8, 5], [-0.9, -0.2, 0.58, 1.08, 0.81, 3.6, 5], [-1.5, -0.2, 0.58, 1, 0.83, 3.6, 5], [-2, -0.22, 0.585, 0.95, 0.85, 3.6, 5], [-2.36, -0.25, 0.59, 0.91, 0.85, 3.4, 5],
    [-2.6, -0.28, 0.585, 0.68, 0.83, 3, 4.8], [-3, -0.33, 0.565, 0.466, 0.81, 2.8, 4.4], [-3.35, -0.38, 0.53, 0.35, 0.78, 2.6, 4], [-4, -0.48, 0.49, 0.37, 0.725, 2.4, 3.6], [-5, -0.62, 0.44, 0.39, 0.64, 2.4, 3.4], [-6, -0.75, 0.395, 0.4, 0.52, 2.4, 3.2], [-7, -0.87, 0.345, 0.4, 0.415, 2.4, 3.2], [-8, -0.97, 0.285, 0.385, 0.345, 2.5, 3], [-8.42, -1.02, 0.255, 0.385, 0.315, 2.6, 3],
  ]),
  bay: body([
    [4.28, -0.33, 0.07, 0.19, 0.2, 4, 4, 0.46], [4.25, -0.33, 0.11, 0.215, 0.22, 5, 5, 0.5], [4.16, -0.33, 0.155, 0.24, 0.24, 6, 6, 0.57], [4, -0.34, 0.2, 0.257, 0.26, 7, 6, 0.62], [3.78, -0.35, 0.243, 0.28, 0.287, 8, 7, 0.664], [3.3, -0.38, 0.28, 0.32, 0.33, 8, 7, 0.7], [2.79, -0.42, 0.305, 0.33, 0.345, 8, 7, 0.725],
    [1.9, -0.5, 0.31, 0.325, 0.34, 8, 7, 0.73], [1.3, -0.54, 0.31, 0.322, 0.346, 7, 7, 0.73], [0.8, -0.54, 0.31, 0.365, 0.38, 6, 7, 0.73], [0.2, -0.53, 0.31, 0.415, 0.425, 5, 7, 0.73], [-0.6, -0.57, 0.31, 0.42, 0.425, 5, 7, 0.73], [-1.2, -0.6, 0.31, 0.385, 0.417, 5, 6, 0.73], [-1.43, -0.64, 0.3, 0.34, 0.385, 4.4, 5, 0.72], [-1.63, -0.75, 0.22, 0.24, 0.27, 4, 4, 0.64],
  ], 0.72),
  nacelle: body([
    [-0.17, 0.49, 0.27, 0.26, 0.27, 2.2], [-0.2, 0.5, 0.33, 0.3, 0.31, 2.6], [-0.28, 0.5, 0.385, 0.335, 0.34, 3, 2.8], [-0.45, 0.5, 0.41, 0.345, 0.35, 3.8, 3], [-1.5, 0.43, 0.41, 0.345, 0.355, 3.8, 3], [-2.1, 0.365, 0.38, 0.33, 0.335, 3.8, 3, 0.93], [-2.46, 0.325, 0.335, 0.31, 0.315, 3.8, 3.2, 0.87],
  ], 0.97),
  spine: body([
    [1.47, 1.15, 0.05, 0.05, 0.06, 2.4], [1.42, 1.14, 0.12, 0.12, 0.1, 2.8], [1.2, 1.1, 0.21, 0.165, 0.1, 3.2], [0.85, 1.05, 0.42, 0.205, 0.14, 4.4], [0.7, 1.02, 0.5, 0.225, 0.16, 6], [-0.22, 0.94, 0.5, 0.225, 0.16, 6], [-0.27, 0.93, 0.42, 0.22, 0.16, 5], [-0.85, 0.87, 0.24, 0.11, 0.1, 3], [-1.3, 0.82, 0.08, 0.04, 0.06, 2.4],
  ]),
  wing: wing([[0.5, -0.02, 0.56, 1.07, 0.2, 13, 0.01], [2.52, -0.02, 0.49, 0.87, 0.16, 13, 0.01], [2.59, -0.025, 0.46, 0.8, 0.13, 13, 0.01], [2.615, -0.045, 0.38, 0.62, 0.08, 13, 0.01]]),
  tailplane: wing([[0.1, -0.56, -8.27, 1.05, 0.15, 7.5, 0], [1.585, -0.58, -8.39, 0.75, 0.14, 7.5, 0], [1.65, -0.587, -8.45, 0.62, 0.12, 7.5, 0], [1.69, -0.595, -8.53, 0.44, 0.1, 7.5, 0], [1.7, -0.605, -8.62, 0.24, 0.08, 7.5, 0]]),
  fin: fin([[0, -0.8, -7.4, 1.1, 0.24], [0, -0.5, -7.47, 1.21, 0.22], [0, -0.3, -7.617, 1.238, 0.21], [0, 0, -7.825, 1.2, 0.2], [0, 0.45, -8.063, 1.22, 0.19], [0, 0.9, -8.3, 1.185, 0.18], [0, 1.3, -8.53, 1.13, 0.17], [0, 1.69, -8.837, 1, 0.16], [0, 1.74, -8.89, 0.52, 0.14], [0, 1.79, -8.945, 0.08, 0.1]]),
};
const BORON = { ke: 1.4, ce: 1.4 };

export const ah64d: AirDef = {
  kind: 'air', id: 'ah64d', era: 'modern', cls: 'helicopter', name: 'AH-64D Apache', short: 'AH-64D', nation: 'USA', cost: 600,
  blurb: 'Hides behind a hill, looks over it with the radar on its mast and hits tanks from kilometres away. It hovers, creeps and lands wherever the ground is flat.',
  tips: [
    'Stay low. Whatever cannot see you cannot shoot at you.',
    'Hovering over open ground is the shortest way to a parachute you do not have.',
    'With both engines out keep the ring still: the rotor turns on, and the crew sets it down.',
  ],
  dims: [5.23, 4.95, 17.73], paint: { base: 0x4a4f3b, camo: [0x4a4f3b, 0x4a4f3b] },
  crew: [crew('pilot', 'Pilot', [0, 0.42, 1.72], [0.5, 1, 0.7]), crew('pilot', 'Co-pilot gunner', [0, 0.05, 3.12], [0.5, 0.95, 0.7])],
  modules: [
    mod('rotor', 'rotor', 'Main rotor', [0, 1.9, 0.2], [1.3, 0.34, 1.3], 130, { shape: 'cylY' }),
    mod('tail_rotor', 'tail_rotor', 'Tail rotor', [0.62, 1.17, -8.71], [0.4, 0.8, 0.8], 60, { shape: 'cylX' }),
    ...mods('engine', 'engine', 'T700 engine', [0.96, 0.42, -1.25], [0.6, 0.6, 1.7], 85),
    mod('gearbox', 'transmission', 'Main gearbox', [0, 0.66, 0.2], [0.8, 0.8, 0.9], 120),
    mod('fuel_fwd', 'fuel', 'Forward tank', [0, -0.42, 0.75], [0.95, 0.8, 0.8], 70), mod('fuel_aft', 'fuel', 'Aft tank', [0, -0.45, -1.95], [0.95, 0.85, 1.1], 70),
    mod('breech', 'breech', 'M230', [0, -1.06, 2.75], [0.26, 0.28, 1.3], 45),
    mod('optics', 'optics', 'Target sight', [0, -0.08, 4.83], [0.72, 0.7, 0.5], 40),
    mod('radar', 'radar', 'Longbow radar', [0, 2.77, 0.21], [1.3, 0.48, 1.3], 50, { shape: 'cylY' }),
    mod('tail', 'tail', 'Tail boom', [0, -0.78, -5.8], [0.8, 0.85, 4.8], 190),
    mod('controls', 'controls', 'Control rods', [0, 0.68, -0.95], [0.3, 0.3, 1], 60),
    ...mods('gear', 'gear', 'main gear', [1.0, -1.38, 1.5], [0.3, 0.9, 0.6], 36),
  ],
  plates: [
    ...bodyShell('fus', AH64_LINES.fuselage, [4.56, 3.5, 2.4, 1.5, 1.15, -0.9, -2.36, -3.35, -5, -7, -8.42], { mm: 2, name: 'Fuselage skin' }, 8, { front: { mm: 2, name: 'Nose' }, rear: { mm: 2, name: 'Tail boom' } }),
    ...pair(bodyShell('bay', AH64_LINES.bay, [4.25, 3.78, 2.79, 0.8, -0.6, -1.63], { mm: 2, name: 'Left avionics bay' })),
    ...pair(bodyShell('nac', AH64_LINES.nacelle, [-0.2, -0.45, -1.5, -2.46], { mm: 2.5, name: 'Left engine cowl' }, 8, { front: { mm: 2, name: 'Left intake' }, rear: { mm: 2, name: 'Left exhaust' } })),
    ...pair(wingShell('wing', [AH64_LINES.wing[0], AH64_LINES.wing[1]], { mm: 2.5, name: 'Left stub wing' })),
    ...pair(wingShell('stab', [AH64_LINES.tailplane[0], AH64_LINES.tailplane[1]], { mm: 2, name: 'Left stabilator' })),
    ...wingShell('fin', [AH64_LINES.fin[1], AH64_LINES.fin[4], AH64_LINES.fin[7]], { mm: 2, name: 'Fin' }),
    ...boxPlates('tub', 'hull', [0, -0.12, 2.45], [0.96, 0.72, 2.5], [
      armour('Cockpit armour, front', 9, BORON), armour('Cockpit armour, rear', 9, BORON), armour('Cockpit armour, left', 10, BORON), armour('Cockpit armour, right', 10, BORON), null, armour('Cockpit armour, floor', 10, BORON),
    ]),
    plate('blast', 'hull', [[0.42, 0.24, 2.46], [-0.42, 0.24, 2.46], [-0.34, 0.95, 2.3], [0.34, 0.95, 2.3]], armourGlass('Blast shield', 25), [0, 0.4, 3.2]),
  ],
  weapons: [
    guns('m230', '30 mm M230', 'autocannon', [[0, -1.08, 3.92]], M789, 1200, 625, 3),
    drop('agm114', 'AGM-114K Hellfire missiles', 'atgm', lr([2.53, -0.9, 1.37], [2.53, -1.22, 1.37], [2.19, -0.9, 1.37], [2.19, -1.22, 1.37]), AGM114K, 8, { reloadS: 2 }),
    drop('hydra', 'Hydra 70 rockets', 'rockets', lr([1.6, -0.8, 1.37]), HYDRA, 38, { reloadS: 0.4, salvo: 2, salvos: [2, 4, 8, 38], salvoGapS: 0.07, mrad: 8 }),
  ],
  massKg: 7530, wingArea: 13.5, wingSpan: 5.23,
  aero: { clAlpha: 4, clMax: 1.3, cd0: 0.31, k: 0.1, machCrit: 0.8 },
  thrust: { dry: 60000, wet: 60000, prop: true }, rates: { rollDegS: 75, pitchDegS: 48, yawDegS: 58 },
  gLimit: [-0.5, 3.5], vne: 101, stallMs: 20, cornerMs: 60, engines: [[0.86, 0.32, -2.5], [-0.86, 0.32, -2.5]], cockpit: [0, 0.87, 1.76], gearHeight: 1.88, flares: 60,
  rotor: {
    radius: 7.315, blades: 4, chord: 0.533, rpm: 292, hub: [0, 1.94, 0.2], inertia: 5900, powerW: 2109e3, plate: 3.75, yawInertia: 49000,
    tail: { hub: [0.8, 1.17, -8.71], radius: 1.4, blades: 4, chord: 0.254, rpm: 1411 },
    wheels: [[1.03, -1.88, 1.42], [0, -1.88, -9.32]],
    chin: { weapon: 0, foot: [0, -1.08, 2.62], yaw: [86, 86], up: 11, down: 60, slewDegS: 60 },
    hull: [[0, -0.95, 4.4], [2.5, -0.2, 0], [0, -1.1, -2.5]],
  },
};
