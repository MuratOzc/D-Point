import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate, ringPlates } from '../../blueprint.ts';
import { cannon, mg34, PZGR39_42, PZGR39_43, PZGR40_42, PZGR40_43, SPRGR_42, SPRGR_43 } from '../rounds.ts';
import { arc, barrel, bent, both, crew, facetTop, loftPlates, mod, panel, ringDeck, ringOf, sideName, strips, tracks, turretBase, wall, type Half, type Inset, type Section } from '../shape.ts';

const T55 = Math.tan((55 * Math.PI) / 180), T30 = Math.tan(Math.PI / 6), LEAN = 0.554;
export const PZ5 = { belly: 0.56, nose: 0.98, noseZ: 3.22, floorY: 1.17, deck: 1.8, tub: 0.93, wide: 1.6, rearZ: -3.2 };
const glacisZ = (y: number) => PZ5.noseZ - (y - PZ5.nose) * T55;
const rearZ = (y: number) => PZ5.rearZ + (PZ5.deck - y) * T30;
export const pz5HalfW = (y: number): number => PZ5.wide - (y - PZ5.floorY) * LEAN;
export const pz5Glacis = glacisZ;

function chassis(engineZ: number) {
  const { belly, nose, noseZ, floorY, deck, tub, wide } = PZ5, dw = pz5HalfW(deck);
  return [
    ...panel('Glacis toe', 'hull', 'x', { y: nose, o: noseZ, lo: -tub, hi: tub }, { y: floorY, o: glacisZ(floorY), lo: -tub, hi: tub }, { mm: 80, name: 'Upper glacis' }),
    ...panel('Lower front plate', 'hull', 'x', { y: belly, o: noseZ - (nose - belly) * T55, lo: -tub, hi: tub }, { y: nose, o: noseZ, lo: -tub, hi: tub }, { mm: 60 }),
    ...both([
      plate('lower_side', 'hull', [[tub, belly, noseZ - (nose - belly) * T55], [tub, nose, noseZ], [tub, floorY, glacisZ(floorY)], [tub, floorY, rearZ(floorY)], [tub, belly, rearZ(belly)]], { mm: 40, name: 'Left lower side' }),
      plate('pannier_floor', 'hull', [[tub, floorY, glacisZ(floorY)], [wide, floorY, glacisZ(floorY)], [wide, floorY, rearZ(floorY)], [tub, floorY, rearZ(floorY)]], { mm: 16, name: 'Left pannier floor' }, [1.2, 1.6, 0]),
    ]),
    ...panel('Rear plate', 'hull', 'x', { y: floorY, o: rearZ(floorY), lo: -wide, hi: wide }, { y: deck, o: PZ5.rearZ, lo: -dw, hi: dw }, { mm: 40 }),
    ...panel('Lower rear plate', 'hull', 'x', { y: belly, o: rearZ(belly), lo: -tub, hi: tub }, { y: floorY, o: rearZ(floorY), lo: -tub, hi: tub }, { mm: 40 }),
    ...panel('Engine deck', 'hull', 'x', { y: deck, o: PZ5.rearZ, lo: -dw, hi: dw }, { y: deck, o: engineZ, lo: -dw, hi: dw }, { mm: 16 }, [
      { id: 'grille_l', name: 'Left radiator grilles', mm: 8, mat: 'structural', ke: 4.5, lo: 0.55, hi: 1.13, v0: 0.12, v1: 0.88 },
      { id: 'grille_r', name: 'Right radiator grilles', mm: 8, mat: 'structural', ke: 4.5, lo: -1.13, hi: -0.55, v0: 0.12, v1: 0.88 },
    ]),
    ...panel('Forward floor', 'hull', 'x', { y: belly, o: 0.6, lo: -tub, hi: tub }, { y: belly, o: noseZ - (nose - belly) * T55, lo: -tub, hi: tub }, { mm: 25 }),
    ...panel('Rear floor', 'hull', 'x', { y: belly, o: rearZ(belly), lo: -tub, hi: tub }, { y: belly, o: 0.6, lo: -tub, hi: tub }, { mm: 16 }),
    ...both([plate('skirt_l', 'hull', [[1.68, 0.86, 2.5], [1.68, 1.17, 2.5], [1.68, 1.17, -2.6], [1.68, 0.86, -2.6]], { mm: 5, mat: 'spaced', name: 'Left Schürze', hidden: true })]),
  ];
}
const upperFront = (top: number, insets: Inset[]) =>
  panel('Upper glacis', 'hull', 'x', { y: PZ5.floorY, o: glacisZ(PZ5.floorY), lo: -PZ5.wide, hi: PZ5.wide }, { y: top, o: glacisZ(top), lo: -pz5HalfW(top), hi: pz5HalfW(top) }, { mm: 80 }, insets);
