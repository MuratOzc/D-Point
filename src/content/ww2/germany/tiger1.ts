import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate, ringPlates } from '../../blueprint.ts';
import { cannon, HL39_88, mg34, PZGR39_88, PZGR40_88, SPRGR_88 } from '../rounds.ts';
import { barrel, bent, both, crew, loftPlates, mod, panel, ringDeck, ringOf, sideName, strips, tracks, turretBase, wall, type Section } from '../shape.ts';

const PIVOT: V3 = [0, 1.76, 0.12], GUN: V3 = [0, 0.4, 0.92], RING = 0.92, MUZZLE = 4.25;
const PLAN: Section['pts'] = [[0.92, 1.02], [1.01, 0.62], [1.06, 0.12], [1.04, -0.36], [0.93, -0.78], [0.66, -1.1], [0.26, -1.25]];
export const TIGER_TURRET: Section[] = [
  { y: 0.03, pts: PLAN },
  { y: [0.76, 0.81, 0.84, 0.84, 0.84, 0.84, 0.84], pts: PLAN },
];
export const TIGER_MANTLET: [number, number][] = [[-0.34, 0.16], [-0.34, 0.27], [-0.25, 0.36], [0.25, 0.36], [0.34, 0.27], [0.34, 0.16]];
const h = 7, rings = TIGER_TURRET.map(ringOf), IN: V3 = [0, 0.4, 0], W = 1.56, L = 0.96;

