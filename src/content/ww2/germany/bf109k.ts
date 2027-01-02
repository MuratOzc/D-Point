import type { AirDef } from '../../../core/types/vehicles.ts';
import { plate } from '../../blueprint.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines } from '../../air/lines.ts';
import { armour, armourGlass, crew, mod, mods, wings } from '../../air/parts.ts';
import { MG131_AP, MK108_M, SC250, drop, guns, lr } from '../../air/stores.ts';

export const BF109_LINES: AirLines = {
  fuselage: body([
    [1.98, 0, 0.338, 0.345, 0.35, 2, 2], [1.75, 0, 0.358, 0.413, 0.39, 2.1, 2.1], [1.4, 0, 0.372, 0.495, 0.435, 2.3, 2.25], [0.95, 0, 0.384, 0.56, 0.472, 2.6, 2.4],
    [0.3, 0, 0.395, 0.592, 0.498, 2.6, 2.5], [-0.4, 0.01, 0.402, 0.608, 0.522, 2.2, 2.5], [-0.72, 0.02, 0.4, 0.645, 0.53, 2, 2.4], [-1.45, 0.03, 0.372, 0.745, 0.52, 2.2, 2.3],
    [-1.86, 0.03, 0.35, 0.8, 0.49, 2.45, 2.2], [-2.35, 0.04, 0.33, 0.768, 0.445, 2.2, 2.1], [-2.83, 0.06, 0.306, 0.723, 0.409, 2.1, 2.1], [-3.83, 0.15, 0.24, 0.572, 0.346, 2.05],
    [-4.78, 0.27, 0.161, 0.38, 0.288, 2], [-5.13, 0.33, 0.127, 0.315, 0.27, 2], [-5.74, 0.41, 0.03, 0.22, 0.225, 2],
  ]),
  wing: wing([
    [0.38, -0.365, 0.488, 2.16, 0.142, 1.2], [1.2, -0.27, 0.436, 1.935, 0.138, 1.2], [2.82, -0.085, 0.336, 1.546, 0.125, 0.6], [4.4, 0.095, 0.228, 1.159, 0.11, 0],
    [4.62, 0.12, 0.175, 1.005, 0.108, 0], [4.84, 0.145, 0.034, 0.645, 0.105, 0], [4.985, 0.16, -0.18, 0.14, 0.1, 0],
  ]),
  tailplane: wing([[0.05, 0.78, -5.11, 0.73, 0.1, 0, 0], [0.29, 0.78, -5.138, 0.947, 0.085, 0, 0], [1.35, 0.78, -5.272, 0.708, 0.08, 0, 0], [1.5, 0.78, -5.53, 0.22, 0.08, 0, 0]]),
  fin: fin([
    [0, 0.2, -5.65, 0.17, 0.1], [0, 0.285, -5.255, 0.875, 0.065], [0, 0.365, -4.87, 1.59, 0.06], [0, 0.705, -4.94, 1.46, 0.085], [0, 1.305, -5.315, 0.94, 0.085],
    [0, 1.458, -5.41, 0.77, 0.085], [0, 1.59, -5.56, 0.48, 0.08], [0, 1.66, -5.72, 0.2, 0.08],
  ]),
};

