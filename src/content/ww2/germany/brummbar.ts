import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate } from '../../blueprint.ts';
import { cannon, IGR38, IGR39_HL, mg34 } from '../rounds.ts';
import { PZ4_HULL, PZ4_RUNNING, PZ4_TUB, pz4EngineRoom, pz4Glacis, pz4Tub } from './pz4hull.ts';
import { barrel, both, crew, loftPlates, mod, panel, tracks, type Edge } from '../shape.ts';

const PIVOT: V3 = [-0.17, 1.86, 1], MUZZLE = 1.19, L = PZ4_TUB;
const { floor: FLOOR, wide: W, foot, fire, roof: DECK, ledge, dash } = PZ4_HULL;
export const BRUMM = { half: L, front: dash, foot: 1.44, eave: 2.36, eaveZ: 0.8, back: 2.5, backZ: -0.745, sill: 2.03 };
export const BRUMM_BOX = { top: 1.57, topZ: 1.9, footZ: 2, left: [0.62, 0.56], right: [0.05, 0.13] } as const;
const { front, eave, eaveZ, back, backZ, sill } = BRUMM, { top: boxTop, topZ, footZ } = BRUMM_BOX, boxFoot = pz4Glacis(footZ);
export const brummBoxX = (side: 'left' | 'right', y: number): number => { const [a, b] = BRUMM_BOX[side]; return a + ((b - a) * (y - FLOOR)) / (boxTop - FLOOR); };
export const brummFront = (y: number): number => front - ((y - FLOOR) * (front - eaveZ)) / (eave - FLOOR);
export const brummSide = (y: number): number => BRUMM.foot - (y - FLOOR) * 0.2857;
export const brummCheek = (y: number): number => brummFront(y) - 1.73 * (brummSide(y) - L);
export const brummRoof = (z: number): number => (z > brummCheek(eave) ? eave : eave + ((brummCheek(eave) - z) * (back - eave)) / (brummCheek(eave) - backZ));
export const BRUMM_BALL = 0.36;
export const BRUMM_SKIRT: [z: number, y: number][] = [[2.42, 0.717], [2.42, 1.71], [1.255, 1.9], [-1.69, 1.9], [-2.66, 1.66], [-2.66, 0.745], [-1.69, 0.486], [1.255, 0.486]];
export const brummSkirtX = (y: number): number => 1.55 + (y - 0.5) * 0.05;

const e = (y: number, o: number, lo = -L, hi = L): Edge => ({ y, o, lo, hi });
const on = (y: number, lo = -L, hi = L): Edge => e(y, brummFront(y), lo, hi);
const step = (ys: [number, number][]): V3[] => ys.map(([x, y]): V3 => [x, y, fire]);
const ball = [[12, 0.36], [35, 0.36], [58, 0.36], [84, 0.36], [110, 0.36]].map(([a, r]): V3[] => Array.from({ length: 10 }, (_, i): V3 => { const t = (i / 10) * Math.PI * 2, q = Math.sin((a * Math.PI) / 180) * r; return [Math.cos(t) * q, Math.sin(t) * q, Math.cos((a * Math.PI) / 180) * r]; }));
const BALL = { mm: 100, mat: 'cast' as const, name: 'Ball of the howitzer', hidden: true };

