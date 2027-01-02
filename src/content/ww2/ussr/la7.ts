import type { AirDef } from '../../../core/types/vehicles.ts';
import { plate } from '../../blueprint.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines } from '../../air/lines.ts';
import { armour, armourGlass, crew, mod, mods, wings } from '../../air/parts.ts';
import { FAB100, SHVAK_API, drop, guns, lr } from '../../air/stores.ts';

export const LA7_LINES: AirLines & { scoop: ReturnType<typeof body> } = {
  fuselage: body([
    [2.27, 0, 0.43, 0.435, 0.435], [2.24, 0, 0.505, 0.51, 0.51], [2.17, 0, 0.56, 0.565, 0.565], [2.05, 0, 0.612, 0.618, 0.618], [1.9, 0, 0.638, 0.645, 0.646], [1.79, 0, 0.648, 0.655, 0.657], [0.9, 0, 0.648, 0.655, 0.657],
    [0.3, 0, 0.632, 0.66, 0.655, 2, 2.15], [-0.3, 0, 0.594, 0.665, 0.65, 2, 2.3], [-1.1, 0, 0.505, 0.7, 0.636, 1.95, 2.3], [-1.8, 0.02, 0.435, 0.755, 0.61, 1.85, 2.2], [-2.28, 0.04, 0.388, 0.757, 0.587, 1.8, 2.1], [-2.45, 0.05, 0.37, 0.747, 0.573, 1.8, 2.1],
    [-3.2, 0.1, 0.297, 0.697, 0.487, 1.8, 2], [-4, 0.17, 0.214, 0.627, 0.4, 1.85, 2], [-4.3, 0.2, 0.182, 0.59, 0.368, 1.9, 2], [-4.7, 0.23, 0.13, 0.42, 0.313, 2], [-5.15, 0.26, 0.055, 0.32, 0.247, 2],
  ]),
  scoop: body([[-1.13, -0.6, 0.19, 0.14, 0.165, 3, 3], [-1.25, -0.6, 0.205, 0.14, 0.185, 3, 3], [-1.75, -0.59, 0.21, 0.14, 0.17, 3, 2.8], [-2.32, -0.53, 0.17, 0.1, 0.09, 3, 2.6]]),
  wing: wing([
    [0.5, -0.435, 1, 2.72, 0.134, 1.5], [0.92, -0.405, 0.8, 2.36, 0.134, 1.5], [1.72, -0.35, 0.653, 2.043, 0.13, 1.5], [3, -0.262, 0.52, 1.605, 0.12, 0.6], [3.5, -0.23, 0.47, 1.425, 0.115, 0.4], [4, -0.199, 0.425, 1.265, 0.108, 0.2],
    [4.4, -0.174, 0.37, 1.085, 0.1, 0], [4.62, -0.158, 0.315, 0.9, 0.095, 0], [4.78, -0.143, 0.225, 0.665, 0.09, 0], [4.87, -0.134, 0.11, 0.39, 0.085, 0], [4.9, -0.13, 0, 0.12, 0.08, 0],
  ]),
  tailplane: wing([[0.1, 0.5, -3.93, 1.455, 0.09, 0, 0], [0.44, 0.5, -4.1, 1.26, 0.09, 0, 0], [1.04, 0.5, -4.395, 0.84, 0.09, 0, 0], [1.4, 0.5, -4.57, 0.545, 0.085, 0, 0], [1.56, 0.5, -4.665, 0.39, 0.08, 0, 0], [1.65, 0.5, -4.76, 0.24, 0.075, 0, 0], [1.69, 0.5, -4.87, 0.06, 0.07, 0, 0]]),
  fin: fin([
    [0, 0, -4.9, 0.3, 0.08], [0, 0.1, -4.7, 0.72, 0.08], [0, 0.16, -4.6, 0.96, 0.085], [0, 0.28, -4.4, 1.38, 0.085], [0, 0.43, -4.2, 1.67, 0.085], [0, 0.62, -4.1, 1.79, 0.085], [0, 0.8, -4.17, 1.67, 0.085], [0, 0.9, -4.325, 1.485, 0.085],
    [0, 1.18, -4.617, 1.067, 0.085], [0, 1.43, -4.88, 0.62, 0.08], [0, 1.53, -4.965, 0.405, 0.075], [0, 1.59, -5.05, 0.2, 0.07], [0, 1.607, -5.13, 0.05, 0.07],
  ]),
};

const some = <T>(rows: T[], ...at: number[]): T[] => at.map((i) => rows[i]!);

