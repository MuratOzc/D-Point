import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate } from '../../blueprint.ts';
import { cannon, dt, G530, OF530, PB35 } from '../rounds.ts';
import { arc, barrel, bent, both, crew, loftPlates, mod, panel, ringDeck, ringOf, sideName, strips, tracks, turretBase, wall, type Edge, type Half, type Section } from '../shape.ts';

const PIVOT: V3 = [0, 1.61, 0.2], GUN: V3 = [0, 0.88, 0.82], RING = 0.77, MUZZLE = 2.6, W = 0.93, ROOF = 1.61;
const FLANK: Half = [[0.65, 1.005], [0.72, 0.77], [0.79, 0.5], [0.85, 0.18], [0.88, -0.15], [0.885, -0.5], [0.875, -1.02]];
const FOOT: Half = [...FLANK, [0.6, -1.02]], BODY: Half = [...FLANK, [0.845, -1.64]];
export const KV2_TURRET: Section[] = [{ y: 0.085, pts: FOOT }, { y: 0.235, pts: FOOT }, { y: 0.235, pts: BODY }, { y: 1.415, pts: BODY }];
export const KV2_SHIELD = arc(0.68, -55, 42, 8);
export const KV2_BOX: [y: number, z: number, left: number, right: number][] = [[0.21, 1.1, 0.3, -0.15], [0, 1.15, 0.3, -0.24], [-0.2, 1.15, 0.3, -0.3], [-0.45, 1.07, 0.25, -0.22]];
const h = 8, rings = KV2_TURRET.map(ringOf), IN: V3 = [0, 0.7, 0];
export const KV2_NOSE: [number, number][] = [[0.43, 2.86], [0.5, 2.94], [0.7, 3.01], [0.85, 3.04], [1, 3.045], [1.06, 2.99], [1.33, 2.21], [ROOF, 1.99]];
export const KV2_TAIL: [number, number][] = [[0.41, -2.84], [0.5, -2.95], [0.66, -3.02], [0.85, -3.06], [1.06, -3.1], [1.06, -2.92], [1.19, -2.92], [1.17, -3.25], [1.29, -3.29], [1.41, -3.21], [1.5, -3.05], [1.53, -2.92], [ROOF, -1.9]];
const NOSE = KV2_NOSE, TAIL = KV2_TAIL;
const e = (p: [number, number]): Edge => ({ y: p[0], o: p[1], lo: -W, hi: W });
const side = (pts: [number, number][]): V3[] => pts.map((p): V3 => [W, p[0], p[1]]);
const NOSE_ID = ['Nose floor bend', 'Lower nose', 'Middle nose', 'Nose strip', 'Nose plate'], NOSE_MM = [40, 40, 75, 75, 75];
const TAIL_ID = ['Rear floor bend', 'Lower rear', 'Rear plate', 'Upper rear plate', 'Slot sill', 'Air slot', 'Overhang underside', 'Rear overhang', 'Upper rear', 'Rear bend', 'Rear deck edge'], TAIL_MM = [60, 60, 70, 70, 60, 60, 60, 60, 60, 60, 60];
const under: V3 = [0, 2, 0], BACK = 0.5;

