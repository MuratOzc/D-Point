import type { AirDef } from '../../../core/types/vehicles.ts';
import { plate } from '../../blueprint.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines } from '../../air/lines.ts';
import { armour, armourGlass, crew, mod, mods, wings } from '../../air/parts.ts';
import { MG131_AP, MK108_M, SC250, drop, guns, lr } from '../../air/stores.ts';

export const BF109_LINES: AirLines = {
  fuselage: body([
    [2.12, 0, 0.36, 0.36, 0.39, 2.05], [1.85, 0, 0.415, 0.415, 0.46, 2.15, 2.3], [1.4, -0.01, 0.44, 0.45, 0.52, 2.3, 2.5], [0.8, -0.02, 0.445, 0.49, 0.55, 2.35, 2.5],
    [0.3, -0.02, 0.435, 0.53, 0.55, 2.4, 2.4], [-0.5, -0.02, 0.42, 0.52, 0.53, 2.4, 2.3], [-1.35, -0.01, 0.385, 0.56, 0.48, 2.1, 2.2], [-2.6, 0.03, 0.295, 0.46, 0.39, 2.1],
    [-4, 0.09, 0.185, 0.32, 0.27, 2.05], [-5.2, 0.15, 0.085, 0.21, 0.16, 2], [-5.6, 0.17, 0.04, 0.17, 0.12, 2],
  ]),
  wing: wing([
    [0.28, -0.43, 0.52, 2.2, 0.145, 1.5], [1.2, -0.34, 0.45, 1.9, 0.14, 1.5], [3, -0.135, 0.4, 1.5, 0.125, 0.8], [4.55, 0.04, 0.33, 1.13, 0.11, 0], [4.85, 0.075, 0.22, 0.86, 0.1, 0], [4.98, 0.09, 0.02, 0.45, 0.08, 0],
  ]),
  tailplane: wing([[0.06, 0.48, -4.35, 1.02, 0.09, 0, 0], [1.28, 0.48, -4.52, 0.72, 0.085, 0, 0], [1.5, 0.48, -4.68, 0.42, 0.07, 0, 0]]),
  fin: fin([[0, 0.2, -4.35, 1.74, 0.09], [0, 0.95, -4.82, 1.36, 0.085], [0, 1.32, -5.04, 1.02, 0.075], [0, 1.45, -5.24, 0.62, 0.06]]),
};

export const bf109k: AirDef = {
  kind: 'air', id: 'bf109k', era: 'ww2', cls: 'fighter', name: 'Bf 109 K-4', short: 'Bf 109K', nation: 'Germany', cost: 560, storesCost: 80,
  blurb: 'The last and fastest of its line: small, light and hugely powerful, with a 30 mm gun through the spinner. It out-climbs every other fighter of its day.',
  tips: [
    'The MK 108 shell drops like a stone past 300 m. Get close, then one or two hits are enough.',
    'Climb is your escape. Few opponents can follow a steep spiral with boost on.',
    'Ailerons grow stiff in a fast dive, so roll first and pull after.',
  ],
  dims: [9.97, 2.9, 8.95], paint: { base: 0x6b7072, camo: [0x4a5643, 0x5c6258] },
  crew: [crew('pilot', 'Pilot', [0, 0.36, -0.42])],
  modules: [
    mod('engine', 'engine', 'DB 605 D engine', [0, -0.02, 1.35], [0.66, 0.75, 1.5], 65),
    ...mods('radiator', 'radiator', 'wing radiator', [1.35, -0.46, -0.75], [0.9, 0.16, 0.5], 28),
    mod('fuel', 'fuel', 'Fuselage tank', [0, -0.1, -1.05], [0.62, 0.7, 0.55], 40),
    ...wings([2.9, -0.13, -0.25], [3.8, 0.22, 1.5], 60),
    mod('tail', 'tail', 'Tail', [0, 0.6, -4.95], [2.8, 1.5, 1.3], 50),
    mod('controls', 'controls', 'Control rods', [0, 0, -2.9], [0.2, 0.2, 2.4], 32),
    ...mods('gear', 'gear', 'main gear', [1.1, -0.42, 0], [0.9, 0.18, 0.5], 28),
  ],
  plates: [
    ...bodyShell('fus', BF109_LINES.fuselage, [2.12, 1.4, 0.3, -0.5, -1.35, -3.2, -5.6], (bay) => ({ mm: bay < 2 ? 1.5 : 1.1, name: bay < 2 ? 'Engine cowling' : 'Fuselage skin' }), 8, { front: { mm: 1.5, name: 'Engine cowling' } }),
    ...pair(wingShell('wing', BF109_LINES.wing.slice(0, 5), { mm: 1.4, name: 'Left wing skin' })),
    ...pair(wingShell('stab', BF109_LINES.tailplane, { mm: 1, name: 'Left tailplane' })),
    ...wingShell('fin', BF109_LINES.fin, { mm: 1.2, name: 'Fin' }),
    plate('fuel_bulkhead', 'hull', [[0.36, -0.45, -1.4], [-0.36, -0.45, -1.4], [-0.33, 0.42, -1.4], [0.33, 0.42, -1.4]], armour('Tank bulkhead', 5), [0, 0, 0]),
    plate('seat_back', 'hull', [[0.26, -0.05, -0.74], [-0.26, -0.05, -0.74], [-0.24, 0.86, -0.82], [0.24, 0.86, -0.82]], armour('Seat and head armour', 8), [0, 0.3, 0]),
    plate('windscreen', 'hull', [[0.19, 0.5, 0.42], [-0.19, 0.5, 0.42], [-0.17, 0.84, 0.08], [0.17, 0.84, 0.08]], armourGlass('Armoured windscreen', 60), [0, 0.3, -0.5]),
  ],
  weapons: [
    guns('mk108', '30 mm MK 108', 'autocannon', [[0, 0, 2.8]], MK108_M, 65, 650, 2.6),
    guns('mg131', '2 × 13 mm MG 131', 'mg', lr([0.17, 0.44, 1.5]), MG131_AP, 600, 1800, 2.6),
    drop('sc250', 'SC 250 bomb', 'bombs', [[0, -0.92, 0]], SC250, 1, { reloadS: 1, mrad: 5 }),
  ],
  massKg: 3362, wingArea: 16.05, wingSpan: 9.97,
  aero: { clAlpha: 4.6, clMax: 1.5, cd0: 0.0232, k: 0.066, machCrit: 0.74 },
  thrust: { dry: 16000, wet: 19000, prop: true }, rates: { rollDegS: 90, pitchDegS: 36, yawDegS: 11 },
  gLimit: [-4, 8], vne: 236, stallMs: 47.3, cornerMs: 134, engines: [[0, -0.02, 1.35]], cockpit: [0, 0.76, -0.38], gearHeight: 1.72, flares: 0,
  flaps: { steps: [[1, 10], [2, 20], [3, 40]], limits: [[10, 122], [20, 113], [40, 70]], lift: 0.45, drag: 0.065, runS: 8, yields: true },
};