export const la7: AirDef = {
  kind: 'air', id: 'la7', era: 'ww2', cls: 'fighter', name: 'La-7', short: 'La-7', nation: 'USSR', cost: 560,
  blurb: 'Small, light and overpowered, a wooden fighter at its best below 3000 m. Down low it climbs and turns with the best of them, but carries only two cannon.',
  tips: [
    'Stay low. Near the ground only the Bf 109 climbs and turns as well as you do.',
    'Two ShVAK need a steady burst: close to 200 m and hold the engine or a wing root.',
    'It must not be dived too fast. Let a fleeing Fw 190 go and meet it when it comes back up.',
  ],
  dims: [9.8, 2.6, 8.67], paint: { base: 0x59666d, camo: [0x434d54, 0x6d7a80] },
  crew: [crew('pilot', 'Pilot', [0, 0.3, -1.05])],
  modules: [
    mod('engine', 'engine', 'ASh-82FN engine', [0, 0, 1.42], [1.08, 1.08, 1.15], 78),
    mod('oil', 'radiator', 'Oil cooler', [0, -0.62, -1.65], [0.36, 0.26, 0.7], 30),
    mod('fuel', 'fuel', 'Centre tank', [0, -0.42, -0.35], [0.8, 0.26, 0.8], 40),
    ...mods('fuel', 'fuel', 'wing tank', [0.95, -0.4, -0.35], [0.7, 0.2, 0.9], 36),
    ...wings([2.9, -0.27, -0.3], [3.8, 0.22, 1.5], 58),
    mod('tail', 'tail', 'Tail', [0, 0.6, -4.9], [3.3, 1.6, 1.3], 52),
    mod('controls', 'controls', 'Control cables', [0, 0.05, -3], [0.2, 0.2, 2.2], 33),
    ...mods('gear', 'gear', 'main gear', [1.1, -0.39, 0.42], [1, 0.2, 0.5], 30),
  ],
  plates: [
    ...bodyShell('fus', LA7_LINES.fuselage, [2.27, 1.9, 0.9, -0.3, -1.1, -2.45, -4, -5.15], (bay) => ({ mm: bay < 3 ? 1.5 : 1.2, name: bay < 3 ? 'Engine cowling' : 'Plywood fuselage' }), 8, { front: { mm: 1.5, name: 'Engine cowling' } }),
    ...bodyShell('scoop', LA7_LINES.scoop, [-1.13, -1.75, -2.32], (_, k) => (k > 2 ? { mm: 1, name: 'Oil cooler duct' } : null)),
    ...pair(wingShell('wing', some(LA7_LINES.wing, 0, 2, 3, 6, 8), { mm: 1.3, name: 'Left wing skin' })),
    ...pair(wingShell('stab', some(LA7_LINES.tailplane, 0, 2, 3, 5), { mm: 1, name: 'Left tailplane' })),
    ...wingShell('fin', some(LA7_LINES.fin, 1, 3, 5, 7, 8, 9, 11), { mm: 1.1, name: 'Fin' }),
    plate('seat_back', 'hull', [[0.27, -0.1, -1.4], [-0.27, -0.1, -1.4], [-0.26, 0.55, -1.5], [0.26, 0.55, -1.5]], armour('Seat armour', 8.5), [0, 0.3, -1]),
    plate('head_glass', 'hull', [[0.22, 0.55, -1.5], [-0.22, 0.55, -1.5], [-0.13, 0.86, -1.5], [0.13, 0.86, -1.5]], armourGlass('Armoured glass behind the head', 66), [0, 0.6, -1]),
    plate('windscreen', 'hull', [[0.17, 0.64, -0.4], [-0.17, 0.64, -0.4], [-0.12, 0.85, -0.6], [0.12, 0.85, -0.6]], armourGlass('Armoured windscreen', 55), [0, 0.5, -1.1]),
  ],
  weapons: [
    guns('shvak', '2 × 20 mm ShVAK', 'autocannon', lr([0.25, 0.545, 2]), SHVAK_API, 400, 1500, 2),
    drop('fab100', 'FAB-100 bombs', 'bombs', lr([2.05, -0.67, -0.1]), FAB100, 2, { reloadS: 0.6, salvos: [1, 2], mrad: 5 }),
  ],
  massKg: 3265, wingArea: 17.59, wingSpan: 9.8,
  aero: { clAlpha: 4.6, clMax: 1.38, cd0: 0.0216, k: 0.078, machCrit: 0.72 },
  thrust: { dry: 14600, wet: 16500, prop: true }, rates: { rollDegS: 108, pitchDegS: 40, yawDegS: 12 },
  gLimit: [-4, 8], vne: 200, stallMs: 45, cornerMs: 130, engines: [[0, 0, 1.42]], cockpit: [0, 0.73, -1.02], gearHeight: 1.82, flares: 0,
  flaps: { steps: [[2, 20], [3, 55]], limits: [[20, 100], [55, 72]], lift: 0.47, drag: 0.075, runS: 6, yields: true },
};