const plates = [
  ...NOSE_ID.flatMap((id, i) => panel(id, 'hull', 'x', e(NOSE[i]!), e(NOSE[i + 1]!), { mm: NOSE_MM[i]! })),
  ...panel('Glacis', 'hull', 'x', e(NOSE[5]!), e(NOSE[6]!), { mm: 40 }),
  ...panel("Driver's plate", 'hull', 'x', e(NOSE[6]!), e(NOSE[7]!), { mm: 75 }, [
    { id: 'visor', name: "Driver's visor", mm: 60, ke: 0.9, lo: -0.16, hi: 0.16, v0: 0.04, v1: 0.5 },
    { id: 'bow_mg', name: 'Bow MG ball', mm: 60, mat: 'cast', lo: 0.31, hi: 0.61, v0: 0.04, v1: 0.88 },
  ]),
  ...both([
    plate('lower_side', 'hull', side([...NOSE.slice(0, 6), ...TAIL.slice(0, 5).reverse()]), { mm: 75, name: 'Left lower side' }),
    plate('middle_side', 'hull', side([NOSE[5]!, NOSE[6]!, [1.33, -2.92], TAIL[5]!]), { mm: 75, name: 'Left lower side' }),
    plate('upper_side', 'hull', side([NOSE[6]!, NOSE[7]!, TAIL[12]!, TAIL[11]!, [1.33, -2.92]]), { mm: 75, name: 'Left upper side' }),
    plate('tail_side', 'hull', side(TAIL.slice(6, 12)), { mm: 75, name: 'Left upper side' }),
  ]),
  ...TAIL_ID.flatMap((id, i) => panel(id, 'hull', 'x', e(TAIL[i]!), e(TAIL[i + 1]!), { mm: TAIL_MM[i]! }, i === 6 ? [{ id: 'fan_grille', name: 'Fan outlet grille', mm: 8, mat: 'structural', ke: 4.5, lo: -0.8, hi: 0.8, v0: 0.1, v1: 0.9 }] : [], i === 6 ? under : undefined)),
  ...panel('Rear deck', 'hull', 'x', e(TAIL[11]!), e(TAIL[12]!), { mm: 30 }),
  ...panel('Engine deck', 'hull', 'x', e(TAIL[12]!), { y: ROOF, o: -0.7, lo: -W, hi: W }, { mm: 30 }, [
    { id: 'grille_l', name: 'Left intake grille', mm: 8, mat: 'structural', ke: 4.5, lo: 0.5, hi: 0.86, v0: 0.1, v1: 0.8 },
    { id: 'grille_r', name: 'Right intake grille', mm: 8, mat: 'structural', ke: 4.5, lo: -0.86, hi: -0.5, v0: 0.1, v1: 0.8 },
  ]),
  ...ringDeck('ring_deck', 'hull', ROOF, [[W, 1.14], [W, -0.7], [-W, -0.7], [-W, 1.14]], [0, PIVOT[2]], RING, { mm: 40, name: 'Hull roof' }),
  ...panel('Hull roof', 'hull', 'x', { y: ROOF, o: 1.14, lo: -W, hi: W }, e(NOSE[7]!), { mm: 40 }, [
    { id: 'driver_hatch', name: 'Hull crew hatch', mm: 30, lo: 0.26, hi: 0.78, v0: 0.2, v1: 0.84 },
  ]),
  ...panel('Hull floor', 'hull', 'x', e(TAIL[0]!), e(NOSE[0]!), { mm: 35 }),

  ...turretBase(RING, 0.085, rings[0]!, { mm: 75 }, { mm: 30 }),
  ...loftPlates('turret', 'turret', rings, (seg, level) => {
    if (level === 1) return null;
    const { side: s } = wall(seg, h);
    if (s === 'front') return { mm: 75, name: 'Turret front' };
    if (s === 'rear' || (level === 0 && seg % (h * 2 - 2) === h - 2)) return { mm: 75, name: 'Turret rear and door' };
    return { mm: 75, name: sideName(s, 'turret side') };
  }, IN),
  plate('bustle_floor', 'turret', [rings[1]![h - 2]!, rings[1]![h + 1]!, rings[2]![h]!, rings[2]![h - 1]!], { mm: 30, name: 'Turret underside' }, IN),
  ...strips('turret_roof', 'turret', rings[3]!.slice(0, h), () => ({ mm: 30, name: 'Turret roof' }), IN),
  ...bent('mantlet', 'gun', KV2_SHIELD.slice(0, 3), 0.33, () => ({ mm: 110, mat: 'cast', name: 'Mantlet', hidden: true })),
  ...bent('mantlet_top', 'gun', KV2_SHIELD.slice(6), 0.33, () => ({ mm: 110, mat: 'cast', name: 'Mantlet', hidden: true })),
  ...KV2_BOX.slice(1).flatMap(([y, z, l, r], i) => {
    const [Y, Z, L, R] = KV2_BOX[i]!, c: V3 = [0, -0.1, 0.8];
    return [
      plate(`mantlet_box_${i}`, 'gun', [[l, y, z], [r, y, z], [R, Y, Z], [L, Y, Z]], { mm: 110, name: 'Mantlet' }, c),
      plate(`mantlet_box_${i}_l`, 'gun', [[l, y, z], [L, Y, Z], [L, Y, BACK], [l, y, BACK]], { mm: 90, name: 'Mantlet side' }, c),
      plate(`mantlet_box_${i}_r`, 'gun', [[r, y, z], [R, Y, Z], [R, Y, BACK], [r, y, BACK]], { mm: 90, name: 'Mantlet side' }, c),
    ];
  }),
  plate('mantlet_box_top', 'gun', [[0.3, 0.21, 1.1], [-0.15, 0.21, 1.1], [-0.15, 0.21, BACK], [0.3, 0.21, BACK]], { mm: 90, name: 'Mantlet top' }, [0, 0, 0.8]),
  plate('mantlet_box_foot', 'gun', [[0.25, -0.45, 1.07], [-0.22, -0.45, 1.07], [-0.22, -0.45, BACK], [0.25, -0.45, BACK]], { mm: 90, name: 'Mantlet underside' }, [0, 0, 0.8]),
];

