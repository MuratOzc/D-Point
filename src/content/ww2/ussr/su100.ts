import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate, ringPlates } from '../../blueprint.ts';
import { BR412, cannon, O412 } from '../rounds.ts';
import { arc, barrel, bent, both, crew, mod, panel, ringDeck, tracks } from '../shape.ts';
import { T34_RUNNING, T34H, t34Drive, t34EngineDeck, t34Flanks, t34Floor, t34HalfW, t34Tail } from './t34.ts';

const { belly, floor, deck } = T34H, LEAN = 0.4286;
export const SU100 = { nose: 0.8, noseZ: 2.88, roof: 1.97, rear: -0.05, gun: [-0.26, 1.53, 1.95] as V3, muzzle: 4.63, cupola: [-0.79, 1.97, 0.915] as V3, bulge: 0.41 };
const { nose, noseZ, roof, rear, gun, muzzle, cupola: C, bulge } = SU100;
export const su100Front = (y: number): number => noseZ - (y - nose) * 1.1918;
export const su100HalfW = (y: number): number => T34H.wide - (y - floor) * LEAN;
export const SU100_MANTLET = arc(0.4, -62, 62, 6, 0, 0.22);

const top = su100Front(roof), foot = su100Front(floor), w = su100HalfW(roof), wDeck = su100HalfW(deck), deckW = t34HalfW(deck), IN: V3 = [0, 1.4, 0.6];
const v = (y: number) => (y - floor) / (roof - floor), r = (z: number) => (z - rear) / (top - rear);
const HATCH = -0.28, edge = Math.acos((w + C[0]) / bulge);
const rim = Array.from({ length: 9 }, (_, i): V3 => { const a = edge * (i / 4 - 1); return [C[0] - bulge * Math.cos(a), roof, C[2] + bulge * Math.sin(a)]; });
const down = ([x, , z]: V3): V3 => [x, roof - (-x - w) / LEAN, z];
const sill = (z: number): V3 => [-T34H.wide, floor, z];
const rightWall = [
  [sill(rear), sill(rim[0]![2]), rim[0]!, [-w, roof, rear] as V3],
  ...rim.slice(0, -1).map((a, i) => [sill(a[2]), sill(rim[i + 1]![2]), down(rim[i + 1]!), down(a)]),
  [sill(rim[8]![2]), sill(foot), [-w, roof, top] as V3, rim[8]!],
];

const plates = [
  ...panel('Upper glacis', 'hull', 'x', { y: floor, o: foot, lo: -T34H.wide, hi: T34H.wide }, { y: roof, o: top, lo: -w, hi: w }, { mm: 75 }, [
    { id: 'driver_hatch', name: "Driver's hatch", mm: 75, mat: 'cast', ke: 0.9, lo: 0.3, hi: 0.86, v0: v(1.25), v1: v(1.68) },
    { id: 'gun_collar', name: 'Gun mount casting', mm: 50, mat: 'cast', lo: -0.66, hi: 0.14, v0: v(1.2), v1: v(1.9), hidden: true },
  ]),
  ...panel('Glacis toe', 'hull', 'x', { y: nose, o: noseZ, lo: -T34H.tub, hi: T34H.tub }, { y: floor, o: foot, lo: -T34H.tub, hi: T34H.tub }, { mm: 75, name: 'Upper glacis' }),
  ...panel('Lower front plate', 'hull', 'x', { y: belly, o: 2.2, lo: -T34H.tub, hi: T34H.tub }, { y: nose, o: noseZ, lo: -T34H.tub, hi: T34H.tub }, { mm: 45 }),
  ...t34Flanks(
    plate('engine_side', 'hull', [[T34H.wide, floor, rear], [deckW, deck, rear], [deckW, deck, T34H.ring], [t34HalfW(T34H.tail), T34H.tail, T34H.tailZ], [T34H.wide, floor, -2.97]], { mm: 45, name: 'Left engine side' }),
    [[belly, 2.2], [nose, noseZ], [floor, foot]],
  ),
  plate('casemate_side_l', 'hull', [[T34H.wide, floor, rear], [T34H.wide, floor, foot], [w, roof, top], [w, roof, rear]], { mm: 45, name: 'Left casemate side' }, IN),
  ...rightWall.map((q, i) => plate(i ? `casemate_side_r_${i}` : 'casemate_side_r', 'hull', q, { mm: 45, name: 'Right casemate side' }, IN)),
  ...rim.slice(0, -1).map((a, i) => {
    const b = rim[i + 1]!, vs = i === 0 ? [a, b, down(b)] : i === 7 ? [a, b, down(a)] : [a, b, down(b), down(a)];
    return plate(`bulge_${i}`, 'hull', vs, { mm: 45, mat: 'cast', name: "Commander's bulge", hidden: true }, C);
  }),
  ...ringDeck('cupola_deck', 'hull', roof, [[HATCH, top], [-w, top], ...[...rim].reverse().map((p): [number, number] => [p[0], p[2]]), [-w, rear], [HATCH, rear]], [C[0], C[2]], 0.36, { mm: 20, name: 'Casemate roof' }),
  ...ringPlates('cupola', 'hull', C, 0.38, 0.34, 0.22, 12, { mm: 90, mat: 'cast', name: "Commander's cupola", hidden: true }, 'y', { mm: 20, name: 'Cupola hatch', hidden: true }),
  ...panel('Casemate roof', 'hull', 'x', { y: roof, o: rear, lo: HATCH, hi: w }, { y: roof, o: top, lo: HATCH, hi: w }, { mm: 20 }, [
    { id: 'loader_hatch', name: "Loader's hatch", mm: 20, lo: HATCH, hi: 0.47, v0: r(0), v1: r(0.55) },
    { id: 'roof_hatch', name: "Gunner's hatch", mm: 20, lo: -0.06, hi: 0.57, v0: r(0.75), v1: r(1.38) },
  ]),
  ...panel('Casemate rear', 'hull', 'x', { y: deck, o: rear, lo: -wDeck, hi: wDeck }, { y: roof, o: rear, lo: -w, hi: w }, { mm: 45 }, [], IN),
  ...both([plate('casemate_corner', 'hull', [[T34H.wide, floor, rear], [wDeck, deck, rear], [deckW, deck, rear]], { mm: 45, name: 'Left casemate rear' }, IN)]),
  ...t34Tail(),
  ...panel('Forward engine deck', 'hull', 'x', { y: deck, o: T34H.ring, lo: -deckW, hi: deckW }, { y: deck, o: rear, lo: -deckW, hi: deckW }, { mm: 20, name: 'Engine deck' }),
  ...t34EngineDeck(),
  ...t34Floor(),
  ...bent('mantlet', 'gun', SU100_MANTLET, 0.4, () => ({ mm: 110, mat: 'cast', name: 'Gun mantlet', hidden: true }), () => [], { mm: 75, mat: 'cast', name: 'Mantlet side', hidden: true }),
];

