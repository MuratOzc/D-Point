import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate, ringPlates } from '../../blueprint.ts';
import { BR365, BR365P, cannon, dt, O365K } from '../rounds.ts';
import { arc, barrel, bent, both, crew, loftPlates, mod, panel, ringDeck, ringOf, sideName, strips, tracks, turretBase, wall, type Edge, type Section } from '../shape.ts';

export const IS1 = { tub: 0.8, shelf: 1.32, roof: 1.7, wide: 1.16, foot: 1.235, bend: 0.62, crook: 0.162, deck: -0.45 };
const { tub: T, shelf, roof, wide: W, foot: F, bend, crook, deck } = IS1;
export const IS1_NOSE: [number, number][] = [[0.47, 2.8], [0.96, 3.08], [1.1, 3.03], [shelf, 2.28], [roof, 2.07]];
export const IS1_TAIL: [number, number][] = [[0.47, -2.88], [1, -3.34], [shelf, -3.02], [roof, -2.58]];
export const IS1_UPPER: Section[] = [
  { y: shelf, pts: [[T, 2.28], [F, bend], [F, -3.02]] },
  { y: roof, pts: [[0.66, 2.07], [W, crook], [W, -2.58]] },
];
const PIVOT: V3 = [0, roof, 0.6], GUN: V3 = [0, 0.34, 1.08], RING = 0.9, MUZZLE = 3.5;
export const IS1_TURRET: Section[] = [
  { y: 0.06, pts: [[0.34, 1.2], [0.6, 1.14], [0.84, 0.98], [1.05, 0.15], [1.055, -0.25], [0.97, -1.05], [0.6, -1.42], [0.2, -1.5]] },
  { y: 0.22, pts: [[0.34, 1.4], [0.64, 1.3], [0.88, 1.02], [1.13, 0.15], [1.14, -0.25], [1.02, -1.08], [0.62, -1.46], [0.2, -1.54]] },
  { y: 0.4, pts: [[0.34, 1.46], [0.62, 1.33], [0.84, 1], [1.065, 0.14], [1.07, -0.25], [0.97, -1.05], [0.59, -1.41], [0.19, -1.48]] },
  { y: 0.6, pts: [[0.34, 1.38], [0.58, 1.26], [0.77, 0.96], [0.985, 0.13], [0.99, -0.25], [0.9, -1], [0.54, -1.33], [0.18, -1.4]] },
  { y: [0.72, 0.73, 0.75, 0.85, 0.86, 0.86, 0.86, 0.86], pts: [[0.34, 1.16], [0.54, 1.08], [0.68, 0.94], [0.885, 0.11], [0.88, -0.25], [0.8, -0.92], [0.46, -1.18], [0.16, -1.26]] },
];
export const IS1_MANTLET = arc(0.445, -46, 58, 7);
export const IS1_CUPOLA: V3 = [0.36, 0.86, -0.55];
const h = 8, rings = IS1_TURRET.map(ringOf), IN: V3 = [0, 0.4, -0.1];
const e = ([y, o]: [number, number]): Edge => ({ y, o, lo: -T, hi: T });
const side = (pts: [number, number][]): V3[] => pts.map(([y, z]): V3 => [T, y, z]);

