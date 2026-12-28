import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate, ringPlates } from '../../blueprint.ts';
import { BR365, BR365P, cannon, dt, O365K } from '../rounds.ts';
import { arc, barrel, bent, both, crew, loftPlates, mod, panel, ringDeck, ringOf, sideName, strips, tracks, turretBase, wall, type Edge, type Section } from '../shape.ts';

export const IS1 = { tub: 0.8, shelf: 1.32, roof: 1.63, wide: 1.16, foot: 1.235, brow: 0.62, deck: -0.45 };
const { tub: T, shelf, roof, wide: W, foot: F, brow: B, deck } = IS1;
export const IS1_NOSE: [number, number][] = [[0.47, 2.83], [0.72, 2.95], [0.92, 3.03], [1.02, 3.05], [1.08, 3.02], [1.115, 2.94], [shelf, 2.28], [roof, 2.07]];
export const IS1_TAIL: [number, number][] = [[0.47, -2.88], [1, -3.34], [shelf, -3.02], [roof, -2.6]];
export const IS1_UPPER: Section[] = [
  { y: shelf, pts: [[B, 2.28], [T, 2.08], [1.04, 1.62], [1.19, 1.1], [F, 0.7], [F, -3.02]] },
  { y: roof, pts: [[B, 2.07], [0.8, 1.88], [1.02, 1.5], [1.13, 1.1], [W, 0.75], [W, -2.6]] },
];
const PIVOT: V3 = [0, roof, 0.64], GUN: V3 = [0, 0.34, 1.04], RING = 0.9, MUZZLE = 3.4;
export const IS1_TURRET: Section[] = [
  { y: 0.05, pts: [[0.31, 1.24], [0.62, 1.16], [0.88, 0.9], [1.08, 0.4], [1.115, -0.2], [1, -1.03], [0.6, -1.42], [0.2, -1.5]] },
  { y: 0.15, pts: [[0.31, 1.42], [0.66, 1.31], [0.92, 0.95], [1.11, 0.42], [1.14, -0.2], [1.02, -1.05], [0.62, -1.45], [0.2, -1.53]] },
  { y: 0.38, pts: [[0.31, 1.47], [0.64, 1.34], [0.875, 0.93], [1.045, 0.4], [1.07, -0.2], [0.96, -1], [0.59, -1.38], [0.19, -1.46]] },
  { y: 0.6, pts: [[0.31, 1.39], [0.62, 1.28], [0.83, 0.88], [0.965, 0.36], [0.985, -0.22], [0.89, -0.93], [0.555, -1.26], [0.185, -1.35]] },
  { y: [0.695, 0.7, 0.725, 0.775, 0.8, 0.8, 0.8, 0.8], pts: [[0.31, 1.17], [0.6, 1.13], [0.79, 0.74], [0.905, 0.25], [0.915, -0.26], [0.82, -0.85], [0.52, -1.12], [0.175, -1.21]] },
  { y: [0.72, 0.725, 0.75, 0.8, 0.825, 0.825, 0.825, 0.825], pts: [[0.31, 1.11], [0.58, 1.07], [0.76, 0.7], [0.87, 0.2], [0.875, -0.28], [0.785, -0.8], [0.5, -1.06], [0.17, -1.15]] },
];
export const IS1_MANTLET = arc(0.445, -46, 58, 7);
export const IS1_CUPOLA: V3 = [0.37, 0.82, -0.54];
const EDGE = IS1_UPPER[1]!.pts.slice(0, 5), h = 8, rings = IS1_TURRET.map(ringOf), IN: V3 = [0, 0.4, -0.1];
const e = ([y, o]: [number, number]): Edge => ({ y, o, lo: -T, hi: T });
const side = (pts: [number, number][]): V3[] => pts.map(([y, z]): V3 => [T, y, z]);

