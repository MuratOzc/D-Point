import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate } from '../../blueprint.ts';
import { cannon, M42A1, M62, M79, M93, m2hb } from '../rounds.ts';
import { barrel, bent, both, crew, loftPlates, mod, panel, ringDeck, ringOf, sideName, strips, tracks, turretBase, wall, type Section } from '../shape.ts';

const PIVOT: V3 = [0, 1.47, 0.05], GUN: V3 = [0, 0.41, 0.72], RING = 0.86, MUZZLE = 3.45;
export const M18_HULL = { floor: 0.36, belly: 1.95, chin: 0.62, chinZ: 2.32, nose: 0.98, noseZ: 2.5, sill: 1.13, cheek: 1.74, roof: 1.47, roofZ: 1.68, tail: -2.62, low: 0.9, end: -2.28 };
const H = M18_HULL, L = H.low;
export const m18HalfW = (y: number): number => 1.43 - (y - H.sill) * 0.5;
export const m18Glacis = (y: number): number => H.noseZ - ((y - H.nose) * (H.noseZ - H.roofZ)) / (H.roof - H.nose);
const w = m18HalfW, D = H.roof, ROOF: V3 = [w(D), D, H.roofZ], TOE: V3 = [L, H.sill, m18Glacis(H.sill)], HEEL: V3 = [w(H.sill), H.sill, H.cheek];
export const M18_CORNER: [V3, V3, V3] = [ROOF, TOE, HEEL];
export const M18_TURRET: Section[] = [
  { y: 0.03, pts: [[0.56, 0.96], [0.83, 0.7], [1.01, 0.15], [0.99, -0.4], [0.8, -0.68], [0.35, -0.92]] },
  { y: 0.29, pts: [[0.54, 0.9], [0.79, 0.665], [0.95, 0.135], [0.94, -0.39], [0.79, -0.71], [0.35, -0.95]] },
  { y: 0.31, pts: [[0.54, 0.895], [0.785, 0.66], [0.945, 0.13], [0.94, -0.39], [0.84, -1.05], [0.56, -1.72]] },
  { y: 0.69, pts: [[0.5, 0.8], [0.71, 0.58], [0.86, 0.1], [0.86, -0.37], [0.755, -0.98], [0.47, -1.63]] },
];
export const M18_MANTLET: [number, number][] = [[-0.27, 0.08], [-0.26, 0.24], [-0.17, 0.35], [0, 0.38], [0.1, 0.35], [0.18, 0.24], [0.19, 0.08]];
const h = 6, rings = M18_TURRET.map(ringOf), IN: V3 = [0, 0.45, -0.1], top = rings.at(-1)!;

