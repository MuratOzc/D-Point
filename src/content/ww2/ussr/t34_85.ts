import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate, ringPlates } from '../../blueprint.ts';
import { BR365, BR365P, cannon, dt, O365K } from '../rounds.ts';
import { arc, barrel, bent, crew, loftPlates, mod, panel, ringDeck, ringOf, sideName, strips, tracks, turretBase, wall, type Section } from '../shape.ts';
import { T34_RUNNING, T34H, t34Drive, t34EngineDeck, t34Flanks, t34Floor, t34HalfW, t34Tail } from './t34.ts';

const PIVOT: V3 = [0, 1.58, 0.5], GUN: V3 = [0, 0.38, 0.64], RING = 0.8, MUZZLE = 3.92;
export const T34_TURRET: Section[] = [
  { y: 0.02, pts: [[0.36, 1.01], [0.46, 0.99], [0.72, 0.81], [0.92, 0.27], [0.92, -0.38], [0.71, -0.74], [0.42, -0.9]] },
  { y: 0.17, pts: [[0.36, 1.03], [0.47, 1.01], [0.73, 0.83], [0.93, 0.27], [0.93, -0.4], [0.74, -0.8], [0.45, -1]] },
  { y: 0.23, pts: [[0.385, 1.12], [0.445, 1.155], [0.76, 0.95], [1, 0.27], [1.01, -0.42], [0.85, -1.02], [0.58, -1.28]] },
  { y: 0.62, pts: [[0.385, 1.085], [0.445, 1.13], [0.71, 0.9], [0.89, 0.25], [0.91, -0.42], [0.77, -0.99], [0.54, -1.25]] },
  { y: [0.83, 0.82, 0.87, 0.93, 0.96, 0.92, 0.89], pts: [[0.385, 0.885], [0.44, 0.94], [0.59, 0.77], [0.78, 0.2], [0.8, -0.42], [0.69, -0.95], [0.48, -1.21]] },
];
export const T34_SHIELD = { r: 0.53, half: 0.41 }, T34_CUPOLA: V3 = [0.38, 0.93, -0.46];
export const T34_MANTLET = arc(T34_SHIELD.r, -36, 58, 6);
export const T34_NOSE_Z = 2.96;
export const t34Glacis = (y: number): number => T34_NOSE_Z - (y - T34H.nose) * Math.sqrt(3);
const h = 7;
const rings = T34_TURRET.map(ringOf);
const IN: V3 = [0, 0.4, -0.2];
const { belly, nose, floor, footZ, deck, tailZ, tub, wide } = T34H;
const deckW = t34HalfW(deck), foot = t34Glacis(floor), brow = t34Glacis(deck), ENGINE = -0.62, BOTTOM = 2.35;
const v = (y: number) => (y - floor) / (deck - floor);