const plates: ArmorPlate[] = [
  ...IS1_NOSE.slice(0, 5).flatMap((n, i) => panel(['Lower nose', 'Nose', 'Upper nose', 'Nose roll', 'Nose edge'][i]!, 'hull', 'x', e(n), e(IS1_NOSE[i + 1]!), { mm: 100, mat: 'cast', hidden: true })),
  ...panel('Glacis', 'hull', 'x', e(IS1_NOSE[5]!), e(IS1_NOSE[6]!), { mm: 60, mat: 'cast' }),
  ...panel("Driver's plate", 'hull', 'x', { y: shelf, o: 2.28, lo: -B, hi: B }, { y: roof, o: 2.07, lo: -B, hi: B }, { mm: 120, mat: 'cast', hidden: true }, [
    { id: 'visor', name: "Driver's visor", mm: 100, mat: 'cast', ke: 0.9, lo: -0.18, hi: 0.18, v0: 0.05, v1: 0.66, hidden: true },
  ]),
  ...both([
    plate('lower_side', 'hull', side([...IS1_NOSE.slice(0, 7), IS1_TAIL[2]!, IS1_TAIL[1]!, IS1_TAIL[0]!]), { mm: 90, name: 'Left lower side' }),
    plate('shelf', 'hull', [...IS1_UPPER[0]!.pts.slice(1).map(([x, z]): V3 => [x, shelf, z]), [T, shelf, -3.02]], { mm: 30, name: 'Left sponson floor' }, [1, 1.5, 0]),
    plate('shoulder_step', 'hull', [[B, shelf, 2.28], [T, shelf, 2.28], [T, shelf, 2.08]], { mm: 60, mat: 'cast', name: 'Glacis' }),
  ]),
  ...loftPlates('upper', 'hull', IS1_UPPER.map(ringOf), (seg) => {
    const { side: s, k } = wall(seg, 6);
    if (s === 'front') return null;
    if (s === 'rear') return { mm: 60, name: 'Upper rear plate' };
    return k < 4 ? { mm: 100, mat: 'cast', name: sideName(s, 'hull cheek'), hidden: true } : { mm: 90, name: sideName(s, 'upper side') };
  }, [0, 1.5, 0]),
  ...panel('Middle rear plate', 'hull', 'x', e(IS1_TAIL[1]!), e(IS1_TAIL[2]!), { mm: 60 }),
  ...panel('Lower rear plate', 'hull', 'x', e(IS1_TAIL[0]!), e(IS1_TAIL[1]!), { mm: 60 }),
  ...ringDeck('ring_deck', 'hull', roof, [...EDGE, [W, deck], [-W, deck], ...EDGE.map(([x, z]): [number, number] => [-x, z]).reverse()], [0, PIVOT[2]], RING, { mm: 30, name: 'Hull roof' }),
  ...panel('Engine deck', 'hull', 'x', { y: roof, o: -2.6, lo: -W, hi: W }, { y: roof, o: deck, lo: -W, hi: W }, { mm: 30 }, [
    { id: 'fan_grille', name: 'Fan outlet louvres', mm: 8, mat: 'structural', ke: 4.5, lo: -0.8, hi: 0.8, v0: 0.05, v1: 0.39 },
    { id: 'grille_l', name: 'Left intake grille', mm: 8, mat: 'structural', ke: 4.5, lo: 0.8, hi: 1.08, v0: 0.48, v1: 0.96 },
    { id: 'grille_r', name: 'Right intake grille', mm: 8, mat: 'structural', ke: 4.5, lo: -1.08, hi: -0.8, v0: 0.48, v1: 0.96 },
  ]),
  ...panel('Hull floor', 'hull', 'x', e(IS1_TAIL[0]!), e(IS1_NOSE[0]!), { mm: 20 }),

  ...turretBase(RING, 0.05, rings[0]!, { mm: 100, mat: 'cast' }, { mm: 30, mat: 'cast', hidden: true }),
  ...loftPlates('turret', 'turret', rings, (seg) => {
    const { side: s, k } = wall(seg, h);
    if (s === 'front') return { mm: 60, mat: 'cast', name: 'Gun aperture', hidden: true };
    if (s === 'rear' || k === 6) return { mm: 100, mat: 'cast', name: 'Turret rear', hidden: true };
    if (k < 2) return { mm: 100, mat: 'cast', name: 'Turret front', hidden: true };
    return { mm: 100, mat: 'cast', name: sideName(s, k === 5 ? 'bustle wall' : 'turret side'), hidden: true };
  }, IN),
  ...strips('turret_roof', 'turret', rings[5]!.slice(0, h), () => ({ mm: 30, name: 'Turret roof', hidden: true }), IN),
  ...ringPlates('cupola', 'turret', IS1_CUPOLA, 0.46, 0.41, 0.26, 12, { mm: 90, mat: 'cast', name: "Commander's cupola", hidden: true }, 'y', { mm: 20, name: 'Cupola hatch', hidden: true }),
  ...bent('mantlet', 'gun', IS1_MANTLET, 0.31, () => ({ mm: 100, mat: 'cast', name: 'Gun mantlet', hidden: true }), () => [], { mm: 75, mat: 'cast', name: 'Mantlet side', hidden: true }),
];

