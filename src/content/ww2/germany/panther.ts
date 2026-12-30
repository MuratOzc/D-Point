import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate, ringPlates } from '../../blueprint.ts';
import { cannon, mg34, PZGR39_42, PZGR39_43, PZGR40_42, PZGR40_43, SPRGR_42, SPRGR_43 } from '../rounds.ts';
import { arc, barrel, bent, both, crew, facetTop, loftPlates, mod, panel, ringDeck, ringOf, sideName, strips, tracks, turretBase, wall, type Half, type Inset, type Section } from '../shape.ts';

const T55 = Math.tan((55 * Math.PI) / 180), T30 = Math.tan(Math.PI / 6);
export const PZ5 = { belly: 0.56, nose: 1.03, noseZ: 3.12, floorF: 1.42, floorR: 1.26, deck: 1.81, top: 1.32, tub: 0.92, rearZ: -3.33 };
export const PZ5_SKIRT = { x: 1.7, tall: 0.64, tilt: 0.014, joints: [2.5, 1.68, 0.5, -0.68, -1.86, -3.04] };
export const pz5SkirtTop = (z: number): number => 1.5 - (z + 1.27) * PZ5_SKIRT.tilt;
const glacisZ = (y: number) => PZ5.noseZ - (y - PZ5.nose) * T55;
const rearZ = (y: number) => PZ5.rearZ + (PZ5.deck - y) * T30;
export const pz5HalfW = (y: number): number => PZ5.top + (PZ5.deck - y) * T30;
export const pz5Glacis = glacisZ, pz5Rear = rearZ;

function chassis(engineZ: number) {
  const { belly, nose, noseZ, floorF, floorR, deck, tub, top, rearZ: tail } = PZ5, wf = pz5HalfW(floorF), wr = pz5HalfW(floorR), { x, tall, joints } = PZ5_SKIRT, z0 = joints[0]!, z1 = joints.at(-1)!, y0 = pz5SkirtTop(z0), y1 = pz5SkirtTop(z1);
  return [
    ...panel('Glacis toe', 'hull', 'x', { y: nose, o: noseZ, lo: -tub, hi: tub }, { y: floorF, o: glacisZ(floorF), lo: -tub, hi: tub }, { mm: 80, name: 'Upper glacis' }),
    ...panel('Lower front plate', 'hull', 'x', { y: belly, o: noseZ - (nose - belly) * T55, lo: -tub, hi: tub }, { y: nose, o: noseZ, lo: -tub, hi: tub }, { mm: 60 }),
    ...both([
      plate('lower_side', 'hull', [[tub, belly, noseZ - (nose - belly) * T55], [tub, nose, noseZ], [tub, floorF, glacisZ(floorF)], [tub, floorR, rearZ(floorR)], [tub, belly, rearZ(belly)]], { mm: 40, name: 'Left lower side' }),
      plate('pannier_floor', 'hull', [[tub, floorF, glacisZ(floorF)], [wf, floorF, glacisZ(floorF)], [wr, floorR, rearZ(floorR)], [tub, floorR, rearZ(floorR)]], { mm: 16, name: 'Left pannier floor' }, [1.2, 1.7, 0]),
      plate('skirt_l', 'hull', [[x, y0 - tall, z0], [x, y0, z0], [x, y1, z1], [x, y1 - tall, z1]], { mm: 5, mat: 'spaced', name: 'Left Schürze', hidden: true }),
    ]),
    ...panel('Rear plate', 'hull', 'x', { y: floorR, o: rearZ(floorR), lo: -wr, hi: wr }, { y: deck, o: tail, lo: -top, hi: top }, { mm: 40 }),
    ...panel('Lower rear plate', 'hull', 'x', { y: belly, o: rearZ(belly), lo: -tub, hi: tub }, { y: floorR, o: rearZ(floorR), lo: -tub, hi: tub }, { mm: 40 }),
    ...panel('Engine deck', 'hull', 'x', { y: deck, o: tail, lo: -top, hi: top }, { y: deck, o: engineZ, lo: -top, hi: top }, { mm: 16 }, [
      { id: 'grille_l', name: 'Left radiator grilles', mm: 8, mat: 'structural', ke: 4.5, lo: 0.6, hi: 1.27, v0: 0.07, v1: 0.985 },
      { id: 'grille_r', name: 'Right radiator grilles', mm: 8, mat: 'structural', ke: 4.5, lo: -1.27, hi: -0.6, v0: 0.07, v1: 0.985 },
    ]),
    ...panel('Forward floor', 'hull', 'x', { y: belly, o: 0.6, lo: -tub, hi: tub }, { y: belly, o: noseZ - (nose - belly) * T55, lo: -tub, hi: tub }, { mm: 25 }),
    ...panel('Rear floor', 'hull', 'x', { y: belly, o: rearZ(belly), lo: -tub, hi: tub }, { y: belly, o: 0.6, lo: -tub, hi: tub }, { mm: 16 }),
  ];
}
const FLOOR = (PZ5.floorF - PZ5.floorR) / (glacisZ(PZ5.floorF) - rearZ(PZ5.floorR));
export const pz5Floor = (z: number): number => PZ5.floorR + (z - rearZ(PZ5.floorR)) * FLOOR;
const upperFront = (top: number, insets: Inset[]) =>
  panel('Upper glacis', 'hull', 'x', { y: PZ5.floorF, o: glacisZ(PZ5.floorF), lo: -pz5HalfW(PZ5.floorF), hi: pz5HalfW(PZ5.floorF) }, { y: top, o: glacisZ(top), lo: -pz5HalfW(top), hi: pz5HalfW(top) }, { mm: 80 }, insets);
