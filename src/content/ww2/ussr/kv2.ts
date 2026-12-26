import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate } from '../../blueprint.ts';
import { cannon, dt, G530, OF530, PB35 } from '../rounds.ts';
import { arc, barrel, bent, both, crew, facetTop, loftPlates, mod, panel, ringDeck, ringOf, sideName, strips, tracks, turretBase, wall, type Edge, type Half, type Section } from '../shape.ts';

const PIVOT: V3 = [0, 1.7, 0.22], GUN: V3 = [0, 0.6, 0.9], RING = 0.77, MUZZLE = 2.12, W = 0.93;
const FOOT: Half = [[0.62, 1.26], [0.97, 0.6], [0.97, -1.3]];
export const KV2_TURRET: Section[] = [{ y: 0.05, pts: FOOT }, facetTop(FOOT, 0.05, 1.41, [0.22, 0.29, 0.29, 0.24], [1.46, 1.46, 1.46])];
export const KV2_MANTLET = arc(0.58, -44, 46, 7);
const h = 3, rings = KV2_TURRET.map(ringOf), IN: V3 = [0, 0.7, 0];
const NOSE: [number, number][] = [[0.43, 2.4], [0.6, 2.73], [1, 2.92], [1.3, 2.2], [1.7, 1.97]];
const TAIL: [number, number][] = [[0.43, -2.45], [0.72, -2.85], [1.02, -3.02], [1.3, -3.04], [1.58, -2.75], [1.7, -1.75]];
const e = (p: [number, number]): Edge => ({ y: p[0], o: p[1], lo: -W, hi: W });
const side = (pts: [number, number][]): V3[] => pts.map((p): V3 => [W, p[0], p[1]]);

const plates = [
  ...panel('Lower nose', 'hull', 'x', e(NOSE[0]!), e(NOSE[1]!), { mm: 40 }),
  ...panel('Nose plate', 'hull', 'x', e(NOSE[1]!), e(NOSE[2]!), { mm: 75 }),
  ...panel('Glacis', 'hull', 'x', e(NOSE[2]!), e(NOSE[3]!), { mm: 40 }),
  ...panel("Driver's plate", 'hull', 'x', e(NOSE[3]!), e(NOSE[4]!), { mm: 75 }, [
    { id: 'visor', name: "Driver's visor", mm: 60, ke: 0.9, lo: -0.2, hi: 0.2, v0: 0.25, v1: 0.75 },
    { id: 'bow_mg', name: 'Bow MG ball', mm: 60, mat: 'cast', lo: 0.38, hi: 0.72, v0: 0.12, v1: 0.88 },
  ]),
  ...both([
    plate('lower_side', 'hull', side([NOSE[0]!, NOSE[1]!, NOSE[2]!, NOSE[3]!, TAIL[3]!, TAIL[2]!, TAIL[1]!, TAIL[0]!]), { mm: 75, name: 'Left lower side' }),
    plate('upper_side', 'hull', side([NOSE[3]!, NOSE[4]!, TAIL[5]!, TAIL[4]!, TAIL[3]!]), { mm: 75, name: 'Left upper side' }),
  ]),
  ...panel('Lower rear', 'hull', 'x', e(TAIL[0]!), e(TAIL[1]!), { mm: 60 }),
  ...panel('Rear plate', 'hull', 'x', e(TAIL[1]!), e(TAIL[2]!), { mm: 70 }),
  ...panel('Rear overhang', 'hull', 'x', e(TAIL[2]!), e(TAIL[3]!), { mm: 60 }),
  ...panel('Upper rear', 'hull', 'x', e(TAIL[3]!), e(TAIL[4]!), { mm: 60 }),
  ...panel('Rear deck', 'hull', 'x', e(TAIL[4]!), e(TAIL[5]!), { mm: 30 }, [
    { id: 'fan_grille', name: 'Fan outlet grille', mm: 8, mat: 'structural', ke: 4.5, lo: -0.8, hi: 0.8, v0: 0.06, v1: 0.3 },
  ]),
  ...panel('Engine deck', 'hull', 'x', e(TAIL[5]!), { y: 1.7, o: -0.68, lo: -W, hi: W }, { mm: 30 }, [
    { id: 'grille_l', name: 'Left intake grille', mm: 8, mat: 'structural', ke: 4.5, lo: 0.5, hi: 0.86, v0: 0.1, v1: 0.8 },
    { id: 'grille_r', name: 'Right intake grille', mm: 8, mat: 'structural', ke: 4.5, lo: -0.86, hi: -0.5, v0: 0.1, v1: 0.8 },
  ]),
  ...ringDeck('ring_deck', 'hull', 1.7, [[W, 1.14], [W, -0.68], [-W, -0.68], [-W, 1.14]], [0, PIVOT[2]], RING, { mm: 40, name: 'Hull roof' }),
  ...panel('Hull roof', 'hull', 'x', { y: 1.7, o: 1.14, lo: -W, hi: W }, e(NOSE[4]!), { mm: 40 }, [
    { id: 'driver_hatch', name: 'Hull crew hatch', mm: 30, lo: 0.26, hi: 0.78, v0: 0.2, v1: 0.84 },
  ]),
  ...panel('Hull floor', 'hull', 'x', e(TAIL[0]!), e(NOSE[0]!), { mm: 35 }),

  ...turretBase(RING, 0.05, rings[0]!, { mm: 75 }, { mm: 30 }),
  ...loftPlates('turret', 'turret', rings, (seg) => {
    const { side: s, k } = wall(seg, h);
    if (s === 'front') return { mm: 75, name: 'Turret front' };
    if (s === 'rear') return { mm: 75, name: 'Turret rear and door' };
    return { mm: 75, name: k === 0 ? sideName(s, 'turret cheek') : sideName(s, 'turret side') };
  }, IN),
  ...strips('turret_roof', 'turret', rings[1]!.slice(0, h), () => ({ mm: 30, name: 'Turret roof' }), IN),
  ...bent('mantlet', 'gun', KV2_MANTLET, 0.44, () => ({ mm: 110, mat: 'cast', name: 'Mantlet', hidden: true }), () => [], { mm: 90, mat: 'cast', name: 'Mantlet side', hidden: true }),
];

