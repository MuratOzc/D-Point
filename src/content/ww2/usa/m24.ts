import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate, ringPlates } from '../../blueprint.ts';
import { cannon, m1919, m2hb, M48_HE, M61, M72 } from '../rounds.ts';
import { M24_BOW, M24_GAUGE, M24_TRACK, m24Bow, m24Edge, m24Half, m24Sides, m24Wall } from './m24hull.ts';
import { barrel, bent, both, crew, loftPlates, mod, panel, ringDeck, ringOf, sideName, strips, tracks, turretBase, wall, type Section } from '../shape.ts';

const { floor, foot, roof, roofZ, apex, apexZ } = M24_BOW;
const PIVOT: V3 = [0, roof, 0.1], GUN: V3 = [0, 0.31, 0.87], RING = 0.762, MUZZLE = 2.04, W = m24Half(roof);
export const M24_DECK = { x: 0.67, step: -1.24, foot: 1.44, side: 1.35, z1: -2.4, y1: 1.25, edge: 1.19, low: 0.87, end: -2.04, grille: -0.95 };
const K = M24_DECK, SPLIT = -0.74;
const along = (z: number): number => W + ((K.x - W) * (roofZ - z)) / (roofZ - K.step);
const SIDE = m24Wall(roof + ((K.side - roof) * (roofZ - SPLIT)) / (roofZ - K.step), SPLIT);
export const M24_TURRET: Section[] = [
  { y: 0.012, pts: [[0.44, 0.93], [0.625, 0.8], [0.745, 0.63], [0.875, 0.34], [0.89, 0.04], [0.75, -0.45], [0.36, -0.79]] },
  { y: [0.1, 0.12, 0.15, 0.155, 0.155, 0.155, 0.155], pts: [[0.45, 0.995], [0.675, 0.885], [0.822, 0.735], [0.965, 0.42], [0.98, 0.08], [0.79, -0.5], [0.42, -0.83]] },
  { y: 0.175, pts: [[0.45, 1], [0.685, 0.9], [0.83, 0.75], [0.975, 0.43], [0.99, 0.08], [0.8, -0.58], [0.63, -1.035]] },
  { y: [0.33, 0.33, 0.33, 0.35, 0.35, 0.35, 0.31], pts: [[0.45, 0.91], [0.662, 0.862], [0.79, 0.73], [0.893, 0.42], [0.898, 0.05], [0.728, -0.582], [0.565, -1.03]] },
  { y: [0.45, 0.455, 0.48, 0.54, 0.54, 0.54, 0.44], pts: [[0.44, 0.83], [0.615, 0.793], [0.728, 0.68], [0.805, 0.4], [0.807, 0.01], [0.645, -0.584], [0.505, -1.025]] },
  { y: [0.515, 0.52, 0.575, 0.69, 0.69, 0.69, 0.548], pts: [[0.42, 0.765], [0.562, 0.74], [0.66, 0.635], [0.735, 0.38], [0.73, -0.03], [0.575, -0.59], [0.452, -1.02]] },
];
export const M24_MANTLET: [number, number][] = [[-0.25, 0.02], [-0.25, 0.12], [-0.225, 0.185], [-0.02, 0.33], [0.02, 0.34], [0.17, 0.27], [0.27, 0.16], [0.3, 0.02]];
export const M24_CUPOLA = { at: [0.335, 0.685, -0.19] as V3, r: 0.38, h: 0.2 };
const h = 7, rings = M24_TURRET.map(ringOf), IN: V3 = [0, 0.4, -0.1];

