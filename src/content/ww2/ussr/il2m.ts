import type { AirDef } from '../../../core/types/vehicles.ts';
import { plate } from '../../blueprint.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines } from '../../air/lines.ts';
import { armour, armourGlass, crew, mod, mods, wings } from '../../air/parts.ts';
import { FAB100, PTAB, RS132, SHKAS_B32, UB_B32, VYA_API, drop, guns, lr } from '../../air/stores.ts';

export const IL2_LINES: AirLines & { pod: ReturnType<typeof body> } = {
  fuselage: body([
    [2.93, 0, 0.39, 0.355, 0.44, 2], [2.7, 0, 0.435, 0.41, 0.485, 2.1], [2.43, 0, 0.465, 0.455, 0.55, 2.3, 2.1], [2, 0, 0.485, 0.51, 0.655, 2.5, 2], [1.45, 0.02, 0.495, 0.56, 0.755, 2.7, 2],
    [1, 0.04, 0.5, 0.59, 0.81, 2.8, 2], [0.5, 0.05, 0.5, 0.63, 0.82, 2.8, 2], [0.06, 0.05, 0.5, 0.665, 0.8, 2.8, 2], [-0.2, 0.05, 0.5, 0.56, 0.79, 3, 2.1], [-0.44, 0.05, 0.5, 0.48, 0.78, 3.2, 2.1],
    [-1.1, 0.05, 0.5, 0.45, 0.78, 3.4, 2.1], [-2.65, 0.05, 0.5, 0.45, 0.78, 3.4, 2.1], [-3.4, 0.05, 0.495, 0.42, 0.74, 3, 2.1], [-4.2, 0.04, 0.48, 0.395, 0.675, 2.6, 2.1], [-5.1, 0.02, 0.435, 0.38, 0.565, 2.3, 2.1],
    [-6, 0.01, 0.325, 0.365, 0.43, 2], [-6.8, 0, 0.22, 0.36, 0.33, 2], [-7.25, 0.01, 0.15, 0.345, 0.28, 2], [-7.45, 0.02, 0.12, 0.335, 0.13, 2], [-7.76, 0.03, 0.08, 0.31, 0.06, 2], [-7.92, 0.01, 0.045, 0.13, 0.03, 2], [-8.06, 0, 0.015, 0.02, 0.02, 2],
  ]),
  wing: wing([
    [0.5, -0.36, 1.19, 3.92, 0.155, 2, 0.032], [0.62, -0.358, 1.185, 3.68, 0.148, 2.1, 0.034], [0.78, -0.356, 1.18, 3.57, 0.142, 2.2, 0.035], [1, -0.354, 1.165, 3.48, 0.142, 2.2, 0.035], [2.1, -0.33, 1.085, 3.15, 0.145, 2.2, 0.035], [3, -0.29, 0.87, 2.86, 0.143, 2, 0.034],
    [5, -0.19, 0.385, 2.24, 0.136, 1.4, 0.03], [6.55, -0.115, 0.01, 1.56, 0.13, 1, 0.028],
    [6.88, -0.1, -0.09, 1.34, 0.125, 0.9, 0.025], [7.08, -0.09, -0.2, 1.04, 0.12, 0.7, 0.02], [7.22, -0.083, -0.34, 0.73, 0.11, 0.5, 0.01], [7.295, -0.08, -0.48, 0.43, 0.1, 0.2, 0], [7.32, -0.08, -0.6, 0.16, 0.1, 0, 0],
  ]),
  tailplane: wing([
    [0.3, -0.02, -5.1, 2.78, 0.085, -1, 0], [0.5, -0.02, -5.3, 2.49, 0.088, -1, 0], [0.7, -0.02, -5.42, 2.31, 0.088, -1, 0], [2, -0.02, -6.13, 1.29, 0.09, -1, 0], [2.2, -0.02, -6.26, 1.08, 0.088, -1, 0], [2.36, -0.02, -6.42, 0.8, 0.085, -1, 0], [2.455, -0.02, -6.59, 0.48, 0.08, -1, 0], [2.485, -0.02, -6.74, 0.18, 0.08, -1, 0],
  ]),
  fin: fin([
    [0, 0.34, -5.32, 2.46, 0.07], [0, 0.48, -5.5, 2.24, 0.074], [0, 1, -5.91, 1.72, 0.078], [0, 1.4, -6.2, 1.33, 0.08], [0, 1.58, -6.34, 1.11, 0.08], [0, 1.72, -6.47, 0.85, 0.08], [0, 1.81, -6.59, 0.58, 0.08], [0, 1.86, -6.74, 0.27, 0.08],
  ]),
  pod: body([
    [1.31, -0.5, 0.05, 0.05, 0.05, 2], [1.26, -0.5, 0.16, 0.13, 0.13, 2], [1.12, -0.5, 0.265, 0.21, 0.24, 2.2], [0.83, -0.5, 0.335, 0.25, 0.37, 2.4, 2.6], [0.4, -0.5, 0.345, 0.25, 0.43, 2.4, 2.8], [0, -0.5, 0.34, 0.2, 0.43, 2.4, 2.8],
    [-0.45, -0.5, 0.325, 0.16, 0.345, 2.4, 2.6], [-0.9, -0.5, 0.25, 0.1, 0.21, 2.2], [-1.25, -0.5, 0.14, 0.06, 0.1, 2], [-1.47, -0.5, 0.03, 0.03, 0.03, 2],
  ], 1.73),
};

