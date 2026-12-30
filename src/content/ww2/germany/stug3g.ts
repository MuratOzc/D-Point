import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate } from '../../blueprint.ts';
import { cannon, HL38_75, mg34, PZGR39_40, PZGR40_40, SPRGR_34 } from '../rounds.ts';
import { barrel, both, crew, loftPlates, mod, panel, ringDeck, tracks, type Edge } from '../shape.ts';

const PIVOT: V3 = [-0.11, 1.59, 1.05], MUZZLE = 3.03;
export const STUG = {
  half: 0.95, foot: 1.25, top: 1.155, floor: 1.26, rear: -0.74, face: 1.575, brow: 1.607, browZ: 1.557, eave: 1.91, eaveZ: 0.687, cheekZ: 1.32,
  ridge: 2.065, ridgeX: 0.39, slotL: 0.31, slotR: -0.53, slotFront: 0.35, wallY: 1.975, wallZ: 1.24, deck: 1.629, noseY: 1.01, noseZ: 2.64,
};
const { half: L, foot, top, floor, rear, face, brow, browZ, eave, eaveZ, cheekZ, ridge, ridgeX, slotL, slotR, slotFront, wallY, wallZ, deck, noseY, noseZ } = STUG;
export const stugRoof = (x: number): number => (Math.abs(x) <= ridgeX ? ridge : ridge - ((Math.abs(x) - ridgeX) * (ridge - eave)) / (top - ridgeX));
export const stugSide = (y: number): number => foot - ((y - floor) * (foot - top)) / (eave - floor);
export const STUG_DECK: [z: number, y: number][] = [[rear, deck], [-1.6, 1.55], [-2.45, 1.353], [-2.565, 1.27], [-2.66, 0.93]];
const SLOT_X = (slotL + slotR) / 2, SLOT_W = (slotL - slotR) / 2;
export const stugSlot = (k: 1 | -1, z: number): number => SLOT_X + k * (SLOT_W + ((slotFront - SLOT_W) * (z - eaveZ)) / (browZ - eaveZ));
export const STUG_CUPOLA = { at: [0.65, 1.93, -0.29] as V3, r: 0.36, h: 0.25, hole: 0.255 };
export const STUG_SHIELD: { z: number; w: number; hi: number; lo: number; square?: true }[] = [
  { z: -0.02, w: 0.35, hi: 0.41, lo: -0.24, square: true }, { z: 0.24, w: 0.35, hi: 0.415, lo: -0.24, square: true }, { z: 0.31, w: 0.275, hi: 0.39, lo: -0.23 }, { z: 0.5, w: 0.255, hi: 0.36, lo: -0.225 },
  { z: 0.68, w: 0.205, hi: 0.235, lo: -0.205 }, { z: 0.86, w: 0.165, hi: 0.17, lo: -0.18 }, { z: 1.12, w: 0.16, hi: 0.16, lo: -0.16 }, { z: 1.21, w: 0.125, hi: 0.125, lo: -0.125 },
];
export const stugShieldRing = ({ z, w, hi, lo, square }: (typeof STUG_SHIELD)[number]): V3[] => {
  const c = square ? 0.86 : 0.5, d = square ? 0.8 : 0.45, m = (hi + lo) / 2, h = (hi - lo) / 2;
  return [[c, 1], [1, d], [0.92, -0.5], [0.45, -1], [-0.45, -1], [-0.92, -0.5], [-1, d], [-c, 1]].map(([x, y]): V3 => [x * w, m + y * h, z]);
};
export const STUG_SKIRT: [z: number, y: number][] = [[2.06, 0.88], [2.06, 1.44], [1.04, 1.865], [-1.69, 1.865], [-1.98, 1.7], [-1.98, 0.62], [1.76, 0.62]];
export const stugSkirtX = (y: number): number => 1.475 + (y - 0.62) * 0.135;

const e = (y: number, o: number, w = L): Edge => ({ y, o, lo: -w, hi: w });
const part = (y: number, o: number, lo: number, hi: number): Edge => ({ y, o, lo, hi });
const wall = (k: 1 | -1): V3[] => ([[floor, face], [brow, browZ], [wallY, wallZ], [stugRoof(stugSlot(k, eaveZ)), eaveZ], [floor, eaveZ]] as const).map(([y, z]): V3 => [stugSlot(k, z), y, z]);
const [L0, L1, R0, R1] = [stugSlot(1, face), stugSlot(1, browZ), stugSlot(-1, face), stugSlot(-1, browZ)];
const shield = STUG_SHIELD.map(stugShieldRing), GUN_IN: V3 = [0, 0, 0.4], CAST = { mm: 50, mat: 'cast' as const, hidden: true };