const plates = [
  ...m24Bow(25.4, 0, [{ id: 'bow_mg', name: 'Bow MG ball', mm: 25, mat: 'cast', lo: -0.83, hi: -0.55, v0: 0.15, v1: 0.75 }]),
  ...m24Sides(25.4, SIDE),
  ...both([
    plate('side_rear', 'hull', [m24Wall(floor, SPLIT), SIDE, m24Wall(K.side, K.step), m24Wall(K.edge, K.z1), m24Wall(K.low, K.z1), m24Wall(floor, K.end)], { mm: 19, name: 'Left engine side' }),
    plate('intake_side', 'hull', [[W, roof, roofZ], [K.x, roof, K.step], [K.x, K.foot, K.step]], { mm: 19, name: 'Engine deck side' }, [0, 1.3, 0]),
    plate('deck_front', 'hull', [[W, roof, roofZ], [K.x, K.foot, K.step], m24Wall(K.side, K.step)], { mm: 13, name: 'Engine deck side' }, [0, 0.8, -0.5]),
    plate('deck_side', 'hull', [m24Wall(K.side, K.step), [K.x, K.foot, K.step], [K.x, K.y1, K.z1]], { mm: 13, name: 'Engine deck side' }, [0, 0.6, -1.5]),
    plate('deck_tail', 'hull', [m24Wall(K.side, K.step), [K.x, K.y1, K.z1], m24Wall(K.edge, K.z1)], { mm: 13, name: 'Engine deck side' }, [0, 0.6, -1.5]),
  ]),
  plate('Upper rear plate', 'hull', [m24Wall(K.low, K.z1), m24Wall(K.edge, K.z1), [K.x, K.y1, K.z1], [-K.x, K.y1, K.z1], [-m24Half(K.edge), K.edge, K.z1], [-m24Half(K.low), K.low, K.z1]], { mm: 19 }),
  ...panel('Lower rear plate', 'hull', 'x', m24Edge(floor, K.end), m24Edge(K.low, K.z1), { mm: 19 }),
  ...ringDeck('ring_deck', 'hull', roof, [[W, roofZ], [along(K.grille), K.grille], [-along(K.grille), K.grille], [-W, roofZ], [-apex, apexZ], [apex, apexZ]], [0, PIVOT[2]], RING, { mm: 13, name: 'Hull roof' }),
  ...panel('Intake roof', 'hull', 'x', { y: roof, o: K.step, lo: -K.x, hi: K.x }, { y: roof, o: K.grille, lo: -along(K.grille), hi: along(K.grille) }, { mm: 13, name: 'Hull roof' }, [
    { id: 'inlet_grille', name: 'Radiator air inlet', mm: 6, mat: 'structural', ke: 5, lo: -0.6, hi: 0.6, v0: 0.12, v1: 0.6 },
  ]),
  ...panel('Intake rear', 'hull', 'x', { y: K.foot, o: K.step, lo: -K.x, hi: K.x }, { y: roof, o: K.step, lo: -K.x, hi: K.x }, { mm: 19, name: 'Engine deck' }, [], [0, 1.5, -1]),
  ...panel('Engine deck', 'hull', 'x', { y: K.y1, o: K.z1, lo: -K.x, hi: K.x }, { y: K.foot, o: K.step, lo: -K.x, hi: K.x }, { mm: 13 }, [
    { id: 'outlet_grille', name: 'Radiator air outlet', mm: 6, mat: 'structural', ke: 5, lo: -0.6, hi: 0.6, v0: 0.08, v1: 0.46 },
  ]),
  ...panel('Forward floor', 'hull', 'x', m24Edge(floor, 0), m24Edge(floor, foot), { mm: 13 }),
  ...panel('Rear floor', 'hull', 'x', m24Edge(floor, K.end), m24Edge(floor, 0), { mm: 9.5 }),

  ...turretBase(RING, 0.012, rings[0], { mm: 38, mat: 'cast' }, { mm: 13, hidden: true }),
  ...loftPlates('turret', 'turret', rings, (seg) => {
    const { side, k } = wall(seg, h);
    if (side === 'front') return { mm: 38, mat: 'cast', name: 'Turret front', hidden: true };
    if (side === 'rear') return { mm: 25.4, name: 'Turret rear', hidden: true };
    if (k < 2) return { mm: 38, mat: 'cast', name: 'Turret front', hidden: true };
    return { mm: 25.4, name: sideName(side, 'turret side'), hidden: true };
  }, IN),
  ...strips('turret_roof', 'turret', rings.at(-1)!.slice(0, h), () => ({ mm: 13, name: 'Turret roof', hidden: true }), IN),
  ...ringPlates('cupola', 'turret', [M24_CUPOLA.at[0], M24_CUPOLA.at[1] - 0.03, M24_CUPOLA.at[2]], M24_CUPOLA.r, 0.25, M24_CUPOLA.h + 0.01, 12, { mm: 25, mat: 'cast', name: "Commander's cupola", hidden: true }, 'y', { mm: 13, name: 'Cupola hatch', hidden: true }),
  ...bent('mantlet', 'gun', M24_MANTLET, 0.46, () => ({ mm: 38, mat: 'cast', name: 'Gun shield', hidden: true }), () => [], { mm: 38, mat: 'cast', name: 'Gun shield edge', hidden: true }),
];

