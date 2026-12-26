import type { AirDef } from '../../../core/types/vehicles.ts';
import { plate } from '../../blueprint.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines } from '../../air/lines.ts';
import { armour, armourGlass, crew, mod, mods, wings } from '../../air/parts.ts';
import { FAB100, PTAB, RS132, SHKAS_B32, UB_B32, VYA_API, drop, guns, lr } from '../../air/stores.ts';

export const IL2_LINES: AirLines & { pod: ReturnType<typeof body> } = {
  fuselage: body([
    [3.22, 0, 0.4, 0.4, 0.44, 2.05], [2.95, 0, 0.47, 0.47, 0.53, 2.2, 2.3], [2.4, -0.02, 0.51, 0.53, 0.62, 2.4, 2.5], [1.5, -0.03, 0.53, 0.58, 0.68, 2.5, 2.6],
    [0.6, -0.03, 0.54, 0.62, 0.7, 2.5, 2.7], [-0.6, -0.02, 0.54, 0.6, 0.7, 2.6, 2.8], [-1.9, 0, 0.52, 0.58, 0.66, 2.5, 2.6], [-3.4, 0.06, 0.41, 0.48, 0.55, 2.2, 2.3],
    [-5.2, 0.14, 0.25, 0.34, 0.37, 2.1], [-6.8, 0.2, 0.11, 0.22, 0.2, 2], [-7.5, 0.24, 0.04, 0.16, 0.12, 2],
  ]),
  wing: wing([
    [0.3, -0.52, 1.08, 3.3, 0.15, 1], [1.95, -0.52, 1.02, 3.18, 0.15, 1], [4.6, -0.29, 0.4, 2.42, 0.13, 0], [6.85, -0.095, -0.15, 1.72, 0.11, -1], [7.2, -0.065, -0.36, 1.28, 0.1, -1], [7.32, -0.055, -0.66, 0.7, 0.08, -1],
  ]),
  tailplane: wing([[0.08, 0.42, -5.35, 1.55, 0.1, 0, 0], [2.05, 0.46, -5.78, 0.98, 0.09, 0, 0], [2.42, 0.47, -6.06, 0.55, 0.07, 0, 0]]),
  fin: fin([[0, 0.3, -5.45, 2.2, 0.1], [0, 1.3, -6, 1.62, 0.09], [0, 1.72, -6.28, 1.22, 0.08], [0, 1.86, -6.52, 0.8, 0.06]]),
  pod: body([[1.55, -0.78, 0.04, 0.05, 0.05], [1.4, -0.78, 0.2, 0.2, 0.2], [0.9, -0.78, 0.31, 0.3, 0.32], [0.1, -0.76, 0.33, 0.28, 0.33], [-0.9, -0.7, 0.24, 0.2, 0.24], [-1.6, -0.62, 0.06, 0.06, 0.06]], 1.72),
};

