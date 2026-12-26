import type { AirDef } from '../../../core/types/vehicles.ts';
import { boxPlates, plate } from '../../blueprint.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines, type Body } from '../../air/lines.ts';
import { armour, armourGlass, crew, mod, mods, wings } from '../../air/parts.ts';
import { AGM65E, AIM9M, HYDRA, MK82, PGU14, drop, guns, lr } from '../../air/stores.ts';

export const A10_LINES: AirLines & { nacelle: Body; pod: Body } = {
  fuselage: body([
    [7.78, -0.24, 0.06, 0.06, 0.06], [7.68, -0.23, 0.2, 0.2, 0.19], [7.35, -0.2, 0.36, 0.36, 0.34], [6.6, -0.12, 0.5, 0.52, 0.5, 2.1, 2.2], [5.6, -0.04, 0.58, 0.62, 0.64, 2.2, 2.5], [4.4, 0, 0.62, 0.69, 0.72, 2.4, 2.8],
    [2.8, 0, 0.64, 0.74, 0.76, 2.4, 3], [0.8, 0, 0.66, 0.8, 0.78, 2.4, 3], [-1.4, 0.02, 0.66, 0.76, 0.74, 2.4, 2.8], [-3.4, 0.08, 0.58, 0.64, 0.64, 2.3, 2.5], [-5.4, 0.2, 0.44, 0.48, 0.48, 2.2], [-7.2, 0.34, 0.28, 0.31, 0.3, 2], [-8.2, 0.42, 0.1, 0.12, 0.12, 2],
  ]),
  nacelle: body([
    [-1.35, 1.24, 0.6, 0.6, 0.6], [-1.6, 1.24, 0.67, 0.67, 0.67], [-2.2, 1.24, 0.71, 0.71, 0.71], [-3, 1.25, 0.68, 0.68, 0.68], [-3.8, 1.27, 0.55, 0.55, 0.55], [-4.3, 1.29, 0.46, 0.46, 0.46],
  ], 1.38),
  pod: body([[1.75, -0.98, 0.03, 0.03, 0.03], [1.6, -0.98, 0.16, 0.16, 0.15], [1.1, -0.98, 0.29, 0.3, 0.26], [0.2, -0.96, 0.33, 0.33, 0.28], [-0.9, -0.9, 0.29, 0.26, 0.25], [-1.9, -0.82, 0.14, 0.12, 0.13], [-2.3, -0.78, 0.03, 0.03, 0.03]], 2.62),
  wing: wing([[0.4, -0.56, 0.86, 3.04, 0.16, -1], [3.05, -0.56, 0.86, 3.04, 0.16, -1], [8.15, 0.06, 0.6, 2.06, 0.13, -2], [8.62, 0.08, 0.42, 1.7, 0.12, -2], [8.78, -0.14, 0.02, 0.95, 0.1, -2]]),
  tailplane: wing([[0.15, 0.4, -6.2, 1.9, 0.12, 0, 0], [2.86, 0.4, -6.35, 1.7, 0.12, 0, 0]]),
  fin: fin([[2.87, -0.42, -6.35, 1.75, 0.09], [2.87, 0.2, -6.15, 2.15, 0.1], [2.87, 1.9, -6.55, 1.75, 0.09], [2.87, 2.2, -6.85, 1.3, 0.07]]),
};
const TI = { ke: 0.72, ce: 0.8 };