const sideFrom = (id: string, name: string, z0: number, z1: number, rear: boolean) => both([
  plate(id, 'hull', [
    [PZ5.wide, PZ5.floorY, z0], [pz5HalfW(PZ5.deck), PZ5.deck, z0 === glacisZ(PZ5.floorY) ? glacisZ(PZ5.deck) : z0],
    [pz5HalfW(PZ5.deck), PZ5.deck, rear ? PZ5.rearZ : z1], [PZ5.wide, PZ5.floorY, rear ? rearZ(PZ5.floorY) : z1],
  ], { mm: 50, name }),
]);
const bow: Inset = { id: 'bow_mg', name: 'Bow MG ball', mm: 65, mat: 'cast', lo: -0.78, hi: -0.42, v0: 0.34, v1: 0.8 };

const drive = (engineHp: number) => [
  mod('engine', 'engine', 'Maybach HL 230 P30', 'hull', [0, 1.14, -1.85], [0.95, 0.95, 1.3], engineHp),
  mod('transmission', 'transmission', 'AK 7-200 gearbox and steering', 'hull', [0, 0.9, 2.2], [1.4, 0.5, 0.75], 90),
  mod('radiator_l', 'radiator', 'Left radiators', 'hull', [0.88, 1.52, -1.95], [0.6, 0.4, 1.3], 40),
  mod('radiator_r', 'radiator', 'Right radiators', 'hull', [-0.88, 1.52, -1.95], [0.6, 0.4, 1.3], 40),
  mod('fuel_l', 'fuel', 'Left fuel tank', 'hull', [0.72, 0.92, -1.6], [0.34, 0.5, 1], 55),
  mod('fuel_r', 'fuel', 'Right fuel tank', 'hull', [-0.72, 0.92, -1.6], [0.34, 0.5, 1], 55),
];
const front = [
  crew('driver', 'Driver', 'hull', [0.52, 1.2, 1.62], [0.52, 1.06, 0.62]),
  crew('radio', 'Radio operator', 'hull', [-0.52, 1.2, 1.62], [0.52, 1.06, 0.62]),
];
const running = { gauge: 2.61, contactLength: 3.92, trackWidth: 0.66, wheelRadius: 0.43, wheelCount: 8, clearance: 0.56 };
const paint = { base: 0x9c8555, camo: [0x4d5a34, 0x6a4028] as [number, number], roughness: 0.8, metal: 0.06 };

const PIVOT: V3 = [0, PZ5.deck, 0.25], GUN: V3 = [0, 0.38, 0.93], RING = 0.825, MUZZLE = 4.05;
const FOOT: Half = [[0.92, 1], [1.05, 0.35], [1.06, -0.5], [0.78, -1.26]];
export const PANTHER_TURRET: Section[] = [{ y: 0.03, pts: FOOT }, facetTop(FOOT, 0.03, 0.8, [0.17, 0.36, 0.36, 0.36, 0.37], [0.72, 0.79, 0.81, 0.79])];
export const PANTHER_MANTLET: [number, number][] = [[-0.35, 0.06], [-0.35, 0.24], ...arc(0.37, -30, 85, 6)];
const h = 4, rings = PANTHER_TURRET.map(ringOf), IN: V3 = [0, 0.4, -0.1];
const dw = pz5HalfW(PZ5.deck);