const plates = [
  ...panel('Upper glacis', 'hull', 'x', { y: floor, o: foot, lo: -wide, hi: wide }, { y: deck, o: brow, lo: -deckW, hi: deckW }, { mm: 45 }, [
    { id: 'driver_hatch', name: "Driver's hatch", mm: 45, mat: 'cast', ke: 0.9, lo: 0.1, hi: 0.7, v0: v(1.17), v1: v(1.52) },
    { id: 'bow_mg', name: 'Bow MG ball', mm: 40, mat: 'cast', lo: -0.68, hi: -0.28, v0: v(1.15), v1: v(1.4) },
  ]),
  ...panel('Glacis toe', 'hull', 'x', { y: nose, o: T34_NOSE_Z, lo: -tub, hi: tub }, { y: floor, o: foot, lo: -tub, hi: tub }, { mm: 45, name: 'Upper glacis' }),
  ...panel('Lower front plate', 'hull', 'x', { y: belly, o: BOTTOM, lo: -tub, hi: tub }, { y: nose, o: T34_NOSE_Z, lo: -tub, hi: tub }, { mm: 45 }),
  ...t34Flanks(
    plate('upper_side', 'hull', [[wide, floor, foot], [deckW, deck, brow], [deckW, deck, tailZ], [wide, floor, footZ]], { mm: 45, name: 'Left upper side' }),
    [[belly, BOTTOM], [nose, T34_NOSE_Z], [floor, foot]],
  ),
  ...t34Tail(),
  plate('fore_deck', 'hull', [[deckW, deck, brow], [-deckW, deck, brow], [-deckW, deck, 1.4], [deckW, deck, 1.4]], { mm: 20, name: 'Hull roof' }),
  ...ringDeck('ring_deck', 'hull', deck, [[deckW, 1.4], [deckW, ENGINE], [-deckW, ENGINE], [-deckW, 1.4]], [0, PIVOT[2]], RING, { mm: 20, name: 'Hull roof' }),
  ...t34EngineDeck(ENGINE),
  ...t34Floor(BOTTOM),

  ...turretBase(RING, 0.02, rings[0], { mm: 45 }, { mm: 20, mat: 'cast', hidden: true }),
  ...loftPlates('turret', 'turret', rings, (seg) => {
    const { side, k } = wall(seg, h);
    if (side === 'front') return { mm: 45, mat: 'cast', name: 'Gun aperture', hidden: true };
    if (side === 'rear') return { mm: 52, mat: 'cast', name: 'Turret rear', hidden: true };
    if (k <= 1) return { mm: 90, mat: 'cast', name: 'Turret front', hidden: true };
    if (k === 5) return { mm: 52, mat: 'cast', name: sideName(side, 'bustle wall'), hidden: true };
    return { mm: 75, mat: 'cast', name: sideName(side, 'turret side'), hidden: true };
  }, IN),
  ...strips('turret_roof', 'turret', rings[4]!.slice(0, h), () => ({ mm: 20, name: 'Turret roof', hidden: true }), IN),
  ...ringPlates('cupola', 'turret', T34_CUPOLA, 0.41, 0.4, 0.23, 12, { mm: 90, mat: 'cast', name: "Commander's cupola", hidden: true }, 'y', { mm: 20, name: 'Cupola hatch', hidden: true }),
  ...bent('mantlet', 'gun', T34_MANTLET, T34_SHIELD.half, () => ({ mm: 90, mat: 'cast', name: 'Gun mantlet', hidden: true }), () => [], { mm: 60, mat: 'cast', name: 'Mantlet side', hidden: true }),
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
    crew('driver', 'Driver', 'hull', [0.42, 0.95, 1.4], [0.5, 1, 0.6]),
    crew('radio', 'Radio operator', 'hull', [-0.42, 0.95, 1.4], [0.5, 1, 0.6]),
    crew('gunner', 'Gunner', 'turret', [0.39, 0.06, 0.2], [0.44, 1.05, 0.46]),
    crew('loader', 'Loader', 'turret', [-0.42, 0.06, -0.06], [0.44, 1.2, 0.5]),
    crew('commander', 'Commander', 'turret', [0.34, 0.42, -0.35], [0.44, 1.2, 0.42]),
  ],
  modules: [
    ...t34Drive(),
    mod('fuel_l', 'fuel', 'Left fuel tank', 'hull', [0.91, 1.28, 0.1], [0.27, 0.27, 1.3], 45),
    mod('fuel_r', 'fuel', 'Right fuel tank', 'hull', [-0.91, 1.28, 0.1], [0.27, 0.27, 1.3], 45),
    mod('fuel_rear', 'fuel', 'Engine bay fuel tank', 'hull', [0.66, 0.78, -1.2], [0.36, 0.6, 1], 45),
    mod('ammo_bustle', 'ammo', 'Bustle ready rack', 'turret', [0, 0.52, -1.02], [0.9, 0.46, 0.34], 45, { rounds: 16, order: 3 }),
    mod('ammo_side', 'ammo', 'Right wall rack', 'hull', [-0.72, 0.86, 0.55], [0.22, 0.4, 0.8], 45, { rounds: 8, order: 2 }),
    mod('ammo_floor', 'ammo', 'Floor boxes', 'hull', [0, 0.54, 0.35], [1.1, 0.22, 1.3], 55, { rounds: 36, order: 1 }),
    mod('breech', 'breech', 'ZiS-S-53 breech', 'gun', [0, 0, -0.42], [0.36, 0.38, 0.9], 80),
    barrel(0.5, MUZZLE, 0.17),
    mod('traverse', 'traverse', 'Turret traverse', 'turret', [0.72, 0.16, 0.18], [0.14, 0.24, 0.24], 45),
    mod('elevation', 'elevation', 'Elevation gear', 'turret', [0.24, 0.22, 0.5], [0.12, 0.26, 0.24], 40),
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