const CAP = STUG_CUPOLA.at[1] + STUG_CUPOLA.h, cupola = Array.from({ length: 16 }, (_, i): V3 => { const a = (i / 8) * Math.PI, x = STUG_CUPOLA.at[0] + Math.cos(a) * STUG_CUPOLA.hole; return [x, stugRoof(x), STUG_CUPOLA.at[2] + Math.sin(a) * STUG_CUPOLA.hole]; });

const plates: ArmorPlate[] = [
  ...panel('Nose toe', 'hull', 'x', e(0.38, 2.09), e(0.48, 2.45), { mm: 30 }),
  ...panel('Nose plate', 'hull', 'x', e(0.48, 2.45), e(noseY, noseZ), { mm: 80 }),
  ...panel('Upper nose plate', 'hull', 'x', e(noseY, noseZ), e(1.175, 2.34), { mm: 80 }),
  ...panel('Glacis', 'hull', 'x', e(1.175, 2.34), e(floor, face), { mm: 25 }, [
    { id: 'brake_hatch_l', name: 'Left brake hatch', mm: 20, lo: 0.24, hi: 0.76, v0: 0.24, v1: 0.72 },
    { id: 'brake_hatch_r', name: 'Right brake hatch', mm: 20, lo: -0.76, hi: -0.24, v0: 0.24, v1: 0.72 },
  ]),
  ...panel("Driver's plate", 'hull', 'x', part(floor, face, L0, L), part(brow, browZ, L1, L), { mm: 80 }, [
    { id: 'visor', name: "Driver's visor", mm: 60, ke: 0.9, lo: 0.42, hi: 0.86, v0: 0.18, v1: 0.6 },
  ]),
  ...panel('Right front plate', 'hull', 'x', part(floor, face, -L, R0), part(brow, browZ, -L, R1), { mm: 80 }),
  ...panel('Left sloped front', 'hull', 'x', part(brow, browZ, L1, L), part(eave, eaveZ, slotL, L), { mm: 30 }),
  ...panel('Right sloped front', 'hull', 'x', part(brow, browZ, -L, R1), part(eave, eaveZ, -L, slotR), { mm: 30 }),
  plate('gun_wall_l', 'hull', wall(1), { mm: 30, name: 'Left wall of the gun opening' }, [0.6, 1.5, 1]),
  plate('gun_wall_r', 'hull', wall(-1), { mm: 30, name: 'Right wall of the gun opening' }, [-0.8, 1.5, 1]),
  plate('gun_floor', 'hull', [[R0, floor, face], [L0, floor, face], [slotL, floor, eaveZ], [slotR, floor, eaveZ]], { mm: 16, name: 'Floor of the gun opening' }),
  plate('gun_aperture', 'hull', [[slotR, floor, eaveZ], [slotL, floor, eaveZ], [slotL, ridge, eaveZ], [-ridgeX, ridge, eaveZ], [slotR, stugRoof(slotR), eaveZ]], { mm: 50, name: 'Plate behind the gun shield' }, [0, 1.6, 0]),
  plate('roof_edge_l', 'hull', [[slotL, eave, eaveZ], [top, eave, eaveZ], [ridgeX, ridge, eaveZ], [slotL, ridge, eaveZ]], { mm: 30, name: 'Left roof edge' }, [0, 1.8, 0]),
  plate('roof_edge_r', 'hull', [[slotR, eave, eaveZ], [-top, eave, eaveZ], [slotR, stugRoof(slotR), eaveZ]], { mm: 30, name: 'Right roof edge' }, [0, 1.8, 0]),
  ...both([
    plate('lower_side', 'hull', [[2.09, 0.38], [2.45, 0.48], [noseZ, noseY], [2.34, 1.175], [face, floor], [-2.3, floor], [-2.3, 0.93], [-2.22, 0.66], [-1.85, 0.38]].map(([z, y]): V3 => [L, y, z]), { mm: 30, name: 'Left hull side' }),
    plate('engine_side', 'hull', [[rear, floor], ...STUG_DECK.slice(0, 4), [-2.568, floor]].map(([z, y]): V3 => [L, y, z]), { mm: 30, name: 'Left engine side' }),
    plate('tail_side', 'hull', [[-2.3, floor], [-2.568, floor], [-2.66, 0.93], [-2.3, 0.93]].map(([z, y]): V3 => [L, y, z]), { mm: 30, name: 'Left tail side' }),
    plate('box_side', 'hull', [[L, floor, face], [L, brow, browZ], [L, eave, eaveZ], [L, floor, cheekZ]], { mm: 30, name: "Left side of the driver's front" }),
    plate('cheek', 'hull', [[L, floor, cheekZ], [foot, floor, cheekZ], [top, eave, eaveZ], [L, eave, eaveZ]], { mm: 30, name: 'Left pannier front' }),
    plate('upper_side', 'hull', [[foot, floor, cheekZ], [top, eave, eaveZ], [top, eave, rear], [foot, floor, rear]], { mm: 30, name: 'Left casemate side' }),
    plate('pannier_floor', 'hull', [[L, floor, cheekZ], [foot, floor, cheekZ], [foot, floor, rear], [L, floor, rear]], { mm: 10, name: 'Left pannier floor' }, [1.05, 1.6, 0]),
    plate('pannier_rear', 'hull', [[L, floor, rear], [foot, floor, rear], [stugSide(deck), deck, rear], [L, deck, rear]], { mm: 30, name: 'Left pannier rear' }),
  ]),
  plate('roof_side_r', 'hull', [[-ridgeX, ridge, eaveZ], [-top, eave, eaveZ], [-top, eave, rear], [-ridgeX, ridge, rear]], { mm: 16, name: 'Right casemate roof' }),
  ...ringDeck('roof_side_l', 'hull', ridge, [[top, eaveZ], [top, rear], [ridgeX, rear], [ridgeX, eaveZ]], [STUG_CUPOLA.at[0], STUG_CUPOLA.at[2]], STUG_CUPOLA.hole, { mm: 16, name: 'Left casemate roof' }).map((p) => ({ ...p, verts: p.verts.map(([x, , z]): V3 => [x, stugRoof(x), z]) })),
  plate('casemate_rear', 'hull', [[-stugSide(deck), deck], [stugSide(deck), deck], [top, eave], [ridgeX, ridge], [-ridgeX, ridge], [-top, eave]].map(([x, y]): V3 => [x, y, rear]), { mm: 30, name: 'Casemate rear' }, [0, 1.7, 0]),
  ...panel('Casemate roof', 'hull', 'x', part(ridge, rear, -ridgeX, ridgeX), part(ridge, eaveZ, -ridgeX, ridgeX), { mm: 16 }),
  ...panel('Engine deck', 'hull', 'x', e(1.55, -1.6), e(deck, rear), { mm: 16 }, [
    { id: 'engine_hatch_l', name: 'Left engine hatch', mm: 12, lo: 0.1, hi: 0.86, v0: 0.12, v1: 0.88 },
    { id: 'engine_hatch_r', name: 'Right engine hatch', mm: 12, lo: -0.86, hi: -0.1, v0: 0.12, v1: 0.88 },
  ]),
  ...panel('Rear deck', 'hull', 'x', e(1.353, -2.45), e(1.55, -1.6), { mm: 16 }),
  ...panel('Rear strip', 'hull', 'x', e(1.27, -2.565), e(1.353, -2.45), { mm: 30, name: 'Rear plate' }),
  ...panel('Rear plate', 'hull', 'x', e(0.93, -2.66), e(1.27, -2.565), { mm: 30 }),
  plate('fan_outlet', 'hull', [[-L, 0.93, -2.66], [L, 0.93, -2.66], [L, 0.93, -2.3], [-L, 0.93, -2.3]], { mm: 8, name: 'Cooling air outlet' }, [0, 1.2, -2.4]),
  ...panel('Tail plate', 'hull', 'x', e(0.66, -2.22), e(0.93, -2.3), { mm: 50 }),
  ...panel('Lower rear plate', 'hull', 'x', e(0.38, -1.85), e(0.66, -2.22), { mm: 30 }),
  ...panel('Hull floor', 'hull', 'x', e(0.38, -1.85), e(0.38, 2.09), { mm: 16 }),
  ...cupola.map((p, i) => { const q = cupola[(i + 1) % cupola.length]; return plate(`cupola_${i}`, 'hull', [p, q, [q[0], CAP, q[2]], [p[0], CAP, p[2]]], { mm: 30, mat: 'cast', name: "Commander's cupola", hidden: true }, [STUG_CUPOLA.at[0], 2.1, STUG_CUPOLA.at[2]]); }),
  plate('cupola_hatch', 'hull', cupola.map((p): V3 => [p[0], CAP, p[2]]), { mm: 10, name: 'Cupola hatch', hidden: true }),
  ...both([plate('skirt', 'hull', STUG_SKIRT.map(([z, y]): V3 => [stugSkirtX(y), y, z]), { mm: 5, mat: 'spaced', name: 'Left hull skirt', hidden: true })]),
  ...loftPlates('mantlet', 'gun', shield, () => ({ ...CAST, name: 'Cast gun shield' }), GUN_IN),
  plate('mantlet_nose', 'gun', shield.at(-1)!, { ...CAST, mm: 80, name: 'Nose of the gun shield' }, GUN_IN),
];

