import type { AirDef } from '../../../core/types/vehicles.ts';
import { plate } from '../../blueprint.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines } from '../../air/lines.ts';
import { armour, armourGlass, crew, mod, mods, wings } from '../../air/parts.ts';
import { FAB100, SHVAK_API, drop, guns, lr } from '../../air/stores.ts';

export const LA7_LINES: AirLines & { scoop: ReturnType<typeof body> } = {
  fuselage: body([
    [2.25, 0, 0.44, 0.43, 0.46], [2.2, 0, 0.495, 0.48, 0.51], [2.1, 0, 0.55, 0.54, 0.56], [1.9, 0, 0.612, 0.606, 0.625], [1.75, 0, 0.63, 0.625, 0.645], [0.9, 0, 0.63, 0.625, 0.645],
    [0.3, 0, 0.615, 0.628, 0.645, 2, 2.15], [-0.3, 0, 0.58, 0.635, 0.645, 2, 2.3], [-1.1, 0, 0.5, 0.66, 0.636, 1.95, 2.3], [-1.8, 0.02, 0.43, 0.7, 0.612, 1.85, 2.2], [-2.45, 0.05, 0.37, 0.685, 0.582, 1.8, 2.1],
    [-3.2, 0.1, 0.297, 0.625, 0.518, 1.8, 2], [-4, 0.17, 0.214, 0.54, 0.455, 1.85, 2], [-4.7, 0.23, 0.13, 0.42, 0.4, 2], [-5.15, 0.26, 0.055, 0.32, 0.34, 2],
  ]),
  scoop: body([[-1.24, -0.6, 0.19, 0.14, 0.165, 3, 3], [-1.36, -0.6, 0.205, 0.14, 0.185, 3, 3], [-1.8, -0.59, 0.21, 0.14, 0.17, 3, 2.8], [-2.32, -0.55, 0.17, 0.1, 0.09, 3, 2.6]]),
  wing: wing([
    [0.5, -0.405, 0.88, 2.6, 0.14, 1.5], [1.72, -0.295, 0.653, 2.069, 0.13, 1.5], [3, -0.2, 0.522, 1.597, 0.12, 0.6], [4.38, -0.093, 0.38, 1.075, 0.1, 0], [4.7, -0.07, 0.32, 0.82, 0.095, 0], [4.9, -0.055, 0.03, 0.4, 0.08, 0],
  ]),
  tailplane: wing([[0.1, 0.42, -4, 1.525, 0.09, 0, 0], [0.9, 0.42, -4.422, 1.054, 0.09, 0, 0], [1.4, 0.42, -4.678, 0.667, 0.085, 0, 0], [1.71, 0.42, -4.92, 0.2, 0.07, 0, 0]]),
  fin: fin([[0, -0.05, -4.62, 0.86, 0.08], [0, 0.15, -4.12, 1.62, 0.085], [0, 0.6, -4, 1.897, 0.085], [0, 0.74, -4.13, 1.74, 0.085], [0, 1.1, -4.57, 1.17, 0.085], [0, 1.39, -4.93, 0.56, 0.08], [0, 1.54, -5.12, 0.16, 0.07]]),
};

export const la7: AirDef = {
  kind: 'air', id: 'la7', era: 'ww2', cls: 'fighter', name: 'La-7', short: 'La-7', nation: 'USSR', cost: 560, storesCost: 60,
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
    mod('oil', 'radiator', 'Oil cooler', [0, -0.62, -1.75], [0.36, 0.26, 0.7], 30),
    mod('fuel', 'fuel', 'Centre tank', [0, -0.42, -0.35], [0.8, 0.26, 0.8], 40),
    ...mods('fuel', 'fuel', 'wing tank', [0.95, -0.36, -0.35], [0.7, 0.2, 0.9], 36),
    ...wings([2.9, -0.2, -0.3], [3.8, 0.22, 1.5], 58),
    mod('tail', 'tail', 'Tail', [0, 0.6, -4.9], [3.3, 1.6, 1.3], 52),
    mod('controls', 'controls', 'Control cables', [0, 0.05, -3], [0.2, 0.2, 2.2], 33),
    ...mods('gear', 'gear', 'main gear', [1.1, -0.36, 0.4], [1, 0.2, 0.5], 30),
  ],
  plates: [
    ...bodyShell('fus', LA7_LINES.fuselage, [2.25, 1.9, 0.9, -0.3, -1.1, -2.45, -4, -5.15], (bay) => ({ mm: bay < 3 ? 1.5 : 1.2, name: bay < 3 ? 'Engine cowling' : 'Plywood fuselage' }), 8, { front: { mm: 1.5, name: 'Engine cowling' } }),
    ...bodyShell('scoop', LA7_LINES.scoop, [-1.24, -1.8, -2.32], (_, k) => (k > 2 ? { mm: 1, name: 'Oil cooler duct' } : null)),
    ...pair(wingShell('wing', LA7_LINES.wing.slice(0, 5), { mm: 1.3, name: 'Left wing skin' })),
    ...pair(wingShell('stab', LA7_LINES.tailplane, { mm: 1, name: 'Left tailplane' })),
    ...wingShell('fin', LA7_LINES.fin, { mm: 1.1, name: 'Fin' }),
    plate('seat_back', 'hull', [[0.27, -0.1, -1.4], [-0.27, -0.1, -1.4], [-0.26, 0.55, -1.5], [0.26, 0.55, -1.5]], armour('Seat armour', 8.5), [0, 0.3, -1]),
    plate('head_glass', 'hull', [[0.22, 0.55, -1.5], [-0.22, 0.55, -1.5], [-0.16, 0.86, -1.5], [0.16, 0.86, -1.5]], armourGlass('Armoured glass behind the head', 66), [0, 0.6, -1]),
    plate('windscreen', 'hull', [[0.17, 0.64, -0.36], [-0.17, 0.64, -0.36], [-0.14, 0.87, -0.63], [0.14, 0.87, -0.63]], armourGlass('Armoured windscreen', 55), [0, 0.5, -1.1]),
  ],
  weapons: [
    guns('shvak', '2 × 20 mm ShVAK', 'autocannon', lr([0.25, 0.545, 2]), SHVAK_API, 400, 1500, 2),
    drop('fab100', 'FAB-100 bombs', 'bombs', lr([2.05, -0.62, -0.1]), FAB100, 2, { reloadS: 0.6, salvos: [1, 2], mrad: 5 }),
  ],
  massKg: 3265, wingArea: 17.59, wingSpan: 9.8,
  aero: { clAlpha: 4.6, clMax: 1.38, cd0: 0.0216, k: 0.078, machCrit: 0.72 },
  thrust: { dry: 14600, wet: 16500, prop: true }, rates: { rollDegS: 108, pitchDegS: 40, yawDegS: 12 },
  gLimit: [-4, 8], vne: 200, stallMs: 45, cornerMs: 130, engines: [[0, 0, 1.42]], cockpit: [0, 0.73, -1.02], gearHeight: 1.78, flares: 0,
  flaps: { steps: [[2, 20], [3, 55]], limits: [[20, 100], [55, 72]], lift: 0.47, drag: 0.075, runS: 6, yields: true },
};