export const a10c: AirDef = {
  kind: 'air', id: 'a10c', era: 'modern', cls: 'attacker', name: 'A-10C Thunderbolt II', short: 'A-10C', nation: 'USA', cost: 600, storesCost: 180,
  blurb: 'A seven-barrel 30 mm cannon with an aircraft wrapped around it. The pilot sits in a titanium tub, the engines ride high, and it loiters where others only pass.',
  tips: [
    'Aim for turret roofs and engine decks. The cannon will not go through a modern tank from the front.',
    'Hold the laser spot on target until the Maverick arrives, then break behind a ridge.',
    'You are slow. Stay below the hilltops and let terrain hide you from radar guns.',
  ],
  dims: [17.53, 4.47, 16.26], paint: { base: 0x868f94, camo: [0x6d767c, 0x929a9e] },
  crew: [crew('pilot', 'Pilot', [0, 0.42, 4.2], [0.55, 1, 0.75])],
  modules: [
    ...mods('engine', 'engine', 'TF34-GE-100 engine', [1.38, 1.25, -2.8], [1, 1, 2.3], 85),
    mod('breech', 'breech', 'GAU-8/A', [0, -0.38, 5.6], [0.45, 0.45, 2.8], 70), mod('ammo', 'ammo', 'Ammunition drum', [0, -0.1, 2.2], [0.9, 0.9, 1.7], 60, { rounds: 1174, blowout: true }),
    mod('fuel_fwd', 'fuel', 'Forward tank', [0, 0.05, 0.6], [0.95, 1, 1], 65), mod('fuel_aft', 'fuel', 'Aft tank', [0, 0.05, -0.8], [0.95, 1, 1], 65),
    ...wings([5, -0.3, -0.5], [7, 0.4, 2.4], 280),
    mod('tail', 'tail', 'Tail', [0, 0.8, -7.2], [6, 2.7, 1.9], 240),
    mod('controls', 'controls', 'Control runs', [0, 0.45, -2.8], [0.3, 0.3, 4], 60),
    ...mods('gear', 'gear', 'gear pod', [2.62, -0.95, 0.2], [0.5, 0.5, 2.2], 40),
  ],
  plates: [
    ...bodyShell('fus', A10_LINES.fuselage, [7.68, 6.6, 5.6, 2.8, 0.8, -1.4, -4.4, -8.2], { mm: 2.5, name: 'Fuselage skin' }, 8, { front: { mm: 3, name: 'Nose cap' } }),
    ...pair(bodyShell('nac', A10_LINES.nacelle, [-1.35, -2.2, -3.4, -4.3], { mm: 2, name: 'Left engine nacelle' }, 8, { front: { mm: 3, name: 'Left fan face' }, rear: { mm: 2, name: 'Left exhaust' } })),
    ...pair(bodyShell('pod', A10_LINES.pod, [1.6, 0.2, -1.9], { mm: 2, name: 'Left gear pod' }, 6)),
    ...pair(wingShell('wing', A10_LINES.wing.slice(0, 4), { mm: 3, name: 'Left wing skin' })),
    ...pair(wingShell('stab', A10_LINES.tailplane, { mm: 2.5, name: 'Left tailplane' })),
    ...pair(wingShell('fin', A10_LINES.fin, { mm: 2.5, name: 'Left fin' })),
    ...boxPlates('tub', 'hull', [0, 0.05, 4.3], [0.92, 0.94, 2], [
      armour('Titanium tub, front', 38, TI), armour('Titanium tub, rear', 23, TI), armour('Titanium tub, left', 28, TI), armour('Titanium tub, right', 28, TI), null, armour('Titanium tub, floor', 30, TI),
    ]),
    plate('windscreen', 'hull', [[0.36, 0.55, 5.72], [-0.36, 0.55, 5.72], [-0.3, 1.18, 5], [0.3, 1.18, 5]], armourGlass('Armoured windscreen', 65), [0, 0.4, 4.2]),
  ],
  weapons: [
    guns('gau8', '30 mm GAU-8/A', 'autocannon', [[0, -0.42, 8.32]], PGU14, 1174, 3900, 2.4),
    drop('agm65', 'AGM-65E Maverick', 'atgm', lr([4.55, -1.1, 0.9]), AGM65E, 2, { reloadS: 2.5 }),
    drop('mk82', 'Mk 82 bombs', 'bombs', lr([3.55, -1.12, 0.1], [1.15, -1.2, 0.1]), MK82, 4, { reloadS: 0.5, salvo: 2, salvos: [1, 2, 4], salvoGapS: 0.12, mrad: 6 }),
    drop('hydra', 'Hydra 70 rockets', 'rockets', lr([5.75, -0.86, 0.75]), HYDRA, 14, { reloadS: 0.35, salvo: 2, salvos: [1, 2, 7, 14], salvoGapS: 0.05, mrad: 6 }),
    drop('aim9m', 'AIM-9M Sidewinder', 'aam', [[7.2, -0.42, 0.6], [6.86, -0.46, 0.6]], AIM9M, 2, { reloadS: 1.5 }),
  ],
  massKg: 16500, wingArea: 47, wingSpan: 17.53,
  aero: { clAlpha: 4.8, clMax: 1.65, cd0: 0.036, k: 0.055, machCrit: 0.6 },
  thrust: { dry: 80600, wet: 80600, prop: false }, rates: { rollDegS: 110, pitchDegS: 32, yawDegS: 11 },
  gLimit: [-3, 7.3], vne: 231, stallMs: 58.4, cornerMs: 158, engines: [[1.38, 1.28, -4.3], [-1.38, 1.28, -4.3]], cockpit: [0, 0.98, 4.5], gearHeight: 2.05, flares: 240,
  flaps: { steps: [[1, 7], [3, 20]], limits: [[0, 108], [20, 95]], lift: 0.42, drag: 0.035, runS: 5, yields: true },
};