const onSide = (y: number, z: number): V3 => [pz5HalfW(y), y, z];
const v = (y: number, top: number): number => (y - PZ5.floorF) / (top - PZ5.floorF);
const bow = (x: number, y: number, top: number): Inset => ({ id: 'bow_mg', name: 'Bow MG ball', mm: 65, mat: 'cast', lo: x - 0.18, hi: x + 0.18, v0: v(y - 0.1, top), v1: v(y + 0.1, top) });
export const PANTHER_MG = [-0.565, 1.565] as const, JP_MG = [-0.91, 1.95] as const;

const drive = (engineHp: number) => [
  mod('engine', 'engine', 'Maybach HL 230 P30', 'hull', [0, 1.14, -1.98], [0.95, 0.95, 1.3], engineHp),
  mod('transmission', 'transmission', 'AK 7-200 gearbox and steering', 'hull', [0, 0.92, 2.08], [1.4, 0.5, 0.75], 90),
  mod('radiator_l', 'radiator', 'Left radiators', 'hull', [0.9, 1.54, -2.24], [0.6, 0.4, 1.3], 40),
  mod('radiator_r', 'radiator', 'Right radiators', 'hull', [-0.9, 1.54, -2.24], [0.6, 0.4, 1.3], 40),
  mod('fuel_l', 'fuel', 'Left fuel tank', 'hull', [0.72, 0.94, -1.95], [0.34, 0.5, 1], 55),
  mod('fuel_r', 'fuel', 'Right fuel tank', 'hull', [-0.72, 0.94, -1.95], [0.34, 0.5, 1], 55),
];
const front = [
  crew('driver', 'Driver', 'hull', [0.52, 1.2, 1.5], [0.52, 1.06, 0.62]),
  crew('radio', 'Radio operator', 'hull', [-0.52, 1.2, 1.5], [0.52, 1.06, 0.62]),
];
const running = { gauge: 2.61, contactLength: 3.92, trackWidth: 0.66, wheelRadius: 0.43, wheelCount: 8, clearance: 0.56 };
const paint = { base: 0x9c8555, camo: [0x4d5a34, 0x6a4028] as [number, number], roughness: 0.8, metal: 0.06 };

const PIVOT: V3 = [0, PZ5.deck, -0.45], GUN: V3 = [0, 0.43, 1.15], RING = 0.825, MUZZLE = 4.57, LOW = 0.045;
export const PANTHER_TURRET: Section[] = [
  { y: LOW, pts: [[1.09, 1.17], [1.19, 0.1], [1.225, -0.4], [1.2, -0.6], [1.09, -0.85], [0.775, -1.26]] },
  { y: [0.76, 0.79, 0.8, 0.805, 0.815, 0.84], pts: [[0.77, 0.95], [0.82, -0.05], [0.835, -0.4], [0.82, -0.52], [0.75, -0.66], [0.55, -0.9]] },
];
export const PANTHER_MANTLET: [number, number][] = [[-0.29, -0.14], [-0.31, 0.02], ...arc(0.325, -72, 72, 6), [0.31, 0.02], [0.3, -0.16]];
export const PANTHER_CUPOLA: V3 = [0.385, 0.815, -0.37];
const h = PANTHER_TURRET[0]!.pts.length, rings = PANTHER_TURRET.map(ringOf), IN: V3 = [0, 0.4, -0.1];
const dw = PZ5.top, FIREWALL = -1.42, PLATE = 1.08;

