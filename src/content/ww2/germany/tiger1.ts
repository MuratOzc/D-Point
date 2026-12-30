import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate, ringPlates } from '../../blueprint.ts';
import { cannon, HL39_88, mg34, PZGR39_88, PZGR40_88, SPRGR_88 } from '../rounds.ts';
import { barrel, bent, both, crew, loftPlates, mod, panel, ringDeck, ringOf, sideName, strips, tracks, turretBase, wall, type Section } from '../shape.ts';

export const PZ6 = { roof: 1.8, w: 1.57, tub: 0.96, plateF: 2.2, plateT: 2.07, sideF: 1.39, sideR: 1.09, footR: -2.85, tail: -2.92, noseY: 1.255, noseZ: 2.96 };
const { roof, w: W, tub: L, plateF, plateT, sideF, sideR, footR, tail, noseY, noseZ } = PZ6;
const PIVOT: V3 = [0, roof, -0.15], GUN: V3 = [-0.05, 0.38, 1.1], RING = 0.92, MUZZLE = 4.2, LOW = 0.04, PLATE = 1.1, FIREWALL = -1.12, BELLY = -2.75;
const PLAN: Section['pts'] = [[0.84, 1.25], [0.97, 0.86], [1.08, 0.48], [1.145, 0.2], [1.165, 0], [1.1, -0.37], [0.92, -0.69], [0.66, -0.935], [0.35, -1.08]];
export const TIGER_TURRET: Section[] = [
  { y: LOW, pts: PLAN },
  { y: [0.67, 0.73, 0.79, 0.815, 0.815, 0.815, 0.815, 0.815, 0.815], pts: PLAN },
];
export const TIGER_MANTLET: [number, number][] = [[-0.265, 0.165], [-0.265, 0.26], [-0.2, 0.35], [0.2, 0.35], [0.265, 0.26], [0.265, 0.165]];
export const TIGER_CUPOLA: V3 = [0.535, 0.815, -0.415];
const h = PLAN.length, rings = TIGER_TURRET.map(ringOf), IN: V3 = [0, 0.4, 0];
const beside = (list: ArmorPlate[]): ArmorPlate[] => list.map((p) => ({ ...p, verts: p.verts.map(([x, y, z]): V3 => [x - GUN[0], y, z]) }));