const pantherPlates = [
  ...chassis(-0.75),
  ...upperFront(PZ5.deck, [bow]),
  ...sideFrom('upper_side', 'Left upper side', glacisZ(PZ5.floorY), 0, true),
  ...panel('Hull roof', 'hull', 'x', { y: PZ5.deck, o: 1.22, lo: -dw, hi: dw }, { y: PZ5.deck, o: glacisZ(PZ5.deck), lo: -dw, hi: dw }, { mm: 40 }, [
    { id: 'driver_hatch', name: "Driver's hatch", mm: 25, lo: 0.3, hi: 0.86, v0: 0.1, v1: 0.72 },
    { id: 'radio_hatch', name: "Radio operator's hatch", mm: 25, lo: -0.86, hi: -0.3, v0: 0.1, v1: 0.72 },
  ]),
  ...ringDeck('ring_deck', 'hull', PZ5.deck, [[dw, 1.22], [dw, -0.75], [-dw, -0.75], [-dw, 1.22]], [0, PIVOT[2]], RING, { mm: 16, name: 'Hull roof' }),

  ...turretBase(RING, 0.03, rings[0], { mm: 60 }, { mm: 16 }),
  ...loftPlates('turret', 'turret', rings, (seg) => {
    const { side } = wall(seg, h);
    if (side === 'front') return { mm: 60, name: 'Turret front frame' };
    if (side === 'rear') return { mm: 45, name: 'Turret rear' };
    return { mm: 45, name: sideName(side, 'turret side') };
  }, IN),
  ...strips('turret_roof', 'turret', rings[1]!.slice(0, h), () => ({ mm: 16, name: 'Turret roof' }), IN),
  ...ringPlates('cupola', 'turret', [0.33, 0.78, -0.42], 0.37, 0.32, 0.25, 12, { mm: 100, mat: 'cast', name: "Commander's cupola", hidden: true }, 'y', { mm: 16, name: 'Cupola hatch', hidden: true }),
  ...bent('mantlet', 'gun', PANTHER_MANTLET, 0.88, () => ({ mm: 100, mat: 'cast', name: 'Mantlet', hidden: true }), () => [], { mm: 80, mat: 'cast', name: 'Mantlet edge', hidden: true }),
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
    crew('commander', 'Commander', 'turret', [0.33, 0.3, -0.4], [0.44, 1.3, 0.4]),
    crew('loader', 'Loader', 'turret', [-0.44, 0.02, -0.05], [0.44, 1.2, 0.5]),
  ],
  modules: [
    ...drive(120),
    mod('ammo_l', 'ammo', 'Left pannier racks', 'hull', [1.12, 1.45, 0], [0.3, 0.42, 1.2], 55, { rounds: 24, order: 3 }),
    mod('ammo_r', 'ammo', 'Right pannier racks', 'hull', [-1.12, 1.45, 0], [0.3, 0.42, 1.2], 55, { rounds: 24, order: 4 }),
    mod('ammo_fwd', 'ammo', 'Forward hull racks', 'hull', [0, 0.9, 1.25], [0.5, 0.56, 0.5], 55, { rounds: 18, order: 2 }),
    mod('ammo_low', 'ammo', 'Hull floor racks', 'hull', [0.72, 0.84, 0.4], [0.3, 0.44, 0.9], 55, { rounds: 16, order: 1 }),
    mod('breech', 'breech', 'KwK 42 breech', 'gun', [0, 0, -0.55], [0.38, 0.4, 1], 85),
    barrel(0.37, MUZZLE, 0.17, 65),
    mod('traverse', 'traverse', 'Hydraulic traverse', 'turret', [0.1, -0.95, 0.1], [0.4, 0.32, 0.4], 50),
    mod('elevation', 'elevation', 'Elevation gear', 'turret', [0.24, 0.2, 0.62], [0.12, 0.28, 0.24], 40),
    mod('optics', 'optics', 'TZF 12a sight', 'gun', [0.36, 0.04, 0.05], [0.1, 0.12, 0.4], 20),
    ...tracks(2.61, 0.66, 1.12, 6, 85),
  ],
  plates: pantherPlates,
  weapons: [
    cannon('main', '7.5 cm KwK 42 L/70', MUZZLE, [{ shell: PZGR39_42, count: 45 }, { shell: SPRGR_42, count: 31 }, { shell: PZGR40_42, count: 6, limited: true }], 6.6, 0.32),
    mg34([-0.36, 0.05, 0.52], 5100),
  ],
  massT: 45.5, powerHp: 700, topKmh: 46, reverseKmh: 5, hullTraverseDegS: 28, neutralSteer: true,
  running,
  turret: { pivot: PIVOT, traverseDegS: 20 },
  gun: { pivot: GUN, elevMin: -8, elevMax: 18, elevDegS: 5, barrelLength: MUZZLE, barrelRadius: 0.075, stabilizer: 'none' },
  optics: { zooms: [2.5, 5], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 2,
};

export const JP = { roof: 2.42, rearBottom: -1.05, rearTop: -0.62, gunY: 1.92, gunZ: 1.35, muzzle: 5.09 };
export const JP_MANTLET: [number, number][] = [[-0.3, 0.3], [-0.32, 0.74], [-0.2, 0.88], [0.18, 0.88], [0.28, 0.72], [0.29, 0.1]];
const rw = pz5HalfW(JP.roof);
const v = (y: number): number => (y - PZ5.floorY) / (JP.roof - PZ5.floorY);