const pantherPlates = [
  ...chassis(FIREWALL),
  ...upperFront(PZ5.deck, [bow(...PANTHER_MG, PZ5.deck)]),
  ...both([plate('upper_side', 'hull', [onSide(PZ5.floorF, glacisZ(PZ5.floorF)), onSide(PZ5.deck, glacisZ(PZ5.deck)), onSide(PZ5.deck, PZ5.rearZ), onSide(PZ5.floorR, rearZ(PZ5.floorR))], { mm: 50, name: 'Left upper side' })]),
  ...panel('Hull roof', 'hull', 'x', { y: PZ5.deck, o: PLATE, lo: -dw, hi: dw }, { y: PZ5.deck, o: glacisZ(PZ5.deck), lo: -dw, hi: dw }, { mm: 40 }, [
    { id: 'driver_hatch', name: "Driver's hatch", mm: 25, lo: 0.35, hi: 0.87, v0: 0.09, v1: 0.54 },
    { id: 'radio_hatch', name: "Radio operator's hatch", mm: 25, lo: -0.87, hi: -0.35, v0: 0.09, v1: 0.54 },
  ]),
  ...ringDeck('ring_deck', 'hull', PZ5.deck, [[dw, PLATE], [dw, FIREWALL], [-dw, FIREWALL], [-dw, PLATE]], [0, PIVOT[2]], RING, { mm: 16, name: 'Hull roof' }),

  ...turretBase(RING, LOW, rings[0], { mm: 60 }, { mm: 16 }),
  ...loftPlates('turret', 'turret', rings, (seg) => {
    const { side } = wall(seg, h);
    if (side === 'front') return { mm: 60, name: 'Turret front frame' };
    if (side === 'rear') return { mm: 45, name: 'Turret rear' };
    return { mm: 45, name: sideName(side, 'turret side'), hidden: true };
  }, IN),
  ...strips('turret_roof', 'turret', rings[1]!.slice(0, h), () => ({ mm: 16, name: 'Turret roof' }), IN),
  ...ringPlates('cupola', 'turret', [PANTHER_CUPOLA[0], PANTHER_CUPOLA[1] - 0.05, PANTHER_CUPOLA[2]], 0.48, 0.36, 0.3, 12, { mm: 100, mat: 'cast', name: "Commander's cupola", hidden: true }, 'y', { mm: 16, name: 'Cupola hatch', hidden: true }),
  ...bent('mantlet', 'gun', PANTHER_MANTLET, 0.8, () => ({ mm: 100, mat: 'cast', name: 'Mantlet', hidden: true }), () => [], { mm: 80, mat: 'cast', name: 'Mantlet edge', hidden: true }),
];

