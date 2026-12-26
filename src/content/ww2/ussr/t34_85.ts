import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate, ringPlates } from '../../blueprint.ts';
import { BR365, BR365P, cannon, dt, O365K } from '../rounds.ts';
import { arc, barrel, bent, crew, loftPlates, mod, panel, ringDeck, ringOf, sideName, strips, tracks, turretBase, wall, type Section } from '../shape.ts';
import { T34_RUNNING, t34Drive, t34EngineDeck, t34Flanks, t34Floor, t34HalfW, t34Tail } from './t34.ts';

const PIVOT: V3 = [0, 1.58, 0.42], GUN: V3 = [0, 0.38, 0.72], RING = 0.8, MUZZLE = 3.92;
export const T34_TURRET: Section[] = [
  { y: 0.02, pts: [[0.4, 1], [0.74, 0.76], [0.94, 0.25], [0.96, -0.38], [0.84, -0.98], [0.5, -1.38]] },
  { y: 0.26, pts: [[0.42, 1.08], [0.8, 0.82], [1, 0.25], [1.01, -0.42], [0.88, -1.08], [0.52, -1.5]] },
  { y: 0.58, pts: [[0.4, 0.95], [0.7, 0.72], [0.89, 0.22], [0.9, -0.42], [0.78, -1.04], [0.46, -1.44]] },
  { y: [0.74, 0.76, 0.8, 0.82, 0.8, 0.77], pts: [[0.36, 0.72], [0.58, 0.54], [0.78, 0.16], [0.79, -0.4], [0.67, -0.98], [0.4, -1.35]] },
];
export const T34_MANTLET = arc(0.5, -34, 36, 5);
const h = 6;
const rings = T34_TURRET.map(ringOf);
const IN: V3 = [0, 0.4, -0.2];
const deckW = t34HalfW(1.58), tailW = t34HalfW(1.5);

const plates = [
  ...panel('Upper glacis', 'hull', 'x', { y: 0.99, o: 2.98, lo: -1.42, hi: 1.42 }, { y: 1.58, o: 1.96, lo: -deckW, hi: deckW }, { mm: 45 }, [
    { id: 'driver_hatch', name: "Driver's hatch", mm: 45, mat: 'cast', ke: 0.9, lo: 0.14, hi: 0.74, v0: 0.3, v1: 0.88 },
    { id: 'bow_mg', name: 'Bow MG ball', mm: 40, mat: 'cast', lo: -0.66, hi: -0.3, v0: 0.4, v1: 0.78 },
  ]),
  ...panel('Lower front plate', 'hull', 'x', { y: 0.4, o: 2.2, lo: -0.9, hi: 0.9 }, { y: 0.99, o: 2.98, lo: -0.9, hi: 0.9 }, { mm: 45 }),
  ...t34Flanks(
    plate('upper_side', 'hull', [[1.42, 0.99, 2.98], [deckW, 1.58, 1.96], [deckW, 1.58, -0.55], [tailW, 1.5, -2.42], [1.42, 0.99, -2.97]], { mm: 45, name: 'Left upper side' }),
    [[0.4, 2.2], [0.99, 2.98]],
  ),
  ...t34Tail(),
  plate('fore_deck', 'hull', [[deckW, 1.58, 1.96], [-deckW, 1.58, 1.96], [-deckW, 1.58, 1.3], [deckW, 1.58, 1.3]], { mm: 20, name: 'Hull roof' }),
  ...ringDeck('ring_deck', 'hull', 1.58, [[deckW, 1.3], [deckW, -0.55], [-deckW, -0.55], [-deckW, 1.3]], [0, PIVOT[2]], RING, { mm: 20, name: 'Hull roof' }),
  ...t34EngineDeck(),
  ...t34Floor(),

  ...turretBase(RING, 0.02, rings[0], { mm: 45 }, { mm: 20, mat: 'cast', hidden: true }),
  ...loftPlates('turret', 'turret', rings, (seg) => {
    const { side, k } = wall(seg, h);
    if (side === 'front') return { mm: 45, mat: 'cast', name: 'Gun aperture', hidden: true };
    if (side === 'rear') return { mm: 52, mat: 'cast', name: 'Turret rear', hidden: true };
    if (k === 0) return { mm: 90, mat: 'cast', name: 'Turret front', hidden: true };
    if (k === 4) return { mm: 52, mat: 'cast', name: sideName(side, 'bustle wall'), hidden: true };
    return { mm: 75, mat: 'cast', name: sideName(side, 'turret side'), hidden: true };
  }, IN),
  ...strips('turret_roof', 'turret', rings[3]!.slice(0, h), () => ({ mm: 20, name: 'Turret roof', hidden: true }), IN),
  ...ringPlates('cupola', 'turret', [0.38, 0.8, -0.38], 0.37, 0.33, 0.22, 12, { mm: 90, mat: 'cast', name: "Commander's cupola", hidden: true }, 'y', { mm: 20, name: 'Cupola hatch', hidden: true }),
  ...bent('mantlet', 'gun', T34_MANTLET, 0.37, () => ({ mm: 90, mat: 'cast', name: 'Gun mantlet', hidden: true }), () => [], { mm: 60, mat: 'cast', name: 'Mantlet side', hidden: true }),
];