export const bf109k: AirDef = {
  kind: 'air', id: 'bf109k', era: 'ww2', cls: 'fighter', name: 'Bf 109 K-4', short: 'Bf 109K', nation: 'Germany', cost: 560,
  blurb: 'The last and fastest of its line: small, light and hugely powerful, with a 30 mm gun through the spinner. It out-climbs every other fighter of its day.',
  tips: [
    'The MK 108 shell drops like a stone past 300 m. Get close, then one or two hits are enough.',
    'Climb is your escape. Few opponents can follow a steep spiral with boost on.',
    'Ailerons grow stiff in a fast dive, so roll first and pull after.',
  ],
  dims: [9.97, 2.9, 8.95], paint: { base: 0x6b7072, camo: [0x4a5643, 0x5c6258] },
  crew: [crew('pilot', 'Pilot', [0, 0.31, -1.23])],
  modules: [
    mod('engine', 'engine', 'DB 605 D engine', [0, 0.01, 1.2], [0.64, 0.78, 1.5], 65),
    ...mods('radiator', 'radiator', 'wing radiator', [0.9, -0.46, -0.9], [0.68, 0.16, 0.5], 28),
    mod('fuel', 'fuel', 'Fuselage tank', [0, 0.02, -1.78], [0.58, 0.72, 0.4], 40),
    ...wings([2.9, -0.1, -0.4], [3.8, 0.22, 1.5], 60),
    mod('tail', 'tail', 'Tail', [0, 0.9, -5.6], [2.8, 1.5, 1.3], 50),
    mod('controls', 'controls', 'Control rods', [0, 0.1, -3.4], [0.2, 0.2, 2.6], 32),
    ...mods('gear', 'gear', 'main gear', [1.15, -0.36, 0.08], [1.0, 0.18, 0.5], 28),
  ],
  plates: [
    ...bodyShell('fus', BF109_LINES.fuselage, [1.98, 1.4, 0.3, -0.72, -1.86, -3.83, -5.74], (bay) => ({ mm: bay < 2 ? 1.5 : 1.1, name: bay < 2 ? 'Engine cowling' : 'Fuselage skin' }), 8, { front: { mm: 1.5, name: 'Engine cowling' } }),
    ...pair(wingShell('wing', BF109_LINES.wing, { mm: 1.4, name: 'Left wing skin' })),
    ...pair(wingShell('stab', BF109_LINES.tailplane, { mm: 1, name: 'Left tailplane' })),
    ...wingShell('fin', BF109_LINES.fin, { mm: 1.2, name: 'Fin' }),
    plate('fuel_bulkhead', 'hull', [[0.27, -0.33, -2], [-0.27, -0.33, -2], [-0.27, 0.5, -2], [0.27, 0.5, -2]], armour('Tank bulkhead', 5), [0, 0, 0]),
    plate('seat_back', 'hull', [[0.26, -0.1, -1.55], [-0.26, -0.1, -1.55], [-0.15, 0.8, -1.63], [0.15, 0.8, -1.63]], armour('Seat and head armour', 8), [0, 0.3, 0]),
    plate('windscreen', 'hull', [[0.11, 0.62, -0.41], [-0.11, 0.62, -0.41], [-0.09, 0.83, -0.585], [0.09, 0.83, -0.585]], armourGlass('Armoured windscreen', 60), [0, 0.3, -1.3]),
  ],
  weapons: [
    guns('mk108', '30 mm MK 108', 'autocannon', [[0, 0, 2.53]], MK108_M, 65, 650, 2.6),
    guns('mg131', '2 × 13 mm MG 131', 'mg', lr([0.1, 0.515, 1.11]), MG131_AP, 600, 1800, 2.6),
    drop('sc250', 'SC 250 bomb', 'bombs', [[0, -0.88, 0]], SC250, 1, { reloadS: 1, mrad: 5 }),
  ],
  massKg: 3362, wingArea: 16.05, wingSpan: 9.97,
  aero: { clAlpha: 4.6, clMax: 1.5, cd0: 0.0232, k: 0.066, machCrit: 0.74 },
  thrust: { dry: 16000, wet: 19000, prop: true }, rates: { rollDegS: 90, pitchDegS: 36, yawDegS: 11 },
  gLimit: [-4, 8], vne: 236, stallMs: 47.3, cornerMs: 134, engines: [[0, 0, 1.2]], cockpit: [0, 0.71, -1.19], gearHeight: 1.66, flares: 0,
  flaps: { steps: [[1, 10], [2, 20], [3, 40]], limits: [[10, 122], [20, 113], [40, 70]], lift: 0.45, drag: 0.065, runS: 8, yields: true },
};