export const m24: GroundDef = {
  kind: 'ground', id: 'm24', era: 'ww2', name: 'M24 Chaffee', short: 'M24', nation: 'USA', cls: 'light', cost: 110,
  blurb: 'Eighteen tonnes on wide tracks and torsion bars, driven by two Cadillac engines. A good scout with a stabilised 75 mm gun, thin all round and short of punch against heavy fronts.',
  tips: [
    'You see and move better than you fight. Take the flank, fire at a side, and be gone before the reply.',
    'The 75 mm goes through about 80 mm at 500 m. Leave the bow of a Panther or Tiger alone and wait for its side.',
    'Against it: every tank gun goes in anywhere, and its rounds lie in the floor under the turret.',
  ],
  dims: [3, 2.46, 5.03], paint: { base: 0x4b4d33, camo: [0x4b4d33, 0x4b4d33], roughness: 0.82, metal: 0.05 },
  crew: [
    crew('driver', 'Driver', 'hull', [0.5, 0.95, 1.2], [0.5, 0.95, 0.6]),
    crew('radio', 'Assistant driver', 'hull', [-0.5, 0.95, 1.2], [0.5, 0.95, 0.6]),
    crew('gunner', 'Gunner', 'turret', [0.38, 0.02, 0.24], [0.4, 1, 0.4]),
    crew('commander', 'Commander', 'turret', [0.34, 0.08, -0.22], [0.42, 1.08, 0.42]),
    crew('loader', 'Loader', 'turret', [-0.38, 0.04, -0.08], [0.44, 1.12, 0.5]),
  ],
  modules: [
    mod('engine', 'engine', 'Twin Cadillac 44T24', 'hull', [0, 0.86, -1.58], [1.2, 0.54, 0.96], 85),
    mod('transmission', 'transmission', 'Controlled differential', 'hull', [0, 0.88, 1.88], [1.3, 0.38, 0.5], 75),
    mod('radiator', 'radiator', 'Radiators and fan', 'hull', [0, 1.06, -0.98], [1.2, 0.62, 0.18], 35),
    mod('fuel_l', 'fuel', 'Left fuel tank', 'hull', [0.8, 1.0, -1.72], [0.28, 0.36, 0.96], 45),
    mod('fuel_r', 'fuel', 'Right fuel tank', 'hull', [-0.8, 1.0, -1.72], [0.28, 0.36, 0.96], 45),
    mod('ammo_floor_l', 'ammo', 'Left wet bins in the floor', 'hull', [0.44, 0.66, 0.42], [0.56, 0.32, 0.76], 80, { rounds: 21, order: 1 }),
    mod('ammo_floor_r', 'ammo', 'Right wet bins in the floor', 'hull', [-0.44, 0.66, 0.32], [0.56, 0.32, 0.96], 80, { rounds: 27, order: 0 }),
    mod('breech', 'breech', '75 mm M6 breech', 'gun', [0, 0.02, -0.5], [0.3, 0.24, 0.76], 65),
    barrel(0.31, MUZZLE, 0.14, 50),
    mod('traverse', 'traverse', 'Hydraulic traverse', 'turret', [0.62, 0.3, 0.4], [0.14, 0.2, 0.2], 35),
    mod('elevation', 'elevation', 'Elevation gear and gyro', 'turret', [0.2, 0.18, 0.56], [0.12, 0.22, 0.22], 35),
    mod('optics', 'optics', 'M71 telescope', 'gun', [0.28, 0.115, 0.1], [0.09, 0.1, 0.4], 20),
    ...tracks(M24_GAUGE, M24_TRACK, 1.05, 4.86, 60),
  ],
  plates,
  weapons: [
    cannon('main', '75 mm M6', MUZZLE, [{ shell: M61, count: 26 }, { shell: M48_HE, count: 14 }, { shell: M72, count: 8 }], 4.8, 0.55),
    m1919([-0.28, -0.1, 0.42], 3750),
    m2hb([-0.12, 1.21, 0.28], 440),
  ],
  massT: 18.4, powerHp: 296, topKmh: 56, reverseKmh: 24, hullTraverseDegS: 40, neutralSteer: false,
  running: { gauge: M24_GAUGE, contactLength: 2.87, trackWidth: M24_TRACK, wheelRadius: 0.324, wheelCount: 5, clearance: floor },
  turret: { pivot: PIVOT, traverseDegS: 24 },
  gun: { pivot: GUN, elevMin: -10, elevMax: 15, elevDegS: 8, barrelLength: MUZZLE, barrelRadius: 0.055, stabilizer: 'vertical' },
  optics: { zooms: [3, 5], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 2,
};