const plates: ArmorPlate[] = [
  ...pz4Tub(),
  ...panel('Left foot of the front plate', 'hull', 'x', on(FLOOR, brummBoxX('left', FLOOR), L), on(boxTop, brummBoxX('left', boxTop), L), { mm: 100, name: 'Sloped front plate' }),
  ...panel('Right foot of the front plate', 'hull', 'x', on(FLOOR, -L, brummBoxX('right', FLOOR)), on(boxTop, -L, brummBoxX('right', boxTop)), { mm: 100, name: 'Sloped front plate' }),
  ...panel('Sloped front plate', 'hull', 'x', on(boxTop), on(eave), { mm: 100 }, [
    { id: 'gun_collar', name: 'Collar of the howitzer', mm: 45, mat: 'cast', lo: -0.48, hi: 0.14, v0: 0.21, v1: 0.79, hidden: true },
  ]),
  ...panel("Driver's front plate", 'hull', 'x', e(boxFoot, footZ, brummBoxX('right', boxFoot), brummBoxX('left', boxFoot)), e(boxTop, topZ, brummBoxX('right', boxTop), brummBoxX('left', boxTop)), { mm: 100 }, [], [0.35, 1.3, 1]),
  plate('box_roof', 'hull', ([['right', topZ], ['left', topZ], ['left', brummFront(boxTop)], ['right', brummFront(boxTop)]] as const).map(([side, z]): V3 => [brummBoxX(side, boxTop), boxTop, z]), { mm: 25, name: "Roof over the driver's front plate" }),
  plate('box_floor', 'hull', ([['right', footZ], ['left', footZ], ['left', front], ['right', front]] as const).map(([side, z]): V3 => [brummBoxX(side, pz4Glacis(z)), pz4Glacis(z) + 0.0005, z]), { mm: 10, name: "Floor under the driver's front plate", hidden: true }, [0.35, 1.4, 1.75]),
  ...(['left', 'right'] as const).map((side) => plate(`box_side_${side[0]}`, 'hull', ([[FLOOR, front], [boxFoot, footZ], [boxTop, topZ], [boxTop, brummFront(boxTop)]] as const).map(([y, z]): V3 => [brummBoxX(side, y), y, z]), { mm: 50, name: `${side === 'left' ? 'Left' : 'Right'} side of the driver's front plate` }, [0.35, 1.4, 1.6])),
  ...both([
    plate('cheek', 'hull', [[L, FLOOR, front], [BRUMM.foot, FLOOR, brummCheek(FLOOR)], [brummSide(eave), eave, brummCheek(eave)], [L, eave, eaveZ]], { mm: 60, name: 'Left angled front' }),
    plate('upper_side', 'hull', [[BRUMM.foot, FLOOR, brummCheek(FLOOR)], [brummSide(eave), eave, brummCheek(eave)], [brummSide(back), back, backZ], [brummSide(sill), sill, fire], [BRUMM.foot, FLOOR, fire]], { mm: 50, name: 'Left casemate side' }),
    plate('pannier_floor', 'hull', [[L, FLOOR, front], [BRUMM.foot, FLOOR, brummCheek(FLOOR)], [BRUMM.foot, FLOOR, fire], [L, FLOOR, fire]], { mm: 20, name: 'Left pannier floor' }, [1.1, 1.6, 0]),
    plate('step_low', 'hull', step([[foot, FLOOR], [BRUMM.foot, FLOOR], [brummSide(ledge), ledge], [W, ledge]]), { mm: 20, name: 'Left pannier rear' }, [1.2, 1.4, 0]),
    plate('step_high', 'hull', step([[W, ledge], [brummSide(ledge), ledge], [brummSide(DECK), DECK], [W, DECK]]), { mm: 20, name: 'Left pannier rear' }, [1.2, 1.4, 0]),
  ]),
  plate('casemate_back', 'hull', step([[-brummSide(DECK), DECK], [brummSide(DECK), DECK], [brummSide(sill), sill], [-brummSide(sill), sill]]), { mm: 30, name: 'Casemate rear' }),
  ...panel('Casemate rear', 'hull', 'x', e(sill, fire, -brummSide(sill), brummSide(sill)), e(back, backZ, -brummSide(back), brummSide(back)), { mm: 30 }, [
    { id: 'rear_hatch', name: 'Rear hatches', mm: 30, lo: -0.5, hi: 0.1, v0: 0.1, v1: 0.9 },
  ]),
  plate('roof_front', 'hull', [[-L, eave, eaveZ], [L, eave, eaveZ], [brummSide(eave), eave, brummCheek(eave)], [-brummSide(eave), eave, brummCheek(eave)]], { mm: 20, name: 'Casemate roof' }),
  ...panel('Casemate roof', 'hull', 'x', e(back, backZ, -brummSide(back), brummSide(back)), e(eave, brummCheek(eave), -brummSide(eave), brummSide(eave)), { mm: 20 }),
  ...pz4EngineRoom(),
  ...both([
    plate('skirt', 'hull', BRUMM_SKIRT.map(([z, y]): V3 => [brummSkirtX(y), y, z]), { mm: 5, mat: 'spaced', name: 'Left hull skirt', hidden: true }),
  ]),
  ...loftPlates('mantlet', 'gun', ball, () => BALL, [0, 0, 0]),
  plate('mantlet_nose', 'gun', ball[0], BALL, [0, 0, 0]),
];

