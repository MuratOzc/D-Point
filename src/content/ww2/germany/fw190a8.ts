import type { AirDef } from '../../../core/types/vehicles.ts';
import { plate } from '../../blueprint.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines } from '../../air/lines.ts';
import { armour, armourGlass, crew, mod, mods, wings } from '../../air/parts.ts';
import { MG151_20 } from './stores.ts';
import { MG131_AP, SC250, drop, guns, lr } from '../../air/stores.ts';

export const FW190_LINES: AirLines = {
  fuselage: body([
    [1.77, 0, 0.45, 0.435, 0.445], [1.73, 0, 0.49, 0.48, 0.487], [1.65, 0, 0.54, 0.533, 0.54], [1.55, 0, 0.598, 0.583, 0.6], [1.45, 0, 0.623, 0.61, 0.632], [1.2, 0, 0.636, 0.638, 0.648],
    [0.56, 0, 0.628, 0.69, 0.656, 1.95, 2.1], [0, 0, 0.606, 0.738, 0.63, 1.85, 2.2], [-0.6, 0, 0.565, 0.757, 0.607, 1.8, 2.3], [-1.2, 0, 0.53, 0.76, 0.58, 1.75, 2.3], [-1.8, 0, 0.475, 0.77, 0.547, 1.7, 2.25],
    [-2.4, 0, 0.412, 0.755, 0.512, 1.7, 2.2], [-3, 0, 0.355, 0.685, 0.472, 1.7, 2.1], [-3.6, 0, 0.297, 0.59, 0.428, 1.75, 2.05], [-4.4, 0.02, 0.22, 0.47, 0.38, 1.85, 2], [-5.2, 0.05, 0.13, 0.37, 0.33, 2], [-5.52, 0.06, 0.096, 0.32, 0.305, 2], [-5.68, 0.07, 0.08, 0.29, 0.215, 2], [-6.02, 0.08, 0.045, 0.24, 0.22, 2],
  ]),
  wing: wing([
    [0.5, -0.345, 0.76, 2.44, 0.155, 2], [1.02, -0.292, 0.523, 2.14, 0.155, 2], [2.45, -0.163, 0.38, 1.832, 0.14, 1.2], [4.8, 0.062, 0.15, 1.33, 0.1, 0], [5.08, 0.086, 0.09, 1.1, 0.095, 0], [5.25, 0.1, -0.16, 0.5, 0.08, 0],
  ]),
  tailplane: wing([[0.08, 0.272, -5.065, 0.9, 0.1, 0, 0], [1.6, 0.3, -5.19, 0.777, 0.09, 0, 0], [1.87, 0.305, -5.4, 0.36, 0.07, 0, 0]]),
  fin: fin([[0, -0.15, -5.96, 0.12, 0.2], [0, -0.125, -5.72, 0.52, 0.12], [0, -0.05, -5.5, 0.92, 0.1], [0, 0.1, -5.12, 1.43, 0.09], [0, 0.3, -4.95, 1.64, 0.085], [0, 0.5, -4.9, 1.655, 0.08], [0, 0.6, -5.03, 1.5, 0.08], [0, 0.7, -5.13, 1.395, 0.08], [0, 0.9, -5.295, 1.195, 0.08], [0, 1.16, -5.49, 0.945, 0.08], [0, 1.3, -5.585, 0.795, 0.08], [0, 1.41, -5.69, 0.585, 0.08], [0, 1.47, -5.8, 0.33, 0.08], [0, 1.49, -5.89, 0.12, 0.1]]),
};