const plates = [
  ...panel('Lower nose', 'hull', 'x', { y: H.floor, o: H.belly, lo: -L, hi: L }, { y: H.chin, o: H.chinZ, lo: -L, hi: L }, { mm: 12.7 }),
  ...panel('Nose plate', 'hull', 'x', { y: H.chin, o: H.chinZ, lo: -L, hi: L }, { y: H.nose, o: H.noseZ, lo: -L, hi: L }, { mm: 12.7 }),
  ...panel('Front plate', 'hull', 'x', { y: H.nose, o: H.noseZ, lo: -L, hi: L }, { y: H.sill, o: TOE[2], lo: -L, hi: L }, { mm: 12.7 }),
  ...panel('Glacis', 'hull', 'x', { y: H.sill, o: TOE[2], lo: -L, hi: L }, { y: D, o: H.roofZ, lo: -w(D), hi: w(D) }, { mm: 12.7 }),
  ...both([
    plate('corner', 'hull', [ROOF, TOE, HEEL], { mm: 12.7, name: 'Left front corner' }),
    plate('lower_side', 'hull', [[L, H.floor, H.belly], [L, H.chin, H.chinZ], [L, H.nose, H.noseZ], [L, H.sill, TOE[2]], [L, H.sill, H.tail], [L, H.floor, H.end]], { mm: 12.7, name: 'Left lower side' }),
    plate('upper_side', 'hull', [HEEL, ROOF, [w(D), D, H.tail], [w(H.sill), H.sill, H.tail]], { mm: 12.7, name: 'Left upper side' }),
    plate('sponson_floor', 'hull', [TOE, HEEL, [w(H.sill), H.sill, H.tail], [L, H.sill, H.tail]], { mm: 6, name: 'Left sponson floor' }, [1.1, 1.3, 0]),
  ]),
  ...panel('Upper rear plate', 'hull', 'x', { y: H.sill, o: H.tail, lo: -w(H.sill), hi: w(H.sill) }, { y: D, o: H.tail, lo: -w(D), hi: w(D) }, { mm: 12.7 }),
  ...panel('Lower rear plate', 'hull', 'x', { y: H.floor, o: H.end, lo: -L, hi: L }, { y: H.sill, o: H.tail, lo: -L, hi: L }, { mm: 12.7 }),
  ...panel('Hull roof', 'hull', 'x', { y: D, o: 1, lo: -w(D), hi: w(D) }, { y: D, o: H.roofZ, lo: -w(D), hi: w(D) }, { mm: 7.9 }, [
    { id: 'driver_hatch', name: "Driver's hatch", mm: 7.9, ke: 0.9, lo: 0.37, hi: 0.91, v0: 0.08, v1: 0.93 },
    { id: 'codriver_hatch', name: "Assistant driver's hatch", mm: 7.9, ke: 0.9, lo: -0.91, hi: -0.37, v0: 0.08, v1: 0.93 },
  ]),
  ...ringDeck('ring_deck', 'hull', D, [[w(D), 1], [w(D), -1], [-w(D), -1], [-w(D), 1]], [0, PIVOT[2]], RING, { mm: 7.9, name: 'Hull roof' }),
  ...panel('Engine deck', 'hull', 'x', { y: D, o: H.tail, lo: -w(D), hi: w(D) }, { y: D, o: -1, lo: -w(D), hi: w(D) }, { mm: 7.9 }, [
    { id: 'engine_grille', name: 'Engine grilles', mm: 5, mat: 'structural', ke: 4, lo: -1.1, hi: 1.1, v0: 0.07, v1: 0.31 },
  ]),
  ...panel('Hull floor', 'hull', 'x', { y: H.floor, o: H.end, lo: -L, hi: L }, { y: H.floor, o: H.belly, lo: -L, hi: L }, { mm: 4.8 }),

  ...turretBase(RING, 0.03, rings[0], { mm: 19 }, { mm: 7.9, hidden: true }),
  ...loftPlates('turret', 'turret', rings, (seg) => {
    const { side, k } = wall(seg, h);
    if (side === 'front') return { mm: 12.7, mat: 'cast', name: 'Gun aperture', hidden: true };
    if (side === 'rear' || k === 4) return { mm: 12.7, name: 'Turret bustle', hidden: true };
    if (k === 0) return { mm: 25.4, mat: 'cast', name: 'Turret front', hidden: true };
    return { mm: 12.7, name: k === 3 ? 'Turret bustle' : sideName(side, 'turret side'), hidden: true };
  }, IN),
  ...strips('front_roof', 'turret', top.slice(0, 2), () => ({ mm: 12.7, name: 'Turret roof', hidden: true }), IN),
  ...strips('bustle_roof', 'turret', top.slice(4, 6), () => ({ mm: 12.7, name: 'Bustle roof', hidden: true }), IN),
  ...bent('mantlet', 'gun', M18_MANTLET, 0.46, () => ({ mm: 19, mat: 'cast', name: 'Gun mantlet', hidden: true }), () => [], { mm: 19, mat: 'cast', name: 'Mantlet side', hidden: true }),
];