const plates = [
  ...panel("Driver's plate", 'hull', 'x', { y: 1.24, o: 2.42, lo: -W, hi: W }, { y: 1.76, o: 2.338, lo: -W, hi: W }, { mm: 100 }, [
    { id: 'visor', name: "Driver's visor", mm: 80, ke: 0.9, lo: 0.42, hi: 0.94, v0: 0.36, v1: 0.72 },
    { id: 'bow_mg', name: 'Bow MG ball', mm: 80, mat: 'cast', lo: -0.86, hi: -0.5, v0: 0.2, v1: 0.82 },
  ]),
  ...panel('Glacis', 'hull', 'x', { y: 1.13, o: 3.04, lo: -L, hi: L }, { y: 1.24, o: 2.42, lo: -L, hi: L }, { mm: 60 }),
  ...panel('Nose plate', 'hull', 'x', { y: 0.63, o: 2.81, lo: -L, hi: L }, { y: 1.13, o: 3.04, lo: -L, hi: L }, { mm: 100 }),
  ...panel('Lower nose plate', 'hull', 'x', { y: 0.47, o: 2.44, lo: -L, hi: L }, { y: 0.63, o: 2.81, lo: -L, hi: L }, { mm: 60 }),
  ...both([
    plate('upper_side', 'hull', [[W, 1.24, 2.42], [W, 1.76, 2.338], [W, 1.76, -3.13], [W, 1.24, -3.05]], { mm: 80, name: 'Left superstructure side' }),
    plate('lower_side', 'hull', [[L, 0.47, 2.44], [L, 0.63, 2.81], [L, 1.13, 3.04], [L, 1.24, 2.42], [L, 1.24, -3.05], [L, 0.47, -2.93]], { mm: 60, name: 'Left hull side' }),
    plate('pannier_floor', 'hull', [[L, 1.24, 2.42], [W, 1.24, 2.42], [W, 1.24, -3.05], [L, 1.24, -3.05]], { mm: 26, name: 'Left pannier floor' }, [1.2, 1.6, 0]),
  ]),
  ...panel('Rear plate', 'hull', 'x', { y: 1.24, o: -3.05, lo: -W, hi: W }, { y: 1.76, o: -3.13, lo: -W, hi: W }, { mm: 80 }),
  ...panel('Lower rear plate', 'hull', 'x', { y: 0.47, o: -2.93, lo: -L, hi: L }, { y: 1.24, o: -3.05, lo: -L, hi: L }, { mm: 80 }),
  ...panel('Hull roof', 'hull', 'x', { y: 1.76, o: 1.12, lo: -W, hi: W }, { y: 1.76, o: 2.338, lo: -W, hi: W }, { mm: 25 }, [
    { id: 'driver_hatch', name: "Driver's hatch", mm: 25, ke: 0.9, lo: 0.62, hi: 1.12, v0: 0.36, v1: 0.78 },
    { id: 'radio_hatch', name: "Radio operator's hatch", mm: 25, ke: 0.9, lo: -1.12, hi: -0.62, v0: 0.36, v1: 0.78 },
  ]),
  ...ringDeck('ring_deck', 'hull', 1.76, [[W, 1.12], [W, -0.9], [-W, -0.9], [-W, 1.12]], [0, PIVOT[2]], RING, { mm: 25, name: 'Hull roof' }),
  ...panel('Engine deck', 'hull', 'x', { y: 1.76, o: -3.13, lo: -W, hi: W }, { y: 1.76, o: -0.9, lo: -W, hi: W }, { mm: 25 }, [
    { id: 'grille_l', name: 'Left radiator grilles', mm: 12, mat: 'structural', ke: 3.2, lo: 0.6, hi: 1.42, v0: 0.12, v1: 0.88 },
    { id: 'grille_r', name: 'Right radiator grilles', mm: 12, mat: 'structural', ke: 3.2, lo: -1.42, hi: -0.6, v0: 0.12, v1: 0.88 },
  ]),
  ...panel('Hull floor', 'hull', 'x', { y: 0.47, o: -2.93, lo: -L, hi: L }, { y: 0.47, o: 2.44, lo: -L, hi: L }, { mm: 25 }),

  ...turretBase(RING, 0.03, rings[0], { mm: 80 }, { mm: 25 }),
  ...loftPlates('turret', 'turret', rings, (seg) => {
    const { side, k } = wall(seg, h);
    if (side === 'front') return { mm: 60, name: 'Turret front frame', hidden: true };
    if (side === 'rear') return { mm: 80, name: 'Turret rear', hidden: true };
    return { mm: 80, name: k === 5 ? 'Turret rear' : sideName(side, 'turret side'), hidden: true };
  }, IN),
  ...strips('turret_roof', 'turret', rings[1]!.slice(0, h), () => ({ mm: 25, name: 'Turret roof', hidden: true }), IN),
  ...ringPlates('cupola', 'turret', [0.5, 0.84, -0.36], 0.4, 0.39, 0.22, 12, { mm: 80, mat: 'cast', name: "Commander's cupola", hidden: true }, 'y', { mm: 25, name: 'Cupola hatch', hidden: true }),
  ...bent('mantlet', 'gun', TIGER_MANTLET, 0.99, (i) => ({ mm: i === 2 ? 110 : 90, mat: 'cast', name: 'Mantlet', hidden: true }), (i) => (i === 2 ? [
    { id: 'mantlet_core', name: 'Mantlet, gun sleeve', mm: 200, mat: 'cast', lo: -0.27, hi: 0.27, v0: 0, v1: 1, hidden: true },
    { id: 'sight_ports', name: 'Gunner sight ports', mm: 90, mat: 'cast', lo: 0.4, hi: 0.66, v0: 0.55, v1: 0.85, hidden: true },
  ] : []), { mm: 90, mat: 'cast', name: 'Mantlet edge', hidden: true }),
];

