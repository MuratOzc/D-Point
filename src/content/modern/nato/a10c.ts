import type { AirDef } from '../../../core/types/vehicles.ts';
import { boxPlates, plate } from '../../blueprint.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines, type Body } from '../../air/lines.ts';
import { armour, armourGlass, crew, mod, mods, wings } from '../../air/parts.ts';
import { AGM65E, AIM9M, HYDRA, MK82, PGU14, drop, guns, lr } from '../../air/stores.ts';

export const A10_LINES: AirLines & { nacelle: Body; pod: Body } = {
  fuselage: body([
    [7.735, -0.46, 0.05, 0.05, 0.05], [7.7, -0.46, 0.14, 0.16, 0.12], [7.58, -0.42, 0.25, 0.275, 0.24], [7.35, -0.36, 0.365, 0.345, 0.41, 2.1, 2.2], [6.97, -0.27, 0.485, 0.415, 0.555, 2.2, 2.5], [6.5, -0.17, 0.575, 0.49, 0.71, 2.3, 3], [6, -0.09, 0.635, 0.5, 0.82, 2.4, 3.4],
    [5, 0, 0.665, 0.617, 0.886, 2.4, 3.6], [4.26, 0, 0.67, 0.765, 0.886, 2.4, 3.6], [3.66, 0, 0.675, 0.845, 0.886, 2.4, 3.6], [3.1, 0, 0.675, 0.915, 0.886, 2.4, 3.6], [2.4, 0, 0.675, 0.885, 0.886, 2.4, 3.6], [0.8, 0, 0.675, 0.82, 0.886, 2.3, 3.4], [-0.9, 0, 0.67, 0.72, 0.8, 2.2, 3],
    [-1.75, 0, 0.655, 0.668, 0.745, 2.1, 2.8], [-3, 0, 0.605, 0.6, 0.68, 2, 2.5], [-4.6, 0, 0.525, 0.515, 0.585, 2, 2.3], [-6, 0, 0.475, 0.425, 0.525, 2, 2.2], [-7, -0.03, 0.41, 0.37, 0.43, 2], [-7.6, -0.05, 0.33, 0.315, 0.33, 2], [-8.05, -0.07, 0.215, 0.22, 0.205, 2], [-8.27, -0.082, 0.1, 0.105, 0.1, 2], [-8.33, -0.085, 0.03, 0.03, 0.03, 2],
  ]),
  nacelle: body([
    [-1.77, 0.735, 0.6, 0.6, 0.6], [-1.82, 0.732, 0.645, 0.645, 0.645], [-1.95, 0.722, 0.69, 0.69, 0.69], [-2.3, 0.7, 0.732, 0.732, 0.732], [-3, 0.655, 0.755, 0.745, 0.745], [-3.6, 0.61, 0.752, 0.738, 0.738], [-4.29, 0.592, 0.72, 0.705, 0.705], [-4.72, 0.58, 0.645, 0.63, 0.63], [-5.07, 0.57, 0.505, 0.49, 0.49],
  ], 1.43),
  pod: body([[2.06, -0.93, 0.03, 0.03, 0.03], [1.97, -0.93, 0.12, 0.1, 0.1], [1.65, -0.93, 0.235, 0.22, 0.235, 2, 2.4], [1.2, -0.92, 0.315, 0.39, 0.28, 2, 3], [0.8, -0.9, 0.325, 0.47, 0.285, 2, 3], [0.3, -0.88, 0.325, 0.4, 0.27, 2, 2.8], [-0.5, -0.81, 0.28, 0.25, 0.155, 2, 2.4], [-1.2, -0.72, 0.17, 0.13, 0.09], [-1.7, -0.665, 0.03, 0.03, 0.03]], 2.58),
  wing: wing([[0.4, -0.61, 0.99, 3.1, 0.16, -1, 0.045], [2.88, -0.61, 0.99, 3.1, 0.16, -1, 0.045], [8.36, 0.075, 0.4, 2.13, 0.145, -1, 0.045], [8.52, 0.06, 0.28, 2, 0.13, -1, 0.045], [8.64, 0.01, 0.06, 1.77, 0.11, -1, 0.04], [8.72, -0.07, -0.25, 1.45, 0.09, -1, 0.03], [8.765, -0.15, -0.58, 1.12, 0.06, -1, 0.02]]),
  tailplane: wing([[0.3, -0.17, -6.35, 1.88, 0.1, 0, 0], [2.86, -0.17, -6.35, 1.88, 0.1, 0, 0]]),
  fin: fin([[2.885, -0.91, -6.33, 0.24, 0.1], [2.885, -0.86, -6.16, 0.63, 0.12], [2.885, -0.77, -6.06, 1.02, 0.13], [2.885, -0.62, -5.99, 1.65, 0.125], [2.885, -0.476, -5.97, 2.12, 0.12], [2.87, 1.9, -6.36, 1.36, 0.1], [2.87, 2.03, -6.43, 1.28, 0.1], [2.87, 2.09, -6.53, 1.17, 0.09], [2.87, 2.115, -6.7, 0.99, 0.07]]),
};
const TI = { ke: 0.72, ce: 0.8 };

