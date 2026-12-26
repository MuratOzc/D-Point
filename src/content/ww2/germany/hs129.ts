import type { AirDef } from '../../../core/types/vehicles.ts';
import { plate } from '../../blueprint.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines } from '../../air/lines.ts';
import { armour, armourGlass, crew, mod, mods, wings } from '../../air/parts.ts';
import { MG131_AP, drop, guns, lr } from '../../air/stores.ts';
import { MG151_20, MK103_HK, SC50 } from './stores.ts';

type Lines = AirLines & { hood: ReturnType<typeof body>; nacelle: ReturnType<typeof body>; pod: ReturnType<typeof body> };
export const HS129_LINES: Lines = {
  fuselage: body([
    [2.6, -0.16, 0.05, 0.04, 0.04, 2], [2.55, -0.16, 0.17, 0.12, 0.09, 1.9, 2.4], [2.38, -0.17, 0.32, 0.23, 0.17, 1.75, 2.6], [2.05, -0.19, 0.41, 0.36, 0.24, 1.65, 2.8], [1.5, -0.21, 0.46, 0.57, 0.29, 1.55, 3],
    [0.95, -0.22, 0.48, 0.76, 0.32, 1.5, 3], [0.17, -0.22, 0.485, 0.88, 0.33, 1.5, 3], [-1.7, -0.2, 0.47, 0.81, 0.345, 1.6, 2.8], [-3.1, -0.17, 0.445, 0.7, 0.355, 1.75, 2.5], [-4, -0.14, 0.41, 0.58, 0.355, 1.85, 2.3],
    [-4.9, -0.11, 0.35, 0.45, 0.35, 1.95, 2.1], [-5.6, -0.1, 0.26, 0.31, 0.31, 2], [-6.4, -0.12, 0.13, 0.15, 0.18, 2], [-6.95, -0.15, 0.03, 0.03, 0.03, 2],
  ]),
  hood: body([[1.52, 0.2, 0.3, 0.14, 0.1, 2.2], [1.32, 0.2, 0.345, 0.47, 0.1, 2.3], [1.16, 0.2, 0.36, 0.515, 0.1, 2.4], [0.5, 0.2, 0.365, 0.52, 0.1, 2.3], [0.14, 0.2, 0.36, 0.475, 0.1, 2]]),
  wing: wing([
    [0.42, -0.01, 0.83, 2.86, 0.17, 3], [1.9, 0.05, 0.77, 2.45, 0.165, 3], [2.8, 0.1, 0.72, 2.2, 0.16, 2.5], [6.7, 0.41, 0.45, 1.18, 0.12, 1], [7, 0.43, 0.3, 0.88, 0.1, 1], [7.1, 0.44, 0.02, 0.45, 0.08, 1],
  ]),
  tailplane: wing([[0.08, -0.1, -5.6, 1.15, 0.1, 0, 0], [2, -0.1, -5.86, 0.9, 0.09, 0, 0], [2.4, -0.1, -6.12, 0.46, 0.07, 0, 0]]),
  fin: fin([[0, 0.05, -5.05, 1.68, 0.1], [0, 1.3, -5.52, 1.02, 0.09], [0, 1.6, -5.68, 0.8, 0.08], [0, 1.74, -5.9, 0.45, 0.06]]),
  nacelle: body([
    [2.38, -0.1, 0.24, 0.2, 0.24, 2], [2.26, -0.11, 0.28, 0.27, 0.27, 2, 2.1], [2.14, -0.17, 0.33, 0.35, 0.44, 2, 2.4], [1.98, -0.24, 0.35, 0.44, 0.43, 2, 2.6], [1.5, -0.27, 0.365, 0.49, 0.43, 2, 2.7],
    [0.97, -0.29, 0.375, 0.52, 0.45, 2.1, 2.7], [0.4, -0.32, 0.375, 0.5, 0.5, 2.1, 2.5], [-0.3, -0.38, 0.35, 0.4, 0.47, 2, 2.4], [-0.95, -0.4, 0.27, 0.2, 0.32, 2, 2.3], [-1.38, -0.43, 0.1, 0.07, 0.14, 2],
  ], 1.9),
  pod: body([[1.5, -0.7, 0.05, 0.05, 0.05, 2], [1.36, -0.69, 0.13, 0.13, 0.13, 2.2], [1, -0.68, 0.2, 0.18, 0.2, 2.6], [0, -0.68, 0.23, 0.18, 0.22, 2.8], [-1.1, -0.65, 0.2, 0.16, 0.18, 2.6], [-1.9, -0.58, 0.05, 0.05, 0.06, 2]]),
};