const plates = [
  ...panel("Driver's plate", 'hull', 'x', { y: sideF, o: plateF, lo: -W, hi: W }, { y: roof, o: plateT, lo: -W, hi: W }, { mm: 100 }, [
    { id: 'visor', name: "Driver's visor", mm: 80, ke: 0.9, lo: 0.27, hi: 0.79, v0: 0.2, v1: 0.66 },
    { id: 'bow_mg', name: 'Bow MG ball', mm: 80, mat: 'cast', lo: -0.72, hi: -0.38, v0: 0.1, v1: 0.9 },
  ]),
  ...panel('Glacis', 'hull', 'x', { y: noseY, o: noseZ, lo: -L, hi: L }, { y: sideF, o: plateF, lo: -L, hi: L }, { mm: 60 }),
  ...panel('Nose plate', 'hull', 'x', { y: 0.63, o: 2.81, lo: -L, hi: L }, { y: noseY, o: noseZ, lo: -L, hi: L }, { mm: 100 }),
  ...panel('Lower nose plate', 'hull', 'x', { y: 0.47, o: 2.44, lo: -L, hi: L }, { y: 0.63, o: 2.81, lo: -L, hi: L }, { mm: 60 }),
  ...both([
    plate('upper_side', 'hull', [[W, sideF, plateF], [W, roof, plateT], [W, roof, tail], [W, sideR, footR]], { mm: 80, name: 'Left superstructure side' }),
    plate('lower_side', 'hull', [[L, 0.47, 2.44], [L, 0.63, 2.81], [L, noseY, noseZ], [L, sideF, plateF], [L, sideR, footR], [L, 0.47, BELLY]], { mm: 60, name: 'Left hull side' }),
    plate('pannier_floor', 'hull', [[L, sideF, plateF], [W, sideF, plateF], [W, sideR, footR], [L, sideR, footR]], { mm: 26, name: 'Left pannier floor' }, [1.2, 1.7, 0]),
  ]),
  ...panel('Rear plate', 'hull', 'x', { y: sideR, o: footR, lo: -W, hi: W }, { y: roof, o: tail, lo: -W, hi: W }, { mm: 80 }),
  ...panel('Lower rear plate', 'hull', 'x', { y: 0.47, o: BELLY, lo: -L, hi: L }, { y: sideR, o: footR, lo: -L, hi: L }, { mm: 80 }),
  ...panel('Hull roof', 'hull', 'x', { y: roof, o: PLATE, lo: -W, hi: W }, { y: roof, o: plateT, lo: -W, hi: W }, { mm: 25 }, [
    { id: 'driver_hatch', name: "Driver's hatch", mm: 25, ke: 0.9, lo: 0.63, hi: 1.13, v0: 0.23, v1: 0.74 },
    { id: 'radio_hatch', name: "Radio operator's hatch", mm: 25, ke: 0.9, lo: -1.13, hi: -0.63, v0: 0.23, v1: 0.74 },
  ]),
  ...ringDeck('ring_deck', 'hull', roof, [[W, PLATE], [W, FIREWALL], [-W, FIREWALL], [-W, PLATE]], [0, PIVOT[2]], RING, { mm: 25, name: 'Hull roof' }),
  ...panel('Engine deck', 'hull', 'x', { y: roof, o: tail, lo: -W, hi: W }, { y: roof, o: FIREWALL, lo: -W, hi: W }, { mm: 25 }, [
    { id: 'grille_l', name: 'Left radiator grilles', mm: 12, mat: 'structural', ke: 3.2, lo: 0.57, hi: 1.5, v0: 0.06, v1: 0.96 },
    { id: 'grille_r', name: 'Right radiator grilles', mm: 12, mat: 'structural', ke: 3.2, lo: -1.5, hi: -0.57, v0: 0.06, v1: 0.96 },
  ]),
  ...panel('Hull floor', 'hull', 'x', { y: 0.47, o: BELLY, lo: -L, hi: L }, { y: 0.47, o: 2.44, lo: -L, hi: L }, { mm: 25 }),

  ...turretBase(RING, LOW, rings[0], { mm: 80 }, { mm: 25 }),
  ...loftPlates('turret', 'turret', rings, (seg) => {
    const { side, k } = wall(seg, h);
    if (side === 'front') return { mm: 60, name: 'Turret front frame', hidden: true };
    if (side === 'rear') return { mm: 80, name: 'Turret rear', hidden: true };
    return { mm: 80, name: k > 5 ? 'Turret rear' : sideName(side, 'turret side'), hidden: true };
  }, IN),
  ...strips('turret_roof', 'turret', rings[1]!.slice(0, h), () => ({ mm: 25, name: 'Turret roof', hidden: true }), IN),
  ...ringPlates('cupola', 'turret', [TIGER_CUPOLA[0], TIGER_CUPOLA[1] - 0.01, TIGER_CUPOLA[2]], 0.44, 0.36, 0.25, 12, { mm: 80, mat: 'cast', name: "Commander's cupola", hidden: true }, 'y', { mm: 25, name: 'Cupola hatch', hidden: true }),
  ...beside(bent('mantlet', 'gun', TIGER_MANTLET, 0.78, (i) => ({ mm: i === 2 ? 110 : 90, mat: 'cast', name: 'Mantlet', hidden: true }), (i) => (i === 2 ? [
    { id: 'mantlet_core', name: 'Mantlet, gun sleeve', mm: 200, mat: 'cast', lo: -0.27, hi: 0.27, v0: 0, v1: 1, hidden: true },
    { id: 'sight_ports', name: 'Gunner sight ports', mm: 90, mat: 'cast', lo: 0.3, hi: 0.52, v0: 0.6, v1: 0.9, hidden: true },
  ] : []), { mm: 90, mat: 'cast', name: 'Mantlet edge', hidden: true })),
];