export const kv2: GroundDef = {
  kind: 'ground', id: 'kv2', era: 'ww2', name: 'KV-2', short: 'KV-2', nation: 'USSR', cls: 'heavy', cost: 135,
  blurb: 'A six-man fortress built around a 152 mm howitzer. One hit from its 40 kg high-explosive shell ends most arguments, and then you have half a minute to think about your next one.',
  tips: [
    'Aim high-explosive at roofs, turret undersides and open tops. Blast does what penetration cannot.',
    'Fire, then hide. The reload is brutal and the turret is a barn door on a slow crank.',
    'Against it: the walls are only 75 mm and close to vertical. Any good gun gets through; just do not be there when it is loaded.',
  ],
  dims: [3.32, 3.24, 6.95], paint: { base: 0x434b31, camo: [0x434b31, 0x434b31], roughness: 0.8, metal: 0.07 },
  crew: [
    crew('driver', 'Driver', 'hull', [0, 1.03, 1.42], [0.5, 1.08, 0.62]),
    crew('radio', 'Radio operator', 'hull', [0.55, 1.03, 1.36], [0.46, 1.08, 0.6]),
    crew('gunner', 'Gunner', 'turret', [0.36, 0.35, 0.22], [0.44, 1.2, 0.46]),
    crew('commander', 'Commander', 'turret', [-0.36, 0.4, 0.22], [0.44, 1.25, 0.46]),
    crew('loader', 'Loader', 'turret', [-0.34, 0.4, -0.28], [0.46, 1.5, 0.46]),
    crew('loader', 'Breech operator', 'turret', [0.34, 0.4, -0.28], [0.46, 1.5, 0.46], 'loader2'),
  ],
  modules: [
    mod('engine', 'engine', 'V-2K diesel', 'hull', [0, 1.02, -1.35], [0.85, 0.85, 1.1], 120),
    mod('transmission', 'transmission', 'Gearbox and clutches', 'hull', [0, 0.95, -2.3], [1.4, 0.65, 0.6], 80),
    mod('radiator', 'radiator', 'Radiators', 'hull', [0, 1.5, -1.25], [1.5, 0.12, 0.9], 35),
    mod('fuel_l', 'fuel', 'Left fuel tank', 'hull', [0.72, 1.3, 0.35], [0.3, 0.55, 1], 55),
    mod('fuel_r', 'fuel', 'Right fuel tank', 'hull', [-0.72, 1.3, 0.35], [0.3, 0.55, 1], 55),
    mod('ammo_bustle', 'ammo', 'Turret rear racks', 'turret', [0, 0.62, -1.38], [1.2, 0.6, 0.36], 60, { rounds: 10, order: 2 }),
    mod('ammo_charges', 'ammo', 'Charge bins', 'turret', [0.6, 0.85, -0.75], [0.22, 0.4, 0.5], 40, { rounds: 6, order: 1 }),
    mod('ammo_floor', 'ammo', 'Floor boxes', 'hull', [0, 0.62, 0.3], [1.3, 0.32, 1.4], 60, { rounds: 20, order: 0 }),
    mod('breech', 'breech', 'M-10T breech', 'gun', [0, 0, -0.4], [0.5, 0.5, 1], 100),
    barrel(1.16, MUZZLE, 0.26, 90),
    mod('traverse', 'traverse', 'Turret traverse', 'turret', [0.62, 0.14, 0.1], [0.16, 0.24, 0.26], 45),
    mod('elevation', 'elevation', 'Elevation gear', 'turret', [0.4, 0.5, 0.66], [0.12, 0.3, 0.26], 45),
    mod('optics', 'optics', 'T-5 sight', 'turret', [0.46, 1.12, 0.6], [0.12, 0.4, 0.14], 20),
    ...tracks(2.62, 0.7, 1.2, 6.5, 95, -0.07),
  ],
  plates,
  weapons: [
    cannon('main', '152 mm M-10T', MUZZLE, [{ shell: OF530, count: 20 }, { shell: G530, count: 10 }, { shell: PB35, count: 6 }], 25, 0.95),
    dt([0.2, 0.13, 1.16], 2079),
  ],
  massT: 52, powerHp: 600, topKmh: 34, reverseKmh: 7, hullTraverseDegS: 17, neutralSteer: false,
  running: { gauge: 2.62, contactLength: 4.33, trackWidth: 0.7, wheelRadius: 0.3, wheelCount: 6, clearance: 0.43 },
  turret: { pivot: PIVOT, traverseDegS: 7 },
  gun: { pivot: GUN, elevMin: -5, elevMax: 12, elevDegS: 3, barrelLength: MUZZLE, barrelRadius: 0.13, stabilizer: 'none' },
  optics: { zooms: [2.5, 4], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 2,
};