export const brummbar: GroundDef = {
  kind: 'ground', id: 'brummbar', era: 'ww2', name: 'Sturmpanzer IV Brummbär', short: 'Brummbär', nation: 'Germany', cls: 'heavy', cost: 110,
  blurb: 'A 15 cm infantry howitzer behind 100 mm of sloped plate, on the hull of the Panzer IV. One shell of 38 kilograms ends most arguments, if it arrives; the next one takes over twenty seconds.',
  tips: [
    'The shell is slow and drops fast: get within 500 m, lay the hull on the target and take your time.',
    'High explosive wrecks light armour, roofs and houses. The hollow charge goes through the front of nearly any tank at any range.',
    'Against it: the big front plate holds, the nose, the sides and the rear do not. Go around it while it reloads.',
  ],
  dims: [3.24, 2.52, 5.93], paint: { base: 0x9a8455, camo: [0x4f5a35, 0x6b4630], roughness: 0.82, metal: 0.05 },
  crew: [
    crew('driver', 'Driver', 'hull', [0.42, 1.0, 1.2], [0.5, 1, 0.6]),
    crew('gunner', 'Gunner', 'hull', [0.6, 1.52, 0.5], [0.46, 1.15, 0.46]),
    crew('commander', 'Commander', 'hull', [0.56, 1.72, -0.28], [0.46, 1.25, 0.46]),
    crew('loader', 'Loader', 'hull', [-0.66, 1.55, 0.2], [0.46, 1.4, 0.46]),
    crew('loader', 'Second loader', 'hull', [-0.6, 1.6, -0.36], [0.46, 1.4, 0.46], 'loader2'),
  ],
  modules: [
    mod('engine', 'engine', 'Maybach HL 120 TRM', 'hull', [-0.15, 1.02, -1.72], [0.8, 0.85, 1.15], 95),
    mod('transmission', 'transmission', 'SSG 77 gearbox and steering', 'hull', [0, 0.76, 1.98], [1.4, 0.38, 0.8], 80),
    mod('radiator', 'radiator', 'Radiators', 'hull', [0.8, 1.45, -1.83], [0.46, 0.32, 1], 35),
    mod('fuel', 'fuel', 'Fuel tanks under the floor', 'hull', [0, 0.53, -0.2], [1.5, 0.22, 1.15], 55),
    mod('ammo_floor', 'ammo', 'Charges on the floor', 'hull', [0, 0.84, -0.15], [1.1, 0.34, 0.8], 55, { rounds: 12, order: 0 }),
    mod('ammo_l', 'ammo', 'Left wall rack', 'hull', [1.08, 1.52, -0.12], [0.3, 0.5, 1.3], 55, { rounds: 12, order: 1 }),
    mod('ammo_r', 'ammo', 'Right wall rack', 'hull', [-1.08, 1.52, -0.12], [0.3, 0.5, 1.3], 55, { rounds: 14, order: 2 }),
    mod('breech', 'breech', 'StuH 43 breech', 'gun', [0, -0.02, -0.38], [0.44, 0.46, 0.76], 100),
    barrel(0.36, MUZZLE, 0.26, 90),
    mod('traverse', 'traverse', 'Gun traverse gear', 'hull', [0.2, 1.36, 0.78], [0.26, 0.2, 0.3], 45),
    mod('elevation', 'elevation', 'Elevation gear', 'hull', [0.2, 1.72, 0.7], [0.14, 0.3, 0.26], 45),
    mod('optics', 'optics', 'SflZF periscope', 'hull', [0.6, 2.24, 0.56], [0.12, 0.2, 0.14], 20),
    ...tracks(2.42, 0.4, 1.06, 5.4, 65),
  ],
  plates,
  weapons: [
    cannon('main', '15 cm StuH 43 L/12', MUZZLE, [{ shell: IGR38, count: 26 }, { shell: IGR39_HL, count: 12 }], 22, 1),
    mg34([-0.5, 2.54, 0.4], 600, 'roof', 'MG 34 (roof)', 'hull'),
  ],
  massT: 28.2, powerHp: 300, topKmh: 38, reverseKmh: 8, hullTraverseDegS: 27, neutralSteer: false,
  running: PZ4_RUNNING,
  turret: { pivot: PIVOT, traverseDegS: 6, yawLimit: [-10, 10] },
  gun: { pivot: [0, 0, 0], elevMin: -5, elevMax: 30, elevDegS: 4, barrelLength: MUZZLE, barrelRadius: 0.11, stabilizer: 'none' },
  optics: { zooms: [2.5, 5], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 2,
};
