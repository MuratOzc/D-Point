import type { AirDef } from '../../../core/types/vehicles.ts';
import { plate } from '../../blueprint.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines } from '../../air/lines.ts';
import { armour, armourGlass, crew, mod, mods, wings } from '../../air/parts.ts';
import { MG131_AP, drop, guns, lr } from '../../air/stores.ts';
import { hullShell } from './hs129hull.ts';
import { MG151_20, MK103_HK, SC50 } from './stores.ts';

type Lines = AirLines & { nacelle: ReturnType<typeof body>; pod: ReturnType<typeof body> };
export const HS129_LINES: Lines = {
  fuselage: body([
    [2.5, -0.385, 0.02, 0.02, 0.02, 2], [2.4, -0.38, 0.215, 0.2, 0.092, 1.9, 2.2], [2.25, -0.375, 0.34, 0.33, 0.14, 1.7, 2.4], [2, -0.365, 0.45, 0.47, 0.18, 1.6, 2.6], [1.75, -0.36, 0.5, 0.6, 0.2, 1.5, 2.9], [1.46, -0.37, 0.512, 0.74, 0.198, 1.45, 3.1],
    [1.32, -0.385, 0.515, 1.1, 0.185, 1.3, 3.2], [0.17, -0.42, 0.517, 1.14, 0.15, 1.3, 3.5], [-2.4, -0.47, 0.513, 1.16, 0.102, 1.3, 3.6], [-3.57, -0.37, 0.472, 0.98, 0.152, 1.4, 2.8], [-4.75, -0.17, 0.387, 0.685, 0.27, 1.65, 2.2],
    [-5.43, -0.09, 0.32, 0.54, 0.272, 1.8, 2], [-6.3, 0, 0.21, 0.31, 0.25, 1.8, 2], [-7, 0.015, 0.08, 0.175, 0.085, 1.8, 2], [-7.25, 0.01, 0.01, 0.01, 0.01, 2],
  ]),
  wing: wing([
    [0.5, -0.29, 0.745, 2.79, 0.18, 2], [1.9, -0.205, 0.74, 2.44, 0.172, 1.8], [3.4, -0.11, 0.735, 2.06, 0.162, 1.5], [6.7, 0.085, 0.715, 1.22, 0.118, 1],
    [6.85, 0.094, 0.69, 1.13, 0.113, 1], [6.97, 0.101, 0.6, 0.92, 0.108, 1], [7.05, 0.105, 0.43, 0.61, 0.11, 1], [7.09, 0.107, 0.27, 0.34, 0.12, 1], [7.1, 0.108, 0.15, 0.1, 0.12, 1],
  ]),
  tailplane: wing([[0.15, 0.01, -5.81, 1.19, 0.105, 0, 0], [2.05, 0.01, -6.13, 0.84, 0.095, 0, 0], [2.2, 0.01, -6.19, 0.76, 0.095, 0, 0], [2.31, 0.01, -6.28, 0.6, 0.095, 0, 0], [2.375, 0.01, -6.4, 0.4, 0.1, 0, 0], [2.4, 0.01, -6.52, 0.14, 0.1, 0, 0]]),
  fin: fin([
    [0, 0.15, -5.32, 1.66, 0.105], [0, 0.45, -5.43, 1.52, 0.105], [0, 1.45, -5.82, 1.03, 0.1], [0, 1.6, -5.89, 0.93, 0.098], [0, 1.72, -5.97, 0.79, 0.096],
    [0, 1.8, -6.06, 0.63, 0.096], [0, 1.855, -6.17, 0.43, 0.096], [0, 1.882, -6.26, 0.24, 0.1], [0, 1.89, -6.33, 0.08, 0.1],
  ]),
  nacelle: body([
    [1.84, -0.275, 0.44, 0.44, 0.44, 2], [1.79, -0.275, 0.467, 0.465, 0.467, 2], [1.66, -0.275, 0.49, 0.482, 0.492, 2], [1.4, -0.275, 0.507, 0.492, 0.52, 2], [0.86, -0.275, 0.505, 0.485, 0.57, 2], [0.8, -0.285, 0.47, 0.44, 0.585, 2, 2.1],
    [0.45, -0.3, 0.455, 0.37, 0.61, 2, 2.2], [0, -0.33, 0.44, 0.2, 0.61, 2, 2.3], [-0.5, -0.36, 0.41, 0.05, 0.54, 2, 2.3], [-0.95, -0.4, 0.35, 0.05, 0.4, 2, 2.2], [-1.25, -0.43, 0.28, 0.06, 0.34, 2, 2.1], [-1.42, -0.46, 0.18, 0.06, 0.25, 2], [-1.49, -0.5, 0.05, 0.04, 0.08, 2],
  ], 1.91),
  pod: body([[0.68, -0.6, 0.12, 0.05, 0.06, 2], [0.6, -0.58, 0.21, 0.05, 0.17, 2], [0.35, -0.56, 0.3, 0.05, 0.31, 2], [-0.1, -0.55, 0.335, 0.05, 0.42, 2], [-0.55, -0.55, 0.31, 0.05, 0.395, 2], [-0.9, -0.56, 0.22, 0.05, 0.27, 2], [-1.1, -0.57, 0.11, 0.05, 0.1, 2], [-1.17, -0.57, 0.03, 0.03, 0.03, 2]]),
};