export const a10c: AirDef = {
  kind: 'air', id: 'a10c', era: 'modern', cls: 'attacker', name: 'A-10C Thunderbolt II', short: 'A-10C', nation: 'USA', cost: 600,
  blurb: 'A seven-barrel 30 mm cannon with an aircraft wrapped around it. The pilot sits in a titanium tub, the engines ride high, and it loiters where others only pass.',
  tips: [
    'Aim for turret roofs and engine decks. The cannon will not go through a modern tank from the front.',
    'Hold the laser spot on target until the Maverick arrives, then break behind a ridge.',
    'You are slow. Stay below the hilltops and let terrain hide you from radar guns.',
  ],
  dims: [17.53, 4.47, 16.26], paint: { base: 0x868f94, camo: [0x6d767c, 0x929a9e] },
  crew: [crew('pilot', 'Pilot', [0, 0.42, 4.2], [0.55, 1, 0.75])],
  modules: [
    ...mods('engine', 'engine', 'TF34-GE-100 engine', [1.43, 0.64, -3.3], [1, 1, 2.6], 85),
    mod('breech', 'breech', 'GAU-8/A', [0, -0.58, 5.6], [0.45, 0.45, 2.8], 70), mod('ammo', 'ammo', 'Ammunition drum', [0, -0.1, 2.2], [0.9, 0.9, 1.7], 60, { rounds: 1174, blowout: true }),
    mod('fuel_fwd', 'fuel', 'Forward tank', [0, 0.05, 0.6], [0.95, 1, 1], 65), mod('fuel_aft', 'fuel', 'Aft tank', [0, 0.05, -0.8], [0.95, 1, 1], 65),
    ...wings([5, -0.25, -0.4], [7, 0.4, 2.4], 280),
    mod('tail', 'tail', 'Tail', [0, 0.6, -7.1], [6, 2.8, 1.9], 240),
    mod('controls', 'controls', 'Control runs', [0, 0.3, -2.8], [0.3, 0.3, 4], 60),
    ...mods('gear', 'gear', 'gear pod', [2.58, -0.92, 0.5], [0.5, 0.5, 2.4], 40),
  ],
  plates: [
    ...bodyShell('fus', A10_LINES.fuselage, [7.7, 7.35, 6.5, 5, 3.1, 0.8, -1.75, -4.6, -7, -8.05], { mm: 2.5, name: 'Fuselage skin' }, 8, { front: { mm: 3, name: 'Nose cap' } }),
    ...pair(bodyShell('nac', A10_LINES.nacelle, [-1.77, -2.3, -3.6, -4.72, -5.07], { mm: 2, name: 'Left engine nacelle' }, 8, { front: { mm: 3, name: 'Left fan face' }, rear: { mm: 2, name: 'Left exhaust' } })),
    ...pair(bodyShell('pod', A10_LINES.pod, [1.97, 1.2, 0.3, -1.2], { mm: 2, name: 'Left gear pod' }, 6)),
    ...pair(wingShell('wing', A10_LINES.wing.slice(0, 5), { mm: 3, name: 'Left wing skin' })),
    ...pair(wingShell('stab', A10_LINES.tailplane, { mm: 2.5, name: 'Left tailplane' })),
    ...pair(wingShell('fin', A10_LINES.fin, { mm: 2.5, name: 'Left fin' })),
    ...boxPlates('tub', 'hull', [0, 0.05, 4.3], [0.92, 0.94, 2], [
      armour('Titanium tub, front', 38, TI), armour('Titanium tub, rear', 23, TI), armour('Titanium tub, left', 28, TI), armour('Titanium tub, right', 28, TI), null, armour('Titanium tub, floor', 30, TI),
    ]),
    plate('windscreen', 'hull', [[0.27, 0.53, 6.1], [-0.27, 0.53, 6.1], [-0.3, 1.18, 5.31], [0.3, 1.18, 5.31]], armourGlass('Armoured windscreen', 65), [0, 0.4, 4.2]),
  ],
  weapons: [
    guns('gau8', '30 mm GAU-8/A', 'autocannon', [[0.04, -0.78, 7.9]], PGU14, 1174, 3900, 2.4),
    drop('agm65', 'AGM-65E Maverick', 'atgm', lr([3.65, -1.3, 0.9]), AGM65E, 2, { reloadS: 2.5 }),
    drop('mk82', 'Mk 82 bombs', 'bombs', lr([1.68, -1.25, 0.1], [0.58, -1.37, 0.1]), MK82, 4, { reloadS: 0.5, salvo: 2, salvos: [1, 2, 4], salvoGapS: 0.12, mrad: 6 }),
    drop('hydra', 'Hydra 70 rockets', 'rockets', lr([4.79, -0.98, 0.75]), HYDRA, 14, { reloadS: 0.35, salvo: 2, salvos: [1, 2, 7, 14], salvoGapS: 0.05, mrad: 6 }),
    drop('aim9m', 'AIM-9M Sidewinder', 'aam', [[6.08, -0.83, 0.6], [5.7, -0.83, 0.6]], AIM9M, 2, { reloadS: 1.5 }),
  ],
  massKg: 16500, wingArea: 47, wingSpan: 17.53,
  aero: { clAlpha: 4.8, clMax: 1.65, cd0: 0.036, k: 0.055, machCrit: 0.6 },
  thrust: { dry: 80600, wet: 80600, prop: false }, rates: { rollDegS: 110, pitchDegS: 32, yawDegS: 11 },
  gLimit: [-3, 7.3], vne: 231, stallMs: 58.4, cornerMs: 158, engines: [[1.43, 0.57, -5.07], [-1.43, 0.57, -5.07]], cockpit: [0, 0.98, 4.5], gearHeight: 2.43, flares: 240,
  flaps: { steps: [[1, 7], [3, 20]], limits: [[0, 108], [20, 95]], lift: 0.42, drag: 0.035, runS: 5, yields: true },
};