export const tiger1: GroundDef = {
  kind: 'ground', id: 'tiger1', era: 'ww2', name: 'Tiger I Ausf. E', short: 'Tiger I', nation: 'Germany', cls: 'heavy', cost: 185,
  blurb: 'Thick, flat armour and a flat-shooting 88 mm gun. It rules open ground from a prepared position, then pays for it whenever it has to turn or move in a hurry.',
  tips: [
    'The front plate is nearly vertical. Offer about 30 degrees of angle and 100 mm becomes far more.',
    'The turret needs half a minute for a full circle: turn the hull with it and keep flankers in view.',
    'Against it: 80 mm sides over the tracks and 60 mm behind the wheels hide shell racks along the panniers.',
  ],
  dims: [3.56, 3, 6.32], paint: { base: 0x9a8455, camo: [0x4f5a35, 0x6b4a30], roughness: 0.8, metal: 0.06 },
  crew: [
    crew('driver', 'Driver', 'hull', [0.66, 1.16, 1.72], [0.54, 1.08, 0.64]),
    crew('radio', 'Radio operator', 'hull', [-0.66, 1.16, 1.72], [0.54, 1.08, 0.64]),
    crew('gunner', 'Gunner', 'turret', [0.44, 0.06, 0.36], [0.46, 1.05, 0.48]),
    crew('commander', 'Commander', 'turret', [0.46, 0.32, -0.34], [0.46, 1.3, 0.46]),
    crew('loader', 'Loader', 'turret', [-0.5, 0.06, 0], [0.48, 1.3, 0.5]),
  ],
  modules: [
    mod('engine', 'engine', 'Maybach HL 230 P45', 'hull', [0, 1.06, -2.05], [1, 1, 1.4], 120),
    mod('transmission', 'transmission', 'Olvar gearbox and steering', 'hull', [0, 0.86, 2.2], [1.5, 0.48, 0.7], 110),
    mod('radiator_l', 'radiator', 'Left radiators', 'hull', [1.02, 1.5, -2.05], [0.72, 0.38, 1.3], 40),
    mod('radiator_r', 'radiator', 'Right radiators', 'hull', [-1.02, 1.5, -2.05], [0.72, 0.38, 1.3], 40),
    mod('fuel_l', 'fuel', 'Left fuel tank', 'hull', [0.74, 0.9, -2.05], [0.34, 0.6, 1.3], 55),
    mod('fuel_r', 'fuel', 'Right fuel tank', 'hull', [-0.74, 0.9, -2.05], [0.34, 0.6, 1.3], 55),
    mod('ammo_l', 'ammo', 'Left pannier racks', 'hull', [1.25, 1.5, 0.1], [0.46, 0.4, 1.9], 60, { rounds: 32, order: 3 }),
    mod('ammo_r', 'ammo', 'Right pannier racks', 'hull', [-1.25, 1.5, 0.1], [0.46, 0.4, 1.9], 60, { rounds: 32, order: 4 }),
    mod('ammo_low_l', 'ammo', 'Left lower racks', 'hull', [0.78, 0.78, 0.7], [0.26, 0.44, 1.1], 60, { rounds: 11, order: 1 }),
    mod('ammo_low_r', 'ammo', 'Right lower racks', 'hull', [-0.78, 0.78, 0.7], [0.26, 0.44, 1.1], 60, { rounds: 11, order: 2 }),
    mod('ammo_floor', 'ammo', 'Under-floor bin', 'hull', [0, 0.58, 0.3], [0.7, 0.16, 0.9], 60, { rounds: 6, order: 0 }),
    mod('breech', 'breech', 'KwK 36 breech', 'gun', [0, 0, -0.5], [0.42, 0.42, 1.1], 95),
    barrel(0.36, MUZZLE, 0.2, 75),
    mod('traverse', 'traverse', 'Hydraulic traverse', 'turret', [0.18, -0.92, 0.2], [0.4, 0.32, 0.4], 50),
    mod('elevation', 'elevation', 'Elevation gear', 'turret', [0.25, 0.2, 0.62], [0.12, 0.3, 0.26], 45),
    mod('optics', 'optics', 'TZF 9 sight', 'gun', [0.52, 0.08, 0.05], [0.24, 0.12, 0.4], 20),
    ...tracks(2.827, 0.725, 1.1, 5.9, 95),
  ],
  plates,
  weapons: [
    cannon('main', '8.8 cm KwK 36 L/56', MUZZLE, [{ shell: PZGR39_88, count: 50 }, { shell: SPRGR_88, count: 30 }, { shell: PZGR40_88, count: 6, limited: true }, { shell: HL39_88, count: 6 }], 7, 0.36),
    mg34([-0.44, 0.06, 0.52], 4800),
  ],
  massT: 57, powerHp: 700, topKmh: 40, reverseKmh: 11, hullTraverseDegS: 22, neutralSteer: true,
  running: { gauge: 2.827, contactLength: 3.605, trackWidth: 0.725, wheelRadius: 0.4, wheelCount: 8, clearance: 0.47 },
  turret: { pivot: PIVOT, traverseDegS: 12 },
  gun: { pivot: GUN, elevMin: -8, elevMax: 15, elevDegS: 4.5, barrelLength: MUZZLE, barrelRadius: 0.095, stabilizer: 'none' },
  optics: { zooms: [2.5, 5], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 2,
};