export const t34_85: GroundDef = {
  kind: 'ground', id: 't34_85', era: 'ww2', name: 'T-34-85', short: 'T-34-85', nation: 'USSR', cls: 'medium', cost: 165,
  blurb: 'A fast medium with sloped 45 mm plate all round and a hard-hitting 85 mm gun in a three-man cast turret. It wins by arriving first and shooting from the side.',
  tips: [
    'Your glacis shrugs off light guns but not a 75 or 88 mm: angle a little and never sit still at long range.',
    'Fuel and shells line the hull sides. Keep the nose pointed at the threat.',
    'Against it: aim for the turret ring and the flat lower side between the road wheels.',
  ],
  dims: [3, 2.72, 6.1], paint: { base: 0x434a31, camo: [0x434a31, 0x434a31], roughness: 0.8, metal: 0.05 },
  crew: [
    crew('driver', 'Driver', 'hull', [0.42, 0.95, 1.5], [0.5, 1, 0.6]),
    crew('radio', 'Radio operator', 'hull', [-0.42, 0.95, 1.45], [0.5, 1, 0.6]),
    crew('gunner', 'Gunner', 'turret', [0.39, 0.02, 0.25], [0.44, 1.05, 0.46]),
    crew('loader', 'Loader', 'turret', [-0.42, -0.02, 0], [0.44, 1.2, 0.5]),
    crew('commander', 'Commander', 'turret', [0.35, 0.28, -0.32], [0.44, 1.2, 0.42]),
  ],
  modules: [
    ...t34Drive(),
    mod('fuel_l', 'fuel', 'Left fuel tank', 'hull', [0.97, 1.16, 0.1], [0.28, 0.3, 1.3], 45),
    mod('fuel_r', 'fuel', 'Right fuel tank', 'hull', [-0.97, 1.16, 0.1], [0.28, 0.3, 1.3], 45),
    mod('fuel_rear', 'fuel', 'Engine bay fuel tank', 'hull', [0.66, 0.78, -1.2], [0.36, 0.6, 1], 45),
    mod('ammo_bustle', 'ammo', 'Bustle ready rack', 'turret', [0, 0.4, -1.12], [0.9, 0.46, 0.34], 45, { rounds: 16, order: 3 }),
    mod('ammo_side', 'ammo', 'Right wall rack', 'hull', [-0.72, 0.86, 0.55], [0.22, 0.4, 0.8], 45, { rounds: 8, order: 2 }),
    mod('ammo_floor', 'ammo', 'Floor boxes', 'hull', [0, 0.54, 0.35], [1.1, 0.22, 1.3], 55, { rounds: 36, order: 1 }),
    mod('breech', 'breech', 'ZiS-S-53 breech', 'gun', [0, 0, -0.42], [0.36, 0.38, 0.9], 80),
    barrel(0.5, MUZZLE, 0.17),
    mod('traverse', 'traverse', 'Turret traverse', 'turret', [0.72, 0.16, 0.24], [0.14, 0.24, 0.24], 45),
    mod('elevation', 'elevation', 'Elevation gear', 'turret', [0.24, 0.22, 0.55], [0.12, 0.26, 0.24], 40),
    mod('optics', 'optics', 'TSh-16 sight', 'gun', [0.27, 0.02, 0.2], [0.09, 0.1, 0.4], 20),
    ...tracks(2.45, 0.5, 0.95, 5.7, 75),
  ],
  plates,
  weapons: [
    cannon('main', '85 mm ZiS-S-53', MUZZLE, [{ shell: BR365, count: 36 }, { shell: O365K, count: 18 }, { shell: BR365P, count: 6, limited: true }], 7.2, 0.62),
    dt([-0.25, 0.02, 0.62], 1890),
  ],
  massT: 32.2, powerHp: 500, topKmh: 54, reverseKmh: 8, hullTraverseDegS: 34, neutralSteer: false,
  running: T34_RUNNING,
  turret: { pivot: PIVOT, traverseDegS: 25 },
  gun: { pivot: GUN, elevMin: -5, elevMax: 22, elevDegS: 6, barrelLength: MUZZLE, barrelRadius: 0.075, stabilizer: 'none' },
  optics: { zooms: [2, 4], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 2,
};