export const su100: GroundDef = {
  kind: 'ground', id: 'su100', era: 'ww2', name: 'SU-100', short: 'SU-100', nation: 'USSR', cls: 'td', cost: 210,
  blurb: 'The hull of the T-34 with a 100 mm gun behind a sloped 75 mm plate. It is low and quick and goes through more armour than any other gun on its side, but the gun hardly turns.',
  tips: [
    'The gun swings only 8 degrees each way. Line the hull up first, then fine-aim.',
    'There is no machine gun and the reload is long: shoot, back off, shoot again.',
    'Against it: the 45 mm sides and the bulge under the cupola are thin, and shells line the left wall.',
  ],
  dims: [3, 2.25, 6.1], paint: { base: 0x434a31, camo: [0x434a31, 0x434a31], roughness: 0.8, metal: 0.05 },
  crew: [
    crew('driver', 'Driver', 'hull', [0.55, 0.98, 1.5], [0.5, 1.04, 0.6]),
    crew('gunner', 'Gunner', 'hull', [0.42, 1.32, 0.75], [0.46, 1.1, 0.48]),
    crew('commander', 'Commander', 'hull', [-0.75, 1.47, 0.9], [0.42, 0.94, 0.46]),
    crew('loader', 'Loader', 'hull', [0.4, 1.36, 0.25], [0.46, 1.14, 0.46]),
  ],
  modules: [
    ...t34Drive(),
    mod('fuel_l', 'fuel', 'Left fuel tank', 'hull', [0.97, 1.16, -1], [0.28, 0.3, 1.3], 45),
    mod('fuel_r', 'fuel', 'Right fuel tank', 'hull', [-0.97, 1.16, -1], [0.28, 0.3, 1.3], 45),
    mod('fuel_rear', 'fuel', 'Engine bay fuel tank', 'hull', [0.66, 0.78, -1.2], [0.36, 0.6, 1], 45),
    mod('ammo_side', 'ammo', 'Left wall rack', 'hull', [0.98, 1.27, 0.45], [0.3, 0.5, 0.9], 55, { rounds: 17, order: 2 }),
    mod('ammo_rear', 'ammo', 'Rear wall rack', 'hull', [-0.45, 1.2, 0.12], [0.6, 0.9, 0.24], 55, { rounds: 8, order: 1 }),
    mod('ammo_floor', 'ammo', 'Floor rack', 'hull', [0.1, 0.52, 0.3], [0.9, 0.2, 0.9], 55, { rounds: 8, order: 0 }),
    mod('breech', 'breech', 'D-10S breech', 'gun', [0, 0, -0.72], [0.4, 0.42, 1], 95),
    barrel(0.62, muzzle, 0.2, 75),
    mod('traverse', 'traverse', 'Gun traverse gear', 'hull', [0.02, 1.3, 1.62], [0.24, 0.2, 0.3], 45),
    mod('elevation', 'elevation', 'Elevation gear', 'hull', [0.08, 1.56, 1.45], [0.14, 0.26, 0.26], 40),
    mod('optics', 'optics', 'TSh-19 sight', 'gun', [0.31, 0.02, -0.05], [0.09, 0.1, 0.4], 20),
    ...tracks(2.45, 0.5, 0.95, 5.7, 75),
  ],
  plates,
  weapons: [cannon('main', '100 mm D-10S', muzzle, [{ shell: BR412, count: 21 }, { shell: O412, count: 12 }], 9.6, 0.4)],
  massT: 31.6, powerHp: 500, topKmh: 48, reverseKmh: 8, hullTraverseDegS: 33, neutralSteer: false,
  running: T34_RUNNING,
  turret: { pivot: gun, traverseDegS: 6, yawLimit: [-8, 8] },
  gun: { pivot: [0, 0, 0], elevMin: -3, elevMax: 18, elevDegS: 5, barrelLength: muzzle, barrelRadius: 0.09, stabilizer: 'none' },
  optics: { zooms: [2, 4], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 2,
};