const SKIN = { mm: 1.5, name: 'Fuselage skin' };
export const hs129: AirDef = {
  kind: 'air', id: 'hs129', era: 'ww2', cls: 'attacker', name: 'Henschel Hs 129 B-2', short: 'Hs 129B', nation: 'Germany', cost: 500, storesCost: 30,
  blurb: 'A steel box with wings: one pilot behind 75 mm of glass, two small engines and a 30 mm anti-tank gun slung under the hull. Built for one job, breaking tanks from behind.',
  tips: [
    'Dive on the engine deck or the rear of a tank. The tungsten core goes through 80 mm at 300 m, but not through a sloped front.',
    'Fire in short bursts from under 500 m. There are only 100 rounds for the big gun.',
    'She has little power to spare. Keep your speed in the turn after the pass and leave low.',
    'Nobody watches your back. If a fighter comes, turn hard and lead it over your own flak.',
  ],
  dims: [14.2, 3.25, 9.75], paint: { base: 0x4a5643, camo: [0x3b4634, 0x8f9fa3] },
  crew: [crew('pilot', 'Pilot', [0, 0.12, 0.62], [0.46, 0.95, 0.6])],
  modules: [
    ...mods('engine', 'engine', 'Gnome-Rhône 14M engine', [1.9, -0.14, 1.72], [0.62, 0.68, 0.85], 62),
    ...mods('radiator', 'radiator', 'oil cooler', [1.9, -0.56, 1.75], [0.42, 0.2, 0.4], 26),
    mod('fuel_main', 'fuel', 'Fuselage tank', [0, -0.02, -0.55], [0.7, 0.62, 0.85], 45),
    ...mods('fuel', 'fuel', 'wing tank', [1.1, -0.06, -0.2], [0.75, 0.28, 0.95], 38),
    ...wings([4.5, 0.18, -0.35], [5, 0.3, 1.9], 105),
    mod('tail', 'tail', 'Tail', [0, 0.65, -6.1], [4.6, 1.75, 1.6], 75),
    mod('controls', 'controls', 'Control rods', [0, 0.15, -3.6], [0.2, 0.2, 3.2], 35),
    mod('ammo', 'ammo', 'Gun ammunition', [0, -0.1, -1.5], [0.6, 0.45, 0.6], 40, { rounds: 100, order: 0 }),
    ...mods('gear', 'gear', 'main gear', [1.9, -0.6, 0.2], [0.5, 0.4, 1.1], 35),
  ],
  plates: [
    ...bodyShell('fus', HS129_LINES.fuselage, [2.55, 2.05, 1.5, 0.17, -1.7, -3.1, -4.9, -6.9], (bay, k) => {
      if (bay > 2) return SKIN;
      if (k >= 4 && k <= 6) return armour('Tub floor armour', 12);
      if (k === 1) return bay === 2 ? null : armour('Nose top armour', 6);
      return armour('Tub side armour', 6);
    }, 8, { front: armour('Nose armour', 12), rear: { mm: 1.5, name: 'Tail cone' } }),
    ...bodyShell('hood', HS129_LINES.hood, [1.16, 0.5, 0.14], (_, k) => (k > 2 ? null : k === 1 ? armour('Cockpit roof', 5) : armour('Cockpit side armour', 6))),
    ...pair(bodyShell('nac', HS129_LINES.nacelle, [2.3, 1.98, 0.97, -0.3, -1.3], (bay, k) => (bay < 2 && k >= 4 && k <= 6 ? armour('Left engine armour', 5) : { mm: 1.5, name: 'Left engine cowling' }), 8, { front: { mm: 1.5, name: 'Left engine cowling' } })),
    ...pair(wingShell('wing', HS129_LINES.wing.slice(0, 5), { mm: 1.8, name: 'Left wing skin' })),
    ...pair(wingShell('stab', HS129_LINES.tailplane, { mm: 1.2, name: 'Left tailplane' })),
    ...wingShell('fin', HS129_LINES.fin, { mm: 1.5, name: 'Fin' }),
    ...bodyShell('pod', HS129_LINES.pod, [1.36, 0, -1.8], { mm: 1.2, name: 'Gun fairing' }, 6, { front: { mm: 1.2, name: 'Gun fairing' } }),
    plate('pilot_back', 'hull', [[0.44, -0.42, 0.22], [-0.44, -0.42, 0.22], [-0.2, 0.68, 0.18], [0.2, 0.68, 0.18]], armour('Pilot back armour', 12), [0, 0.2, 0.8]),
    plate('windscreen', 'hull', [[0.3, 0.3, 1.5], [-0.3, 0.3, 1.5], [-0.21, 0.69, 1.2], [0.21, 0.69, 1.2]], armourGlass('Armoured windscreen', 75), [0, 0.3, 0.4]),
  ],
  weapons: [
    guns('mk103', '30 mm MK 103', 'autocannon', [[0, -0.66, 3.05]], MK103_HK, 100, 400, 1.7),
    guns('mg151', '2 × 20 mm MG 151/20', 'autocannon', lr([0.4, 0.12, 2]), MG151_20, 250, 1400, 2.4),
    guns('mg131', '2 × 13 mm MG 131', 'mg', lr([0.5, -0.18, 1.95]), MG131_AP, 500, 1800, 2.6),
    drop('sc50', 'SC 50 bombs', 'bombs', lr([3.35, -0.42, -0.1]), SC50, 2, { reloadS: 0.5, salvos: [1, 2], mrad: 6 }),
  ],
  massKg: 5100, wingArea: 29, wingSpan: 14.2,
  aero: { clAlpha: 4.9, clMax: 1.5, cd0: 0.031, k: 0.05, machCrit: 0.66 },
  thrust: { dry: 16800, wet: 18600, prop: true }, rates: { rollDegS: 62, pitchDegS: 32, yawDegS: 12 },
  gLimit: [-3, 6], vne: 180, stallMs: 43.3, cornerMs: 109, engines: [[1.9, -0.1, 1.72], [-1.9, -0.1, 1.72]], cockpit: [0, 0.5, 0.78], gearHeight: 2.05, flares: 0, tailwheel: true,
  flaps: { steps: [[2, 15], [3, 40]], limits: [[15, 89], [40, 64]], lift: 0.5, drag: 0.08, runS: 6 },
};