export const il2m: AirDef = {
  kind: 'air', id: 'il2m', era: 'ww2', cls: 'attacker', name: 'Il-2M Type 3', short: 'Il-2M3', nation: 'USSR', cost: 560,
  blurb: 'A flying armoured hull: engine, crew and fuel sit inside a load-bearing steel tub. Slow, stubborn and built to work at treetop height with a gunner watching the rear.',
  tips: [
    'Spill the PTAB cassettes over the engine decks of a tank column from under 200 m.',
    'Machine-gun fire mostly bounces off the tub. Fear 20 mm and larger.',
    'If a fighter sits behind you, fly straight for a moment and let your gunner work.',
  ],
  dims: [14.64, 4.2, 11.65], paint: { base: 0x5a6442, camo: [0x3b4238, 0x7a6b4e] },
  crew: [crew('pilot', 'Pilot', [0, 0.4, -0.7]), crew('tailgunner', 'Rear gunner', [0, 0.35, -1.85])],
  modules: [
    mod('engine', 'engine', 'AM-38F engine', [0, 0, 2.05], [0.75, 0.85, 1.9], 85),
    mod('radiator', 'radiator', 'Water radiator', [0, -0.2, 0.55], [0.8, 0.4, 0.3], 35),
    mod('fuel_main', 'fuel', 'Main tank', [0, -0.35, -1.3], [0.85, 0.5, 0.6], 45),
    mod('fuel_low', 'fuel', 'Lower tank', [0, -0.48, -0.55], [0.7, 0.25, 0.9], 45),
    ...wings([4.5, -0.27, -0.6], [5.2, 0.32, 2.3], 115),
    mod('tail', 'tail', 'Tail', [0, 0.8, -6.75], [4.5, 1.8, 1.8], 80),
    mod('controls', 'controls', 'Control cables', [0, 0, -4.4], [0.2, 0.2, 3], 35),
    mod('ammo', 'ammo', 'Bomb cells', [0, -0.42, -0.1], [2.6, 0.25, 0.8], 45, { rounds: 96, order: 0 }),
    ...mods('gear', 'gear', 'gear pod', [1.73, -0.68, 0.1], [0.55, 0.55, 1.6], 35),
  ],
  plates: [
    ...bodyShell('fus', IL2_LINES.fuselage, [2.93, 2.3, 1.45, 0.75, -0.9, -2.65, -3.9, -5.4, -7.9], (bay, k) => {
      if (bay > 4) return { mm: 3, name: 'Wooden rear fuselage' };
      if (k === 1) return bay < 3 ? armour('Cowling top armour', 4) : { mm: 2, name: 'Cockpit sill' };
      if (k >= 4 && k <= 6) return armour('Tub floor armour', bay < 3 ? 6 : 5);
      return armour(bay < 3 ? 'Engine side armour' : 'Cockpit side armour', bay < 3 ? 5 : 6);
    }, 8, { front: armour('Nose ring armour', 6), rear: { mm: 2, name: 'Tail cone' } }),
    ...pair(wingShell('wing', [0, 4, 5, 6, 7, 9].map((i) => IL2_LINES.wing[i]), { mm: 2, name: 'Left wing skin' })),
    ...pair(bodyShell('pod', IL2_LINES.pod, [1.12, 0.2, -1.25], { mm: 1.2, name: 'Left gear fairing' }, 6, { front: { mm: 1.2, name: 'Left gear fairing' } })),
    ...pair(wingShell('stab', [0, 2, 3, 5].map((i) => IL2_LINES.tailplane[i]), { mm: 1.5, name: 'Left tailplane' })),
    ...wingShell('fin', [0, 2, 3, 5].map((i) => IL2_LINES.fin[i]), { mm: 2, name: 'Fin' }),
    plate('firewall', 'hull', [[0.45, -0.6, 0.75], [-0.45, -0.6, 0.75], [-0.45, 0.5, 0.75], [0.45, 0.5, 0.75]], armour('Firewall', 5), [0, 0, 0]),
    plate('pilot_back', 'hull', [[0.44, -0.1, -1.04], [-0.44, -0.1, -1.04], [-0.3, 0.98, -1.08], [0.3, 0.98, -1.08]], armour('Pilot back armour', 12), [0, 0.3, -0.4]),
    plate('gunner_back', 'hull', [[0.36, -0.5, -2.6], [-0.36, -0.5, -2.6], [-0.46, 0.44, -2.6], [0.46, 0.44, -2.6]], armour('Gunner screen', 6), [0, 0, -1.6]),
    plate('windscreen', 'hull', [[0.22, 0.7, 0.02], [-0.22, 0.7, 0.02], [-0.2, 1.05, -0.21], [0.2, 1.05, -0.21]], armourGlass('Armoured windscreen', 64), [0, 0.3, -0.8]),
  ],
  weapons: [
    guns('vya', '2 × 23 mm VYa', 'autocannon', lr([2.74, -0.32, 1.58]), VYA_API, 300, 1200, 2.2),
    guns('shkas', '2 × 7.62 mm ShKAS', 'mg', lr([2.35, -0.31, 1.1]), SHKAS_B32, 1500, 3600, 3),
    drop('ptab', 'PTAB cassettes', 'bombs', lr([0.7, -0.62, 0.25], [1.14, -0.6, 0.25], [0.7, -0.62, -0.35], [1.14, -0.6, -0.35]), PTAB, 192, { reloadS: 2.5, salvo: 48, salvos: [48, 96, 192], salvoGapS: 0.0105, mrad: 15 }),
    drop('rs132', 'RS-132 rockets', 'rockets', lr([3.32, -0.61, 0.45], [3.64, -0.59, 0.4]), RS132, 4, { reloadS: 0.4, salvo: 2, salvos: [1, 2, 4], salvoGapS: 0.06, mrad: 9 }),
    drop('fab100', 'FAB-100 bombs', 'bombs', [[0.92, -0.8, 0.05], [-0.92, -0.8, 0.05]], FAB100, 2, { reloadS: 0.5, salvos: [1, 2], mrad: 6 }),
  ],
  massKg: 6200, wingArea: 38.5, wingSpan: 14.6,
  aero: { clAlpha: 4.4, clMax: 1.45, cd0: 0.0295, k: 0.07, machCrit: 0.66 },
  thrust: { dry: 18200, wet: 20000, prop: true }, rates: { rollDegS: 62, pitchDegS: 30, yawDegS: 11 },
  gLimit: [-3, 6.5], vne: 174, stallMs: 42.2, cornerMs: 108, engines: [[0, 0, 2.05]], cockpit: [0, 0.88, -0.66], gearHeight: 2.05, flares: 0,
  flaps: { steps: [[2, 17], [3, 45]], limits: [[0, 95], [17, 80], [45, 61]], lift: 0.5, drag: 0.085, runS: 4, yields: true },
  turrets: [{ pivot: [0, 0.68, -2.3], dir: [0, 0.2, -0.98], arcDeg: 35, rpm: 850, shell: UB_B32, rangeM: 300 }],
};