export const is1: GroundDef = {
  kind: 'ground', id: 'is1', era: 'ww2', name: 'IS-1', short: 'IS-1', nation: 'USSR', cls: 'heavy', cost: 215,
  blurb: 'A compact heavy tank with a 120 mm front plate and a cast turret 100 mm thick on every side. Its 85 mm gun is only that of the T-34-85, so it has to get close.',
  tips: [
    'Your armour is thicker than that of a Tiger, your gun is weaker. Close in to 500 m before you trade shots.',
    'Show the front straight on: angling opens the flat 90 mm sides behind the tracks.',
    'Against it: the nose below the step is the weak half of the front, and the turret front is only 100 mm.',
  ],
  dims: [3.07, 2.74, 6.77], paint: { base: 0x434a31, camo: [0x434a31, 0x434a31], roughness: 0.8, metal: 0.06 },
  crew: [
    crew('driver', 'Driver', 'hull', [0, 1.0, 1.72], [0.5, 1.04, 0.62]),
    crew('gunner', 'Gunner', 'turret', [0.44, 0.19, 0.38], [0.44, 0.94, 0.46]),
    crew('commander', 'Commander', 'turret', [0.38, 0.22, -0.47], [0.44, 1.16, 0.44]),
    crew('loader', 'Loader', 'turret', [-0.42, 0.14, 0], [0.46, 1.28, 0.5]),
  ],
  modules: [
    mod('engine', 'engine', 'V-2-IS diesel', 'hull', [0, 1.03, -1.35], [0.85, 0.85, 1.15], 120),
    mod('transmission', 'transmission', 'Gearbox and planetary steering', 'hull', [0, 0.96, -2.55], [1.4, 0.62, 0.55], 100),
    mod('radiator', 'radiator', 'Radiators', 'hull', [0, 1.5, -1.55], [1.7, 0.16, 1], 40),
    mod('fuel_l', 'fuel', 'Left front fuel tank', 'hull', [0.55, 0.92, 1.75], [0.34, 0.62, 0.7], 55),
    mod('fuel_r', 'fuel', 'Right front fuel tank', 'hull', [-0.55, 0.92, 1.75], [0.34, 0.62, 0.7], 55),
    mod('fuel_rear', 'fuel', 'Engine bay fuel tank', 'hull', [0.62, 0.86, -1.3], [0.28, 0.6, 1], 55),
    mod('ammo_bustle', 'ammo', 'Turret rear racks', 'turret', [0, 0.38, -1.06], [1.1, 0.42, 0.36], 60, { rounds: 22, order: 3 }),
    mod('ammo_l', 'ammo', 'Left hull rack', 'hull', [0.96, 1.47, -0.05], [0.28, 0.28, 0.7], 55, { rounds: 10, order: 2 }),
    mod('ammo_r', 'ammo', 'Right hull rack', 'hull', [-0.96, 1.47, -0.05], [0.28, 0.28, 0.7], 55, { rounds: 10, order: 1 }),
    mod('ammo_floor', 'ammo', 'Floor boxes', 'hull', [0, 0.6, 0.55], [1.2, 0.22, 1.2], 60, { rounds: 17, order: 0 }),
    mod('breech', 'breech', 'D-5T breech', 'gun', [0, 0, -0.45], [0.38, 0.4, 1], 85),
    barrel(0.45, MUZZLE, 0.18, 65),
    mod('traverse', 'traverse', 'Turret traverse', 'turret', [0.76, 0.18, 0.4], [0.14, 0.24, 0.24], 50),
    mod('elevation', 'elevation', 'Elevation gear', 'turret', [0.27, 0.24, 0.8], [0.12, 0.28, 0.24], 45),
    mod('optics', 'optics', '10T-15 sight', 'gun', [0.25, 0.04, 0.05], [0.09, 0.1, 0.4], 20),
    ...tracks(2.41, 0.65, 1.1, 6.3, 95),
  ],
  plates,
  weapons: [
    cannon('main', '85 mm D-5T', MUZZLE, [{ shell: BR365, count: 36 }, { shell: O365K, count: 17 }, { shell: BR365P, count: 6, limited: true }], 7.2, 0.5),
    dt([-0.24, 0.085, 0.5], 2520),
  ],
  massT: 44, powerHp: 520, topKmh: 37, reverseKmh: 9, hullTraverseDegS: 20, neutralSteer: false,
  running: { gauge: 2.41, contactLength: 4.36, trackWidth: 0.65, wheelRadius: 0.275, wheelCount: 6, clearance: 0.47 },
  turret: { pivot: PIVOT, traverseDegS: 14 },
  gun: { pivot: GUN, elevMin: -5, elevMax: 25, elevDegS: 5, barrelLength: MUZZLE, barrelRadius: 0.08, stabilizer: 'none' },
  optics: { zooms: [2.5, 4], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 2,
};