export const fw190a8: AirDef = {
  kind: 'air', id: 'fw190a8', era: 'ww2', cls: 'fighter', name: 'Fw 190 A-8', short: 'Fw 190A', nation: 'Germany', cost: 500,
  blurb: 'A heavy, armoured radial-engined fighter with four 20 mm cannon. No other propeller fighter here rolls faster or fires a heavier burst, but it is a poor climber and bleeds speed in every long turn.',
  tips: [
    'Roll is your best defence: flick over, pull, and roll back before the other has followed.',
    'One second of all four cannon ends most fights. Fire inside 300 m, on a crossing target if you must.',
    'Do not circle with any other fighter. Dive away early, the airframe takes more speed than theirs.',
  ],
  dims: [10.51, 3.95, 8.95], paint: { base: 0x6f7679, camo: [0x55595c, 0x7d8588] },
  crew: [crew('pilot', 'Pilot', [0, 0.35, -1.52])],
  modules: [
    mod('engine', 'engine', 'BMW 801 D-2 engine', [0, 0, 1.02], [1.08, 1.08, 1.1], 96),
    mod('oil', 'radiator', 'Oil cooler ring', [0, 0, 1.64], [0.98, 0.98, 0.14], 34, { shape: 'cylZ' }),
    mod('fuel_front', 'fuel', 'Forward tank', [0, -0.33, -0.85], [0.8, 0.36, 0.7], 40),
    mod('fuel_aft', 'fuel', 'Rear tank', [0, -0.3, -1.75], [0.7, 0.36, 0.75], 40),
    ...wings([3, -0.13, -0.45], [4, 0.24, 1.6], 80),
    mod('tail', 'tail', 'Tail', [0, 0.6, -5.5], [3.6, 1.6, 1.2], 58),
    mod('controls', 'controls', 'Control rods', [0, 0.05, -3.6], [0.2, 0.2, 2.4], 35),
    ...mods('gear', 'gear', 'main gear', [1.4, -0.33, 0.17], [1.5, 0.2, 0.5], 32),
  ],
  plates: [
    ...bodyShell('fus', FW190_LINES.fuselage, [1.77, 1.45, 0.56, -0.6, -1.2, -2.4, -4.2, -6.02], (bay) => (bay === 0 ? { mm: 6, mat: 'rha', name: 'Armoured cowling ring' } : { mm: bay < 3 ? 1.6 : 1.2, name: bay < 3 ? 'Engine cowling' : 'Fuselage skin' }), 8, { front: { mm: 1, name: 'Cooling fan' } }),
    ...pair(wingShell('wing', FW190_LINES.wing.slice(0, 5), { mm: 1.6, name: 'Left wing skin' })),
    ...pair(wingShell('stab', FW190_LINES.tailplane, { mm: 1, name: 'Left tailplane' })),
    ...wingShell('fin', FW190_LINES.fin, { mm: 1.2, name: 'Fin' }),
    plate('seat_back', 'hull', [[0.28, -0.05, -1.86], [-0.28, -0.05, -1.86], [-0.27, 0.62, -1.96], [0.27, 0.62, -1.96]], armour('Seat armour', 8), [0, 0.3, -1.4]),
    plate('head_plate', 'hull', [[0.2, 0.62, -1.96], [-0.2, 0.62, -1.96], [-0.12, 0.87, -2], [0.12, 0.87, -2]], armour('Head armour', 12), [0, 0.7, -1.4]),
    plate('windscreen', 'hull', [[0.15, 0.737, -0.705], [-0.15, 0.737, -0.705], [-0.155, 0.97, -1.13], [0.155, 0.97, -1.13]], armourGlass('Armoured windscreen', 50), [0, 0.5, -1.6]),
  ],
  weapons: [
    guns('mg151', '4 × 20 mm MG 151/20', 'autocannon', lr([0.94, -0.36, 0.89], [2.37, -0.228, 0.88]), MG151_20, 780, 2700, 2.6),
    guns('mg131', '2 × 13 mm MG 131', 'mg', lr([0.115, 0.69, 0.66]), MG131_AP, 950, 1800, 2.6),
    drop('sc250', 'SC 250 bomb', 'bombs', [[0, -1.02, -0.2]], SC250, 1, { reloadS: 1, mrad: 5 }),
  ],
  massKg: 4300, wingArea: 18.3, wingSpan: 10.51,
  aero: { clAlpha: 4.6, clMax: 1.52, cd0: 0.0252, k: 0.062, machCrit: 0.76 },
  thrust: { dry: 16400, wet: 18900, prop: true }, rates: { rollDegS: 158, pitchDegS: 37, yawDegS: 11 },
  gLimit: [-4, 8.5], vne: 242, stallMs: 50.8, cornerMs: 142, engines: [[0, 0, 1.02]], cockpit: [0, 0.78, -1.5], gearHeight: 1.88, flares: 0,
  flaps: { steps: [[2, 13], [3, 58]], limits: [[13, 139], [58, 83]], lift: 0.45, drag: 0.075, runS: 6 },
};