export const stug3g: GroundDef = {
  kind: 'ground', id: 'stug3g', era: 'ww2', name: 'Sturmgeschütz III Ausf. G', short: 'StuG III G', nation: 'Germany', cls: 'td', cost: 125,
  blurb: 'The most numerous German armoured vehicle of the war: the long 75 mm gun of the Panzer IV in a hull barely taller than a man. It has no turret, so it waits, shoots first and backs away.',
  tips: [
    'Two metres low. Sit behind a bush or a crest with only the gun showing, and move after every second shot.',
    'The gun turns 10 degrees each way. Point the hull at the lane before anybody comes, and never let them get beside you.',
    'Against it: the 80 mm front has a soft upper half. Aim at the thin sloped plates and the roof from above, or walk around it.',
  ],
  dims: [3.29, 2.18, 5.44], paint: { base: 0x9a8455, camo: [0x4f5a35, 0x6b4630], roughness: 0.82, metal: 0.05 },
  crew: [
    crew('driver', 'Driver', 'hull', [0.62, 0.95, 1.18], [0.5, 1.04, 0.62]),
    crew('gunner', 'Gunner', 'hull', [0.58, 1.3, 0.3], [0.46, 1.1, 0.46]),
    crew('commander', 'Commander', 'hull', [0.62, 1.34, -0.31], [0.46, 1.22, 0.42]),
    crew('loader', 'Loader', 'hull', [-0.5, 1.2, -0.15], [0.46, 1.4, 0.5]),
  ],
  modules: [
    mod('engine', 'engine', 'Maybach HL 120 TRM', 'hull', [0, 0.95, -1.3], [0.8, 0.88, 1.14], 95),
    mod('transmission', 'transmission', 'SSG 77 gearbox and steering', 'hull', [0, 0.82, 2.02], [1.3, 0.5, 0.6], 80),
    mod('radiator', 'radiator', 'Radiators and fans', 'hull', [0, 1.04, -2.08], [1.5, 0.52, 0.22], 35),
    mod('fuel', 'fuel', 'Fuel tank', 'hull', [-0.7, 0.86, -1.2], [0.36, 0.7, 0.9], 55),
    mod('ammo_front', 'ammo', 'Rack in front of the loader', 'hull', [-0.62, 0.8, 0.78], [0.5, 0.66, 0.72], 50, { rounds: 26, order: 0 }),
    mod('ammo_rear', 'ammo', 'Rack at the firewall', 'hull', [0, 0.78, -0.45], [0.44, 0.6, 0.26], 45, { rounds: 12, order: 1 }),
    mod('ammo_side', 'ammo', 'Right pannier rack', 'hull', [-1.05, 1.5, -0.15], [0.2, 0.36, 0.9], 45, { rounds: 16, order: 2 }),
    mod('breech', 'breech', 'StuK 40 breech', 'gun', [0, -0.02, -0.82], [0.34, 0.32, 0.78], 80),
    barrel(1.22, MUZZLE, 0.15),
    mod('traverse', 'traverse', 'Gun traverse gear', 'hull', [0.2, 1.22, 0.45], [0.24, 0.2, 0.3], 40),
    mod('elevation', 'elevation', 'Elevation gear', 'hull', [0.2, 1.5, 0.49], [0.12, 0.26, 0.24], 40),
    mod('optics', 'optics', 'SflZF 1a periscope', 'hull', [0.48, 1.94, 0.34], [0.12, 0.18, 0.14], 20),
    ...tracks(2.52, 0.4, 1.2, 5.3, 65),
  ],
  plates,
  weapons: [
    cannon('main', '7.5 cm StuK 40 L/48', MUZZLE, [{ shell: PZGR39_40, count: 26 }, { shell: SPRGR_34, count: 16 }, { shell: PZGR40_40, count: 6, limited: true }, { shell: HL38_75, count: 6 }], 6, 0.4),
    mg34([-0.56, stugRoof(-0.56) + 0.207, 0.54], 600, 'roof', 'MG 34 (roof)', 'hull'),
  ],
  massT: 23.9, powerHp: 300, topKmh: 40, reverseKmh: 8, hullTraverseDegS: 32, neutralSteer: false,
  running: { gauge: 2.52, contactLength: 2.87, trackWidth: 0.4, wheelRadius: 0.26, wheelCount: 6, clearance: 0.38 },
  turret: { pivot: PIVOT, traverseDegS: 8, yawLimit: [-10, 10] },
  gun: { pivot: [0, 0, 0], elevMin: -6, elevMax: 20, elevDegS: 6, barrelLength: MUZZLE, barrelRadius: 0.062, stabilizer: 'none' },
  optics: { zooms: [2.5, 5], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 2,
};