const plates: ArmorPlate[] = [
  ...panel('Lower nose', 'hull', 'x', e(IS1_NOSE[0]), e(IS1_NOSE[1]), { mm: 100, mat: 'cast' }),
  ...panel('Nose', 'hull', 'x', e(IS1_NOSE[1]), e(IS1_NOSE[2]), { mm: 100, mat: 'cast' }),
  ...panel('Glacis', 'hull', 'x', e(IS1_NOSE[2]), e(IS1_NOSE[3]), { mm: 60, mat: 'cast' }),
  ...panel("Driver's plate", 'hull', 'x', e(IS1_NOSE[3]), { y: roof, o: 2.07, lo: -0.66, hi: 0.66 }, { mm: 120, mat: 'cast' }, [
    { id: 'visor', name: "Driver's visor", mm: 100, mat: 'cast', ke: 0.9, lo: -0.18, hi: 0.18, v0: 0.18, v1: 0.72 },
  ]),
  ...both([
    plate('lower_side', 'hull', side([...IS1_NOSE.slice(0, 4), IS1_TAIL[2], IS1_TAIL[1], IS1_TAIL[0]]), { mm: 90, name: 'Left lower side' }),
    plate('shelf', 'hull', [[T, shelf, 2.28], [F, shelf, bend], [F, shelf, -3.02], [T, shelf, -3.02]], { mm: 30, name: 'Left sponson floor' }, [1, 1.5, 0]),
  ]),
  ...loftPlates('upper', 'hull', IS1_UPPER.map(ringOf), (seg) => {
    const { side: s, k } = wall(seg, 3);
    if (s === 'front') return null;
    if (s === 'rear') return { mm: 60, name: 'Upper rear plate' };
    return k === 0 ? { mm: 100, mat: 'cast', name: sideName(s, 'hull cheek') } : { mm: 90, name: sideName(s, 'upper side') };
  }, [0, 1.5, 0]),
  ...panel('Middle rear plate', 'hull', 'x', e(IS1_TAIL[1]), e(IS1_TAIL[2]), { mm: 60 }),
  ...panel('Lower rear plate', 'hull', 'x', e(IS1_TAIL[0]), e(IS1_TAIL[1]), { mm: 60 }),
  ...ringDeck('ring_deck', 'hull', roof, [[0.66, 2.07], [W, crook], [W, deck], [-W, deck], [-W, crook], [-0.66, 2.07]], [0, PIVOT[2]], RING, { mm: 30, name: 'Hull roof' }),
  ...panel('Engine deck', 'hull', 'x', { y: roof, o: -2.58, lo: -W, hi: W }, { y: roof, o: deck, lo: -W, hi: W }, { mm: 30 }, [
    { id: 'fan_grille', name: 'Fan outlet louvres', mm: 8, mat: 'structural', ke: 4.5, lo: -0.74, hi: 0.74, v0: 0.07, v1: 0.42 },
    { id: 'grille_l', name: 'Left intake grille', mm: 8, mat: 'structural', ke: 4.5, lo: 0.8, hi: 1.08, v0: 0.48, v1: 0.96 },
    { id: 'grille_r', name: 'Right intake grille', mm: 8, mat: 'structural', ke: 4.5, lo: -1.08, hi: -0.8, v0: 0.48, v1: 0.96 },
  ]),
  ...panel('Hull floor', 'hull', 'x', e(IS1_TAIL[0]), e(IS1_NOSE[0]), { mm: 20 }),

  ...turretBase(RING, 0.06, rings[0], { mm: 100, mat: 'cast' }, { mm: 30, mat: 'cast', hidden: true }),
  ...loftPlates('turret', 'turret', rings, (seg) => {
    const { side: s, k } = wall(seg, h);
    if (s === 'front') return { mm: 60, mat: 'cast', name: 'Gun aperture', hidden: true };
    if (s === 'rear' || k === 6) return { mm: 100, mat: 'cast', name: 'Turret rear', hidden: true };
    if (k < 2) return { mm: 100, mat: 'cast', name: 'Turret front', hidden: true };
    return { mm: 100, mat: 'cast', name: sideName(s, k === 5 ? 'bustle wall' : 'turret side'), hidden: true };
  }, IN),
  ...strips('turret_roof', 'turret', rings[4].slice(0, h), () => ({ mm: 30, name: 'Turret roof', hidden: true }), IN),
  ...ringPlates('cupola', 'turret', IS1_CUPOLA, 0.46, 0.44, 0.26, 12, { mm: 90, mat: 'cast', name: "Commander's cupola", hidden: true }, 'y', { mm: 20, name: 'Cupola hatch', hidden: true }),
  ...bent('mantlet', 'gun', IS1_MANTLET, 0.35, () => ({ mm: 100, mat: 'cast', name: 'Gun mantlet', hidden: true }), () => [], { mm: 75, mat: 'cast', name: 'Mantlet side', hidden: true }),
];