const SKIN = { mm: 1.5, name: 'Fuselage skin' };
export const hs129: AirDef = {
  kind: 'air', id: 'hs129', era: 'ww2', cls: 'attacker', name: 'Henschel Hs 129 B-2', short: 'Hs 129B', nation: 'Germany', cost: 500,
  blurb: 'A steel box with wings: one pilot behind 75 mm of glass, two small engines and a 30 mm anti-tank gun slung under the hull. Built for one job, breaking tanks from behind.',
  tips: [
    'Dive on the engine deck or the rear of a tank. The tungsten core goes through 80 mm at 300 m, but not through a sloped front.',
    'Fire in short bursts from under 500 m. There are only 100 rounds for the big gun.',
    'She has little power to spare. Keep your speed in the turn after the pass and leave low.',
    'Nobody watches your back. If a fighter comes, turn hard and lead it over your own flak.',
  ],
  dims: [14.2, 3.25, 9.75], paint: { base: 0x4a5643, camo: [0x3b4634, 0x8f9fa3] },
  crew: [crew('pilot', 'Pilot', [0, 0.04, 0.89], [0.46, 0.95, 0.6])],
  modules: [
    ...mods('engine', 'engine', 'Gnome-Rhône 14M engine', [1.91, -0.275, 1.4], [0.8, 0.8, 0.75], 62),
    ...mods('radiator', 'radiator', 'oil cooler', [1.91, -0.82, 1.5], [0.36, 0.2, 0.55], 26),
    mod('fuel_main', 'fuel', 'Fuselage tank', [0, 0.1, -0.15], [0.64, 0.66, 0.85], 45),
    ...mods('fuel', 'fuel', 'wing tank', [1, -0.28, -0.2], [0.75, 0.28, 0.95], 38),
    ...wings([4.6, -0.02, -0.15], [5, 0.3, 1.7], 105),
    mod('tail', 'tail', 'Tail', [0, 0.9, -6.25], [4.6, 1.85, 1.6], 75),
    mod('controls', 'controls', 'Control rods', [0, 0.1, -3.9], [0.2, 0.2, 3.2], 35),
    mod('ammo', 'ammo', 'Gun ammunition', [0, -0.1, -1.2], [0.6, 0.45, 0.6], 40, { rounds: 100, order: 0 }),
    ...mods('gear', 'gear', 'main gear', [1.95, -0.66, -0.2], [0.5, 0.45, 1.3], 35),
  ],
  plates: [
    ...hullShell([2.47, 2.1, 1.46, 1.32, 0.5, -1.7, -3.1, -4.9, -7.15], (bay, part) => {
      if (bay > 3) return SKIN;
      if (part === 'floor') return armour('Tub floor armour', 12);
      if (part === 'roof') return bay === 2 ? null : bay === 3 ? armour('Cockpit roof', 5) : armour('Nose top armour', 6);
      return bay < 2 ? armour('Tub side armour', 6) : armour('Cockpit side armour', 6);
    }, armour('Nose armour', 12), { mm: 1.5, name: 'Tail cone' }),
    ...pair(bodyShell('nac', HS129_LINES.nacelle, [1.8, 1.4, 0.86, 0, -1.3], (bay, k) => (bay < 2 && k >= 4 && k <= 6 ? armour('Left engine armour', 5) : { mm: 1.5, name: 'Left engine cowling' }), 8, { front: { mm: 1.5, name: 'Left engine cowling' } })),
    ...pair(wingShell('wing', HS129_LINES.wing.slice(0, 7), { mm: 1.8, name: 'Left wing skin' })),
    ...pair(wingShell('stab', HS129_LINES.tailplane.slice(0, 5), { mm: 1.2, name: 'Left tailplane' })),
    ...wingShell('fin', HS129_LINES.fin.slice(0, 7), { mm: 1.5, name: 'Fin' }),
    ...bodyShell('pod', HS129_LINES.pod, [0.6, -0.1, -1.05], { mm: 1.2, name: 'Gun fairing' }, 6, { front: { mm: 1.2, name: 'Gun fairing' } }),
    plate('pilot_back', 'hull', [[0.44, -0.5, 0.58], [-0.44, -0.5, 0.58], [-0.17, 0.64, 0.5], [0.17, 0.64, 0.5]], armour('Pilot back armour', 12), [0, 0.1, 1.1]),
    plate('windscreen', 'hull', [[0.26, 0.335, 1.46], [-0.26, 0.335, 1.46], [-0.165, 0.675, 1.32], [0.165, 0.675, 1.32]], armourGlass('Armoured windscreen', 75), [0, 0.3, 0.7]),
  ],
  weapons: [
    guns('mk103', '30 mm MK 103', 'autocannon', [[0, -0.74, 1.72]], MK103_HK, 100, 400, 1.7),
    guns('mg151', '2 × 20 mm MG 151/20', 'autocannon', lr([0.345, 0.03, 1.16]), MG151_20, 250, 1400, 2.4),
    guns('mg131', '2 × 13 mm MG 131', 'mg', lr([0.435, -0.27, 1.28]), MG131_AP, 500, 1800, 2.6),
    drop('sc50', 'SC 50 bombs', 'bombs', lr([3.9, -0.45, 0.05]), SC50, 2, { reloadS: 0.5, salvos: [1, 2], mrad: 6 }),
  ],
  massKg: 5100, wingArea: 29, wingSpan: 14.2,
  aero: { clAlpha: 4.9, clMax: 1.5, cd0: 0.031, k: 0.05, machCrit: 0.66 },
  thrust: { dry: 16800, wet: 18600, prop: true }, rates: { rollDegS: 62, pitchDegS: 32, yawDegS: 12 },
  gLimit: [-3, 6], vne: 180, stallMs: 43.3, cornerMs: 109, engines: [[1.91, -0.275, 1.4], [-1.91, -0.275, 1.4]], cockpit: [0, 0.42, 1.02], gearHeight: 2.07, flares: 0, tailwheel: true,
  flaps: { steps: [[2, 15], [3, 40]], limits: [[15, 89], [40, 64]], lift: 0.5, drag: 0.08, runS: 6 },
};