export const panther_g: GroundDef = {
  kind: 'ground', id: 'panther_g', era: 'ww2', name: 'Panther Ausf. G', short: 'Panther G', nation: 'Germany', cls: 'medium', cost: 205,
  blurb: 'Steeply sloped 80 mm glacis, a superb long 75 mm gun and real cross-country pace. From the front it bullies everything; from the side it is only a medium tank.',
  tips: [
    'Stay nose-on. Do not over-angle: the 40 to 50 mm sides are full of ammunition.',
    'The long 75 punches cleanly through most fronts past a kilometre. Pick lanes with a view.',
    'Against it: hit the flanks, or the lower half of the rounded mantlet and the thin roof below it.',
  ],
  dims: [3.42, 2.99, 6.87], paint,
  crew: [
    ...front,
    crew('gunner', 'Gunner', 'turret', [0.39, 0, 0.31], [0.44, 1, 0.46]),
    crew('commander', 'Commander', 'turret', [0.37, 0.3, -0.37], [0.44, 1.3, 0.4]),
    crew('loader', 'Loader', 'turret', [-0.44, 0.02, -0.05], [0.44, 1.2, 0.5]),
  ],
  modules: [
    ...drive(120),
    mod('ammo_l', 'ammo', 'Left pannier racks', 'hull', [1.12, 1.59, 0], [0.3, 0.42, 1.2], 55, { rounds: 24, order: 3 }),
    mod('ammo_r', 'ammo', 'Right pannier racks', 'hull', [-1.12, 1.59, 0], [0.3, 0.42, 1.2], 55, { rounds: 24, order: 4 }),
    mod('ammo_fwd', 'ammo', 'Forward hull racks', 'hull', [0, 0.9, 1.25], [0.5, 0.56, 0.5], 55, { rounds: 18, order: 2 }),
    mod('ammo_low', 'ammo', 'Hull floor racks', 'hull', [0.72, 0.84, 0.4], [0.3, 0.44, 0.9], 55, { rounds: 16, order: 1 }),
    mod('breech', 'breech', 'KwK 42 breech', 'gun', [0, 0, -0.69], [0.38, 0.4, 1], 85),
    barrel(0.37, MUZZLE, 0.17, 65),
    mod('traverse', 'traverse', 'Hydraulic traverse', 'turret', [0.1, -0.95, 0.1], [0.4, 0.32, 0.4], 50),
    mod('elevation', 'elevation', 'Elevation gear', 'turret', [0.24, 0.2, 0.8], [0.12, 0.28, 0.24], 40),
    mod('optics', 'optics', 'TZF 12a sight', 'gun', [0.36, 0.04, 0.0], [0.1, 0.12, 0.4], 20),
    ...tracks(2.61, 0.66, 1.12, 6, 85),
  ],
  plates: pantherPlates,
  weapons: [
    cannon('main', '7.5 cm KwK 42 L/70', MUZZLE, [{ shell: PZGR39_42, count: 45 }, { shell: SPRGR_42, count: 31 }, { shell: PZGR40_42, count: 6, limited: true }], 6.6, 0.32),
    mg34([-0.5, 0.03, 0.4], 5100),
  ],
  massT: 45.5, powerHp: 700, topKmh: 46, reverseKmh: 5, hullTraverseDegS: 28, neutralSteer: true,
  running,
  turret: { pivot: PIVOT, traverseDegS: 20 },
  gun: { pivot: GUN, elevMin: -8, elevMax: 18, elevDegS: 5, barrelLength: MUZZLE, barrelRadius: 0.075, stabilizer: 'none' },
  optics: { zooms: [2.5, 5], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 2,
};

export const JP = { roofF: 2.44, roofR: 2.63, rearBottom: -1.46, rearTop: -0.94, gunX: -0.08, gunY: 2.01, gunZ: 1.35, muzzle: 5.09 };
export const JP_MANTLET: [number, number][] = [[-0.24, 0.3], [-0.24, 0.86], [-0.17, 0.95], [0.17, 0.95], [0.33, 0.55], [0.39, 0.26], [0.36, 0.05]];
const { roofF, roofR, rearBottom, rearTop } = JP, SPAN = glacisZ(roofF) - rearTop;
export const jpRoof = (z: number): number => roofR + ((z - rearTop) / SPAN) * (roofF - roofR);
const k = (z: number): number => (z - rearTop) / SPAN;
const jagdPlates = [
  ...chassis(rearBottom),
  ...upperFront(roofF, [
    bow(...JP_MG, roofF),
    { id: 'gun_collar', name: 'Gun collar', mm: 50, mat: 'cast', lo: JP.gunX - 0.42, hi: JP.gunX + 0.42, v0: v(1.7, roofF), v1: v(2.36, roofF), hidden: true },
    { id: 'driver_scope', name: "Driver's periscope slot", mm: 40, lo: 0.45, hi: 0.67, v0: v(1.9, roofF), v1: v(2.0, roofF) },
  ]),
  ...both([
    plate('casemate_side', 'hull', [onSide(PZ5.floorF, glacisZ(PZ5.floorF)), onSide(roofF, glacisZ(roofF)), onSide(roofR, rearTop), onSide(PZ5.deck, rearBottom), onSide(pz5Floor(rearBottom), rearBottom)], { mm: 50, name: 'Left casemate side' }),
    plate('engine_side', 'hull', [onSide(pz5Floor(rearBottom), rearBottom), onSide(PZ5.deck, rearBottom), onSide(PZ5.deck, PZ5.rearZ), onSide(PZ5.floorR, rearZ(PZ5.floorR))], { mm: 50, name: 'Left engine side' }),
  ]),
  ...panel('Casemate rear', 'hull', 'x', { y: PZ5.deck, o: rearBottom, lo: -dw, hi: dw }, { y: roofR, o: rearTop, lo: -pz5HalfW(roofR), hi: pz5HalfW(roofR) }, { mm: 40 }, [
    { id: 'rear_hatch', name: 'Rear crew hatch', mm: 25, lo: -0.21, hi: 0.21, v0: 0.28, v1: 0.74 },
  ], [0, 1.6, 0]),
  ...panel('Casemate roof', 'hull', 'x', { y: roofR, o: rearTop, lo: -pz5HalfW(roofR), hi: pz5HalfW(roofR) }, { y: roofF, o: glacisZ(roofF), lo: -pz5HalfW(roofF), hi: pz5HalfW(roofF) }, { mm: 25 }, [
    { id: 'roof_hatch_l', name: "Loader's hatch", mm: 16, lo: 0.23, hi: 0.75, v0: k(-0.88), v1: k(-0.36) },
    { id: 'roof_hatch_r', name: "Commander's hatch", mm: 16, lo: -0.75, hi: -0.23, v0: k(0.02), v1: k(0.54) },
  ]),
  ...bent('mantlet', 'gun', JP_MANTLET, 0.35, () => ({ mm: 100, mat: 'cast', name: 'Saukopf mantlet', hidden: true }), () => [], { mm: 80, mat: 'cast', name: 'Mantlet side', hidden: true }),
];

export const jagdpanther: GroundDef = {
  kind: 'ground', id: 'jagdpanther', era: 'ww2', name: 'Jagdpanther', short: 'Jagdpanther', nation: 'Germany', cls: 'td', cost: 300,
  blurb: 'The Panther chassis carrying the 88 mm L/71 behind one unbroken sloped plate. It outranges anything on the field, as long as the field stays in front of it.',
  tips: [
    'Only about 11 degrees of gun traverse each way: line the hull up first, then fine-aim.',
    'Fight past 800 m. The 88 L/71 still goes through nearly everything there and the glacis rarely gives in.',
    'Against it: get beside it. The 50 mm sides and the thin rear casemate wall open straight into the ammunition.',
  ],
  dims: [3.42, 2.72, 6.87], paint,
  crew: [
    ...front,
    crew('gunner', 'Gunner', 'hull', [0.52, 1.62, 0.68], [0.46, 1, 0.48]),
    crew('commander', 'Commander', 'hull', [-0.5, 1.76, 0.2], [0.46, 1.2, 0.46]),
    crew('loader', 'Loader', 'hull', [0.46, 1.64, -0.3], [0.48, 1.3, 0.5]),
  ],
  modules: [
    ...drive(120),
    mod('ammo_l', 'ammo', 'Left casemate racks', 'hull', [1.08, 1.64, 0], [0.3, 0.5, 1.3], 55, { rounds: 19, order: 3 }),
    mod('ammo_r', 'ammo', 'Right casemate racks', 'hull', [-1.08, 1.64, 0], [0.3, 0.5, 1.3], 55, { rounds: 19, order: 4 }),
    mod('ammo_low_l', 'ammo', 'Left hull racks', 'hull', [0.74, 0.84, 0.3], [0.28, 0.42, 1.1], 55, { rounds: 10, order: 1 }),
    mod('ammo_low_r', 'ammo', 'Right hull racks', 'hull', [-0.74, 0.84, 0.3], [0.28, 0.42, 1.1], 55, { rounds: 9, order: 2 }),
    mod('breech', 'breech', 'PaK 43/3 breech', 'gun', [0, 0, -0.55], [0.42, 0.44, 1.2], 95),
    barrel(0.88, JP.muzzle, 0.19, 70),
    mod('traverse', 'traverse', 'Gun traverse gear', 'hull', [0.26, 1.6, 1.2], [0.3, 0.2, 0.3], 45),
    mod('elevation', 'elevation', 'Elevation gear', 'hull', [0.3, 1.86, 1.05], [0.14, 0.26, 0.26], 40),
    mod('optics', 'optics', 'SflZF 1a periscope', 'hull', [0.52, 2.26, 0.62], [0.14, 0.26, 0.16], 20),
    ...tracks(2.61, 0.66, 1.12, 6, 85),
  ],
  plates: jagdPlates,
  weapons: [
    cannon('main', '8.8 cm PaK 43/3 L/71', JP.muzzle, [{ shell: PZGR39_43, count: 33 }, { shell: SPRGR_43, count: 18 }, { shell: PZGR40_43, count: 6, limited: true }], 8.6, 0.28),
    mg34([JP_MG[0], JP_MG[1] + 0.037, glacisZ(JP_MG[1]) + 0.38], 600, 'bow', 'MG 34 (bow)', 'hull'),
  ],
  massT: 46, powerHp: 700, topKmh: 46, reverseKmh: 5, hullTraverseDegS: 28, neutralSteer: true,
  running,
  turret: { pivot: [JP.gunX, JP.gunY, JP.gunZ], traverseDegS: 8, yawLimit: [-11, 11] },
  gun: { pivot: [0, 0, 0], elevMin: -8, elevMax: 14, elevDegS: 5, barrelLength: JP.muzzle, barrelRadius: 0.085, stabilizer: 'none' },
  optics: { zooms: [3, 6], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 2,
};