export const is1: GroundDef = {
  kind: 'ground', id: 'is1', era: 'ww2', name: 'IS-1', short: 'IS-1', nation: 'USSR', cls: 'heavy', cost: 215,
  blurb: 'A compact heavy tank with a 120 mm front plate and a cast turret 100 mm thick on every side. Its 85 mm gun is only that of the T-34-85, so it has to get close.',
  tips: [
    'Your armour is thicker than that of a Tiger, your gun is weaker. Close in to 500 m before you trade shots.',
    'Show the front straight on: angling opens the flat 90 mm sides behind the tracks.',
    'Against it: the nose below the step is the weak half of the front, and the turret front is only 100 mm.',
  ],
  dims: [3.07, 2.85, 6.77], paint: { base: 0x434a31, camo: [0x434a31, 0x434a31], roughness: 0.8, metal: 0.06 },
  crew: [
    crew('driver', 'Driver', 'hull', [0, 1.02, 1.8], [0.5, 1.04, 0.62]),
    crew('gunner', 'Gunner', 'turret', [0.44, 0.12, 0.38], [0.44, 0.94, 0.46]),
    crew('commander', 'Commander', 'turret', [0.38, 0.24, -0.45], [0.44, 1.2, 0.44]),
    crew('loader', 'Loader', 'turret', [-0.44, 0.1, 0], [0.46, 1.3, 0.5]),
  ],
  modules: [
    mod('engine', 'engine', 'V-2-IS diesel', 'hull', [0, 1.03, -1.35], [0.85, 0.85, 1.15], 120),
    mod('transmission', 'transmission', 'Gearbox and planetary steering', 'hull', [0, 0.96, -2.55], [1.4, 0.62, 0.55], 100),
    mod('radiator', 'radiator', 'Radiators', 'hull', [0, 1.57, -1.55], [1.7, 0.16, 1], 40),
    mod('fuel_l', 'fuel', 'Left front fuel tank', 'hull', [0.55, 0.92, 1.75], [0.34, 0.62, 0.7], 55),
    mod('fuel_r', 'fuel', 'Right front fuel tank', 'hull', [-0.55, 0.92, 1.75], [0.34, 0.62, 0.7], 55),
    mod('fuel_rear', 'fuel', 'Engine bay fuel tank', 'hull', [0.62, 0.86, -1.3], [0.28, 0.6, 1], 55),
    mod('ammo_bustle', 'ammo', 'Turret rear racks', 'turret', [0, 0.42, -1.1], [1.1, 0.5, 0.36], 60, { rounds: 22, order: 3 }),
    mod('ammo_l', 'ammo', 'Left hull rack', 'hull', [0.96, 1.5, -0.05], [0.28, 0.28, 0.7], 55, { rounds: 10, order: 2 }),
    mod('ammo_r', 'ammo', 'Right hull rack', 'hull', [-0.96, 1.5, -0.05], [0.28, 0.28, 0.7], 55, { rounds: 10, order: 1 }),
    mod('ammo_floor', 'ammo', 'Floor boxes', 'hull', [0, 0.6, 0.55], [1.2, 0.22, 1.2], 60, { rounds: 17, order: 0 }),
    mod('breech', 'breech', 'D-5T breech', 'gun', [0, 0, -0.45], [0.38, 0.4, 1], 85),
    barrel(0.45, MUZZLE, 0.18, 65),
    mod('traverse', 'traverse', 'Turret traverse', 'turret', [0.76, 0.18, 0.4], [0.14, 0.24, 0.24], 50),
    mod('elevation', 'elevation', 'Elevation gear', 'turret', [0.27, 0.24, 0.8], [0.12, 0.28, 0.24], 45),
    mod('optics', 'optics', '10T-15 sight', 'gun', [0.25, 0.04, 0.05], [0.09, 0.1, 0.4], 20),
    ...tracks(2.41, 0.65, 1.12, 6.2, 95),
  ],
  plates,
  weapons: [
    cannon('main', '85 mm D-5T', MUZZLE, [{ shell: BR365, count: 36 }, { shell: O365K, count: 17 }, { shell: BR365P, count: 6, limited: true }], 7.2, 0.5),
    dt([-0.24, 0.03, 0.62], 2520),
  ],
  massT: 44, powerHp: 520, topKmh: 37, reverseKmh: 9, hullTraverseDegS: 20, neutralSteer: false,
  running: { gauge: 2.41, contactLength: 4.36, trackWidth: 0.65, wheelRadius: 0.275, wheelCount: 6, clearance: 0.47 },
  turret: { pivot: PIVOT, traverseDegS: 14 },
  gun: { pivot: GUN, elevMin: -5, elevMax: 25, elevDegS: 5, barrelLength: MUZZLE, barrelRadius: 0.08, stabilizer: 'none' },
  optics: { zooms: [2.5, 4], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 2,
};