export const tiger1: GroundDef = {
  kind: 'ground', id: 'tiger1', era: 'ww2', name: 'Tiger I Ausf. E', short: 'Tiger I', nation: 'Germany', cls: 'heavy', cost: 185,
  blurb: 'Thick, flat armour and a flat-shooting 88 mm gun. It rules open ground from a prepared position, then pays for it whenever it has to turn or move in a hurry.',
  tips: [
    'The front plate is nearly vertical. Offer about 30 degrees of angle and 100 mm becomes far more.',
    'The turret needs half a minute for a full circle: turn the hull with it and keep flankers in view.',
    'Against it: 80 mm sides over the tracks and 60 mm behind the wheels hide shell racks along the panniers.',
  ],
  dims: [3.7, 3, 6.32], paint: { base: 0x9a8455, camo: [0x4f5a35, 0x6b4a30], roughness: 0.8, metal: 0.06 },
  crew: [
    crew('driver', 'Driver', 'hull', [0.66, 1.16, 1.68], [0.54, 1.08, 0.64]),
    crew('radio', 'Radio operator', 'hull', [-0.66, 1.16, 1.68], [0.54, 1.08, 0.64]),
    crew('gunner', 'Gunner', 'turret', [0.44, 0.06, 0.36], [0.46, 1.05, 0.48]),
    crew('commander', 'Commander', 'turret', [0.5, 0.3, -0.4], [0.46, 1.3, 0.46]),
    crew('loader', 'Loader', 'turret', [-0.5, 0.06, 0], [0.48, 1.3, 0.5]),
  ],
  modules: [
    mod('engine', 'engine', 'Maybach HL 230 P45', 'hull', [0, 1.07, -1.93], [1, 1, 1.4], 120),
    mod('transmission', 'transmission', 'Olvar gearbox and steering', 'hull', [0, 0.86, 2.2], [1.5, 0.48, 0.7], 110),
    mod('radiator_l', 'radiator', 'Left radiators', 'hull', [1.02, 1.5, -2.05], [0.72, 0.38, 1.3], 40),
    mod('radiator_r', 'radiator', 'Right radiators', 'hull', [-1.02, 1.5, -2.05], [0.72, 0.38, 1.3], 40),
    mod('fuel_l', 'fuel', 'Left fuel tank', 'hull', [0.74, 0.92, -2.0], [0.34, 0.6, 1.3], 55),
    mod('fuel_r', 'fuel', 'Right fuel tank', 'hull', [-0.74, 0.92, -2.0], [0.34, 0.6, 1.3], 55),
    mod('ammo_l', 'ammo', 'Left pannier racks', 'hull', [1.25, 1.55, 0.1], [0.46, 0.4, 1.9], 60, { rounds: 32, order: 3 }),
    mod('ammo_r', 'ammo', 'Right pannier racks', 'hull', [-1.25, 1.55, 0.1], [0.46, 0.4, 1.9], 60, { rounds: 32, order: 4 }),
    mod('ammo_low_l', 'ammo', 'Left lower racks', 'hull', [0.78, 0.78, 0.7], [0.26, 0.44, 1.1], 60, { rounds: 11, order: 1 }),
    mod('ammo_low_r', 'ammo', 'Right lower racks', 'hull', [-0.78, 0.78, 0.7], [0.26, 0.44, 1.1], 60, { rounds: 11, order: 2 }),
    mod('ammo_floor', 'ammo', 'Under-floor bin', 'hull', [0, 0.58, 0.3], [0.7, 0.16, 0.9], 60, { rounds: 6, order: 0 }),
    mod('breech', 'breech', 'KwK 36 breech', 'gun', [0, 0, -0.5], [0.42, 0.42, 1.1], 95),
    barrel(0.36, MUZZLE, 0.2, 75),
    mod('traverse', 'traverse', 'Hydraulic traverse', 'turret', [0.18, -0.92, 0.2], [0.4, 0.32, 0.4], 50),
    mod('elevation', 'elevation', 'Elevation gear', 'turret', [0.25, 0.2, 0.62], [0.12, 0.3, 0.26], 45),
    mod('optics', 'optics', 'TZF 9 sight', 'gun', [0.46, 0.08, -0.07], [0.24, 0.12, 0.4], 20),
    ...tracks(2.827, 0.725, 1.1, 5.9, 95),
  ],
  plates,
  weapons: [
    cannon('main', '8.8 cm KwK 36 L/56', MUZZLE, [{ shell: PZGR39_88, count: 50 }, { shell: SPRGR_88, count: 30 }, { shell: PZGR40_88, count: 6, limited: true }, { shell: HL39_88, count: 6 }], 7, 0.36),
    mg34([-0.44, 0.08, 0.46], 4800),
  ],
  massT: 57, powerHp: 700, topKmh: 40, reverseKmh: 11, hullTraverseDegS: 22, neutralSteer: true,
  running: { gauge: 2.827, contactLength: 3.605, trackWidth: 0.725, wheelRadius: 0.4, wheelCount: 8, clearance: 0.47 },
  turret: { pivot: PIVOT, traverseDegS: 12 },
  gun: { pivot: GUN, elevMin: -8, elevMax: 15, elevDegS: 4.5, barrelLength: MUZZLE, barrelRadius: 0.095, stabilizer: 'none' },
  optics: { zooms: [2.5, 5], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 2,
};