export const il2m: AirDef = {
  kind: 'air', id: 'il2m', era: 'ww2', cls: 'attacker', name: 'Il-2M Type 3', short: 'Il-2M3', nation: 'USSR', cost: 560, storesCost: 140,
  blurb: 'A flying armoured hull: engine, crew and fuel sit inside a load-bearing steel tub. Slow, stubborn and built to work at treetop height with a gunner watching the rear.',
  tips: [
    'Spill the PTAB cassettes over the engine decks of a tank column from under 200 m.',
    'Machine-gun fire mostly bounces off the tub. Fear 20 mm and larger.',
    'If a fighter sits behind you, fly straight for a moment and let your gunner work.',
  ],
  dims: [14.64, 4.2, 11.65], paint: { base: 0x5a6442, camo: [0x3b4238, 0x7a6b4e] },
  crew: [crew('pilot', 'Pilot', [0, 0.4, -0.28]), crew('tailgunner', 'Rear gunner', [0, 0.35, -1.45])],
  modules: [
    mod('engine', 'engine', 'AM-38F engine', [0, 0, 2.05], [0.75, 0.85, 1.9], 85),
    mod('radiator', 'radiator', 'Water radiator', [0, -0.35, 0.95], [0.8, 0.4, 0.3], 35),
    mod('fuel_main', 'fuel', 'Main tank', [0, -0.35, -0.75], [0.85, 0.5, 0.6], 45),
    mod('fuel_low', 'fuel', 'Lower tank', [0, -0.5, 0.05], [0.85, 0.25, 0.9], 45),
    ...wings([4.5, -0.3, -0.6], [5.2, 0.32, 2.3], 115),
    mod('tail', 'tail', 'Tail', [0, 0.75, -6.4], [4.4, 1.7, 1.7], 80),
    mod('controls', 'controls', 'Control cables', [0, 0, -4.1], [0.2, 0.2, 3], 35),
    mod('ammo', 'ammo', 'Bomb cells', [0, -0.55, -0.35], [2.6, 0.25, 0.8], 45, { rounds: 96, order: 0 }),
    ...mods('gear', 'gear', 'gear pod', [1.72, -0.8, 0.3], [0.55, 0.55, 1.6], 35),
  ],
  plates: [
    ...bodyShell('fus', IL2_LINES.fuselage, [3.22, 2.4, 1.5, 0.6, -0.6, -1.9, -3.4, -5.2, -7.5], (bay, k) => {
      if (bay > 4) return { mm: 3, name: 'Wooden rear fuselage' };
      if (k === 1) return bay < 3 ? armour('Cowling top armour', 4) : { mm: 2, name: 'Cockpit sill' };
      if (k >= 4 && k <= 6) return armour('Tub floor armour', bay < 3 ? 6 : 5);
      return armour(bay < 3 ? 'Engine side armour' : 'Cockpit side armour', bay < 3 ? 5 : 6);
    }, 8, { front: armour('Nose ring armour', 6), rear: { mm: 2, name: 'Tail cone' } }),
    ...pair(wingShell('wing', IL2_LINES.wing.slice(0, 5), { mm: 2, name: 'Left wing skin' })),
    ...pair(bodyShell('pod', IL2_LINES.pod, [1.4, 0.1, -1.3], { mm: 1.2, name: 'Left gear fairing' }, 6, { front: { mm: 1.2, name: 'Left gear fairing' } })),
    ...pair(wingShell('stab', IL2_LINES.tailplane, { mm: 1.5, name: 'Left tailplane' })),
    ...wingShell('fin', IL2_LINES.fin, { mm: 2, name: 'Fin' }),
    plate('firewall', 'hull', [[0.45, -0.6, 0.75], [-0.45, -0.6, 0.75], [-0.45, 0.5, 0.75], [0.45, 0.5, 0.75]], armour('Firewall', 5), [0, 0, 0]),
    plate('pilot_back', 'hull', [[0.42, -0.1, -0.62], [-0.42, -0.1, -0.62], [-0.3, 1, -0.68], [0.3, 1, -0.68]], armour('Pilot back armour', 12), [0, 0.3, 0]),
    plate('gunner_back', 'hull', [[0.46, -0.55, -2], [-0.46, -0.55, -2], [-0.44, 0.45, -2], [0.44, 0.45, -2]], armour('Gunner screen', 6), [0, 0, -1]),
    plate('windscreen', 'hull', [[0.24, 0.55, 0.62], [-0.24, 0.55, 0.62], [-0.2, 1, 0.24], [0.2, 1, 0.24]], armourGlass('Armoured windscreen', 64), [0, 0.3, -0.4]),
  ],
  weapons: [
    guns('vya', '2 × 23 mm VYa', 'autocannon', lr([2.62, -0.42, 1.75]), VYA_API, 300, 1200, 2.2),
    guns('shkas', '2 × 7.62 mm ShKAS', 'mg', lr([2.98, -0.38, 1.05]), SHKAS_B32, 1500, 3600, 3),
    drop('ptab', 'PTAB cassettes', 'bombs', lr([0.72, -0.8, 0.1], [1.12, -0.78, 0.1], [0.72, -0.8, -0.5], [1.12, -0.78, -0.5]), PTAB, 192, { reloadS: 2.5, salvo: 48, salvos: [48, 96, 192], salvoGapS: 0.0105, mrad: 15 }),
    drop('rs132', 'RS-132 rockets', 'rockets', lr([3.7, -0.62, 0.5], [4.25, -0.57, 0.4]), RS132, 4, { reloadS: 0.4, salvo: 2, salvos: [1, 2, 4], salvoGapS: 0.06, mrad: 9 }),
    drop('fab100', 'FAB-100 bombs', 'bombs', [[0.42, -0.98, -0.2], [-0.42, -0.98, -0.2]], FAB100, 2, { reloadS: 0.5, salvos: [1, 2], mrad: 6 }),
  ],
  massKg: 6200, wingArea: 38.5, wingSpan: 14.6,
  aero: { clAlpha: 4.4, clMax: 1.45, cd0: 0.0295, k: 0.07, machCrit: 0.66 },
  thrust: { dry: 18200, wet: 20000, prop: true }, rates: { rollDegS: 62, pitchDegS: 30, yawDegS: 11 },
  gLimit: [-3, 6.5], vne: 174, stallMs: 42.2, cornerMs: 108, engines: [[0, 0, 2.05]], cockpit: [0, 0.88, -0.24], gearHeight: 2.05, flares: 0,
  flaps: { steps: [[2, 17], [3, 45]], limits: [[0, 95], [17, 80], [45, 61]], lift: 0.5, drag: 0.085, runS: 4, yields: true },
  turrets: [{ pivot: [0, 0.78, -1.75], dir: [0, 0.2, -0.98], arcDeg: 35, rpm: 850, shell: UB_B32, rangeM: 300 }],
};