export const kv2: GroundDef = {
  kind: 'ground', id: 'kv2', era: 'ww2', name: 'KV-2', short: 'KV-2', nation: 'USSR', cls: 'heavy', cost: 135,
  blurb: 'A six-man fortress built around a 152 mm howitzer. One hit from its 40 kg high-explosive shell ends most arguments, and then you have half a minute to think about your next one.',
  tips: [
    'Aim high-explosive at roofs, turret undersides and open tops. Blast does what penetration cannot.',
    'Fire, then hide. The reload is brutal and the turret is a barn door on a slow crank.',
    'Against it: the walls are only 75 mm and close to vertical. Any good gun gets through; just do not be there when it is loaded.',
  ],
  dims: [3.32, 3.25, 6.95], paint: { base: 0x434b31, camo: [0x434b31, 0x434b31], roughness: 0.8, metal: 0.07 },
  crew: [
    crew('driver', 'Driver', 'hull', [0, 1.06, 1.42], [0.5, 1.08, 0.62]),
    crew('radio', 'Radio operator', 'hull', [0.55, 1.06, 1.36], [0.46, 1.08, 0.6]),
    crew('gunner', 'Gunner', 'turret', [0.36, 0.35, 0.22], [0.44, 1.2, 0.46]),
    crew('commander', 'Commander', 'turret', [-0.36, 0.4, 0.22], [0.44, 1.25, 0.46]),
    crew('loader', 'Loader', 'turret', [-0.34, 0.4, -0.28], [0.46, 1.5, 0.46]),
    crew('loader', 'Breech operator', 'turret', [0.34, 0.4, -0.28], [0.46, 1.5, 0.46], 'loader2'),
  ],
  modules: [
    mod('engine', 'engine', 'V-2K diesel', 'hull', [0, 1.02, -1.35], [0.85, 0.85, 1.1], 120),
    mod('transmission', 'transmission', 'Gearbox and clutches', 'hull', [0, 0.95, -2.3], [1.4, 0.65, 0.6], 80),
    mod('radiator', 'radiator', 'Radiators', 'hull', [0, 1.56, -1.25], [1.5, 0.16, 0.9], 35),
    mod('fuel_l', 'fuel', 'Left fuel tank', 'hull', [0.72, 1.3, 0.35], [0.3, 0.55, 1], 55),
    mod('fuel_r', 'fuel', 'Right fuel tank', 'hull', [-0.72, 1.3, 0.35], [0.3, 0.55, 1], 55),
    mod('ammo_bustle', 'ammo', 'Turret rear racks', 'turret', [0, 0.45, -1.02], [1.2, 0.6, 0.3], 60, { rounds: 10, order: 2 }),
    mod('ammo_charges', 'ammo', 'Charge bins', 'turret', [0.6, 0.85, -0.75], [0.22, 0.4, 0.5], 40, { rounds: 6, order: 1 }),
    mod('ammo_floor', 'ammo', 'Floor boxes', 'hull', [0, 0.62, 0.3], [1.3, 0.32, 1.4], 60, { rounds: 20, order: 0 }),
    mod('breech', 'breech', 'M-10T breech', 'gun', [0, 0, -0.4], [0.5, 0.5, 1], 100),
    barrel(0.58, MUZZLE, 0.3, 90),
    mod('traverse', 'traverse', 'Turret traverse', 'turret', [0.62, 0.14, 0.1], [0.16, 0.24, 0.26], 45),
    mod('elevation', 'elevation', 'Elevation gear', 'turret', [0.3, 0.35, 0.68], [0.12, 0.3, 0.26], 45),
    mod('optics', 'optics', 'T-5 sight', 'turret', [0.42, 1.2, 0.5], [0.12, 0.4, 0.14], 20),
    ...tracks(2.62, 0.7, 1.05, 6.3, 95),
  ],
  plates,
  weapons: [
    cannon('main', '152 mm M-10T', MUZZLE, [{ shell: OF530, count: 20 }, { shell: G530, count: 10 }, { shell: PB35, count: 6 }], 25, 0.95),
    dt([-0.32, 0.06, 0.62], 2079),
  ],
  massT: 52, powerHp: 600, topKmh: 34, reverseKmh: 7, hullTraverseDegS: 17, neutralSteer: false,
  running: { gauge: 2.62, contactLength: 4.33, trackWidth: 0.7, wheelRadius: 0.3, wheelCount: 6, clearance: 0.43 },
  turret: { pivot: PIVOT, traverseDegS: 7 },
  gun: { pivot: GUN, elevMin: -5, elevMax: 12, elevDegS: 3, barrelLength: MUZZLE, barrelRadius: 0.13, stabilizer: 'none' },
  optics: { zooms: [2.5, 4], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 2,
};