export const m18: GroundDef = {
  kind: 'ground', id: 'm18', era: 'ww2', name: 'M18 Hellcat', short: 'M18', nation: 'USA', cls: 'td', cost: 110,
  blurb: 'Seventeen tonnes, four hundred horsepower and almost no armour. The fastest tracked vehicle of its war, with an open turret and the same 76 mm gun as the late Sherman.',
  tips: [
    'Speed is your armour. Be somewhere else when the return shot lands.',
    'Machine guns of .50 calibre and any near-miss artillery can kill the crew through the open top.',
    'Against it: high explosive or a heavy machine gun is enough. Do not waste time waiting for a perfect shot.',
  ],
  dims: [2.87, 2.57, 5.28], paint: { base: 0x4d5034, camo: [0x4d5034, 0x4d5034], roughness: 0.82, metal: 0.05 },
  crew: [
    crew('driver', 'Driver', 'hull', [0.6, 0.92, 1.34], [0.5, 1, 0.6]),
    crew('radio', 'Assistant driver', 'hull', [-0.6, 0.92, 1.34], [0.5, 1, 0.6]),
    crew('gunner', 'Gunner', 'turret', [0.42, 0.08, 0.3], [0.44, 1.05, 0.46]),
    crew('commander', 'Commander', 'turret', [0.41, 0.04, -0.33], [0.44, 1.25, 0.44]),
    crew('loader', 'Loader', 'turret', [-0.46, 0.06, -0.05], [0.44, 1.2, 0.5]),
  ],
  modules: [
    mod('engine', 'engine', 'R-975-C4 radial', 'hull', [0, 0.92, -1.75], [1.05, 0.9, 0.9], 85),
    mod('transmission', 'transmission', 'Torqmatic transmission', 'hull', [0, 0.8, 2.0], [1.2, 0.4, 0.36], 75),
    mod('radiator', 'radiator', 'Oil coolers and fan', 'hull', [0, 1.2, -1.15], [1.2, 0.36, 0.2], 30),
    mod('fuel_l', 'fuel', 'Left fuel tank', 'hull', [1.08, 1.3, -1.4], [0.32, 0.26, 1.2], 40),
    mod('fuel_r', 'fuel', 'Right fuel tank', 'hull', [-1.08, 1.3, -1.4], [0.32, 0.26, 1.2], 40),
    mod('ammo_ready', 'ammo', 'Turret ready rack', 'turret', [-0.66, 0.24, 0.3], [0.24, 0.36, 0.5], 40, { rounds: 9, order: 3 }),
    mod('ammo_l', 'ammo', 'Left sponson rack', 'hull', [1.08, 1.3, 0.1], [0.32, 0.26, 1.2], 40, { rounds: 18, order: 1 }),
    mod('ammo_r', 'ammo', 'Right sponson rack', 'hull', [-1.08, 1.3, 0.1], [0.32, 0.26, 1.2], 40, { rounds: 18, order: 2 }),
    mod('breech', 'breech', 'M1A2 breech', 'gun', [0, -0.04, -0.32], [0.34, 0.36, 0.75], 75),
    barrel(0.46, MUZZLE, 0.16),
    mod('traverse', 'traverse', 'Hydraulic traverse', 'turret', [0.74, 0.18, 0.24], [0.16, 0.22, 0.28], 40),
    mod('elevation', 'elevation', 'Elevation gear', 'turret', [0.24, 0.2, 0.6], [0.12, 0.24, 0.24], 35),
    mod('optics', 'optics', 'M76C telescope', 'gun', [0.24, 0.1, 0.12], [0.09, 0.1, 0.4], 20),
    ...tracks(2.42, 0.36, 0.9, 5, 60),
  ],
  plates,
  weapons: [
    cannon('main', '76 mm M1A2', MUZZLE, [{ shell: M62, count: 24 }, { shell: M42A1, count: 10 }, { shell: M79, count: 5 }, { shell: M93, count: 6, limited: true }], 5, 0.5),
    m2hb([0.53, 0.83, -0.78], 800),
  ],
  massT: 17.7, powerHp: 400, topKmh: 88, reverseKmh: 32, hullTraverseDegS: 42, neutralSteer: false,
  running: { gauge: 2.42, contactLength: 2.95, trackWidth: 0.36, wheelRadius: 0.33, wheelCount: 5, clearance: 0.36 },
  turret: { pivot: PIVOT, traverseDegS: 24 },
  gun: { pivot: GUN, elevMin: -10, elevMax: 20, elevDegS: 8, barrelLength: MUZZLE, barrelRadius: 0.068, stabilizer: 'none' },
  optics: { zooms: [3, 5], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 1,
};