const jagdPlates = [
  ...chassis(JP.rearBottom),
  ...upperFront(JP.roof, [
    { ...bow, v0: v(1.42), v1: v(1.7) },
    { id: 'gun_collar', name: 'Gun collar', mm: 50, mat: 'cast', lo: -0.4, hi: 0.4, v0: v(1.62), v1: v(2.2), hidden: true },
    { id: 'driver_scope', name: "Driver's periscope slot", mm: 40, lo: 0.52, hi: 0.76, v0: v(1.72), v1: v(1.86) },
  ]),
  ...both([
    plate('casemate_side', 'hull', [[PZ5.wide, PZ5.floorY, glacisZ(PZ5.floorY)], [rw, JP.roof, glacisZ(JP.roof)], [rw, JP.roof, JP.rearTop], [dw, PZ5.deck, JP.rearBottom], [PZ5.wide, PZ5.floorY, JP.rearBottom]], { mm: 50, name: 'Left casemate side' }),
  ]),
  ...sideFrom('engine_side', 'Left engine side', JP.rearBottom, 0, true),
  ...panel('Casemate rear', 'hull', 'x', { y: PZ5.deck, o: JP.rearBottom, lo: -dw, hi: dw }, { y: JP.roof, o: JP.rearTop, lo: -rw, hi: rw }, { mm: 40 }, [
    { id: 'rear_hatch', name: 'Rear crew hatch', mm: 25, lo: -0.3, hi: 0.3, v0: 0.18, v1: 0.8 },
  ], [0, 1.6, 0]),
  ...panel('Casemate roof', 'hull', 'x', { y: JP.roof, o: JP.rearTop, lo: -rw, hi: rw }, { y: JP.roof, o: glacisZ(JP.roof), lo: -rw, hi: rw }, { mm: 25 }, [
    { id: 'roof_hatch_l', name: "Loader's hatch", mm: 16, lo: 0.2, hi: 0.74, v0: 0.08, v1: 0.38 },
    { id: 'roof_hatch_r', name: "Commander's hatch", mm: 16, lo: -0.74, hi: -0.2, v0: 0.08, v1: 0.38 },
  ]),
  ...bent('mantlet', 'gun', JP_MANTLET, 0.33, () => ({ mm: 100, mat: 'cast', name: 'Saukopf mantlet', hidden: true }), () => [], { mm: 80, mat: 'cast', name: 'Mantlet side', hidden: true }),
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
    crew('commander', 'Commander', 'hull', [-0.5, 1.7, -0.32], [0.46, 1.2, 0.46]),
    crew('loader', 'Loader', 'hull', [0.46, 1.64, -0.3], [0.48, 1.3, 0.5]),
  ],
  modules: [
    ...drive(120),
    mod('ammo_l', 'ammo', 'Left casemate racks', 'hull', [1.08, 1.48, 0], [0.3, 0.5, 1.3], 55, { rounds: 19, order: 3 }),
    mod('ammo_r', 'ammo', 'Right casemate racks', 'hull', [-1.08, 1.48, 0], [0.3, 0.5, 1.3], 55, { rounds: 19, order: 4 }),
    mod('ammo_low_l', 'ammo', 'Left hull racks', 'hull', [0.74, 0.84, 0.3], [0.28, 0.42, 1.1], 55, { rounds: 10, order: 1 }),
    mod('ammo_low_r', 'ammo', 'Right hull racks', 'hull', [-0.74, 0.84, 0.3], [0.28, 0.42, 1.1], 55, { rounds: 9, order: 2 }),
    mod('breech', 'breech', 'PaK 43/3 breech', 'gun', [0, 0, -0.45], [0.42, 0.44, 1.2], 95),
    barrel(0.88, JP.muzzle, 0.19, 70),
    mod('traverse', 'traverse', 'Gun traverse gear', 'hull', [0.26, 1.6, 1.2], [0.3, 0.2, 0.3], 45),
    mod('elevation', 'elevation', 'Elevation gear', 'hull', [0.3, 1.86, 1.05], [0.14, 0.26, 0.26], 40),
    mod('optics', 'optics', 'SflZF 1a periscope', 'hull', [0.52, 2.26, 0.62], [0.14, 0.26, 0.16], 20),
    ...tracks(2.61, 0.66, 1.12, 6, 85),
  ],
  plates: jagdPlates,
  weapons: [
    cannon('main', '8.8 cm PaK 43/3 L/71', JP.muzzle, [{ shell: PZGR39_43, count: 33 }, { shell: SPRGR_43, count: 18 }, { shell: PZGR40_43, count: 6, limited: true }], 8.6, 0.28),
    mg34([-0.6, -0.36, 1.2], 600, 'bow', 'MG 34 (bow)'),
  ],
  massT: 46, powerHp: 700, topKmh: 46, reverseKmh: 5, hullTraverseDegS: 28, neutralSteer: true,
  running,
  turret: { pivot: [0, JP.gunY, JP.gunZ], traverseDegS: 8, yawLimit: [-11, 11] },
  gun: { pivot: [0, 0, 0], elevMin: -8, elevMax: 14, elevDegS: 5, barrelLength: JP.muzzle, barrelRadius: 0.085, stabilizer: 'none' },
  optics: { zooms: [3, 6], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 2,
};
