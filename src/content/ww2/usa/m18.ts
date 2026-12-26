import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate } from '../../blueprint.ts';
import { cannon, M42A1, M62, M79, M93, m2hb } from '../rounds.ts';
import { arc, barrel, bent, both, crew, facetTop, loftPlates, mod, panel, ringDeck, ringOf, sideName, tracks, turretBase, wall, type Half, type Section } from '../shape.ts';

const PIVOT: V3 = [0, 1.46, 0.05], GUN: V3 = [0, 0.42, 0.92], RING = 0.86, MUZZLE = 3.04, L = 0.96;
export const m18HalfW = (y: number): number => 1.4 - (y - 0.93) * 0.4245;
const FOOT: Half = [[0.5, 1.2], [0.92, 0.6], [1.02, -0.1], [1.02, -0.72], [0.84, -1.5]];
export const M18_TURRET: Section[] = [{ y: 0.03, pts: FOOT }, facetTop(FOOT, 0.03, 0.85, [0.36, 0.33, 0.31, 0.31, 0.31, 0.14], [0.82, 0.86, 0.88, 0.88, 0.88])];
export const M18_MANTLET = arc(0.46, -42, 42, 6);
const h = 5, rings = M18_TURRET.map(ringOf), IN: V3 = [0, 0.4, -0.1];
const w = m18HalfW, D = 1.46, R = 1.4;

const plates = [
  ...panel('Lower nose', 'hull', 'x', { y: 0.36, o: 1.86, lo: -L, hi: L }, { y: 0.62, o: 2.2, lo: -L, hi: L }, { mm: 12.7 }),
  ...panel('Nose plate', 'hull', 'x', { y: 0.62, o: 2.2, lo: -L, hi: L }, { y: 0.93, o: 2.34, lo: -L, hi: L }, { mm: 12.7 }),
  ...panel('Front plate', 'hull', 'x', { y: 0.93, o: 2.34, lo: -w(0.93), hi: w(0.93) }, { y: 1.12, o: 2.19, lo: -w(1.12), hi: w(1.12) }, { mm: 12.7 }),
  ...panel('Glacis', 'hull', 'x', { y: 1.12, o: 2.19, lo: -w(1.12), hi: w(1.12) }, { y: D, o: 1.49, lo: -w(D), hi: w(D) }, { mm: 12.7 }),
  ...both([
    plate('lower_side', 'hull', [[L, 0.36, 1.86], [L, 0.62, 2.2], [L, 0.93, 2.34], [L, 0.93, -2.62], [L, 0.36, -2.22]], { mm: 12.7, name: 'Left lower side' }),
    plate('upper_side', 'hull', [[w(0.93), 0.93, 2.34], [w(1.12), 1.12, 2.19], [w(D), D, 1.49], [w(D), D, -0.95], [w(R), R, -2.52], [w(0.93), 0.93, -2.62]], { mm: 12.7, name: 'Left upper side' }),
    plate('sponson_floor', 'hull', [[L, 0.93, 2.34], [1.4, 0.93, 2.34], [1.4, 0.93, -2.62], [L, 0.93, -2.62]], { mm: 6, name: 'Left sponson floor' }, [1.1, 1.3, 0]),
  ]),
  ...panel('Upper rear plate', 'hull', 'x', { y: 0.93, o: -2.62, lo: -1.4, hi: 1.4 }, { y: R, o: -2.52, lo: -w(R), hi: w(R) }, { mm: 12.7 }),
  ...panel('Lower rear plate', 'hull', 'x', { y: 0.36, o: -2.22, lo: -L, hi: L }, { y: 0.93, o: -2.62, lo: -L, hi: L }, { mm: 12.7 }),
  ...panel('Hull roof', 'hull', 'x', { y: D, o: 0.96, lo: -w(D), hi: w(D) }, { y: D, o: 1.49, lo: -w(D), hi: w(D) }, { mm: 7.9 }, [
    { id: 'driver_hatch', name: "Driver's hatch", mm: 7.9, ke: 0.9, lo: 0.26, hi: 0.86, v0: 0.1, v1: 0.9 },
    { id: 'codriver_hatch', name: "Assistant driver's hatch", mm: 7.9, ke: 0.9, lo: -0.86, hi: -0.26, v0: 0.1, v1: 0.9 },
  ]),
  ...ringDeck('ring_deck', 'hull', D, [[w(D), 0.96], [w(D), -0.95], [-w(D), -0.95], [-w(D), 0.96]], [0, PIVOT[2]], RING, { mm: 7.9, name: 'Hull roof' }),
  ...panel('Engine deck', 'hull', 'x', { y: R, o: -2.52, lo: -w(R), hi: w(R) }, { y: D, o: -0.95, lo: -w(D), hi: w(D) }, { mm: 7.9 }, [
    { id: 'engine_grille', name: 'Engine grilles', mm: 5, mat: 'structural', ke: 4, lo: -0.7, hi: 0.7, v0: 0.25, v1: 0.8 },
  ]),
  ...panel('Hull floor', 'hull', 'x', { y: 0.36, o: -2.22, lo: -L, hi: L }, { y: 0.36, o: 1.86, lo: -L, hi: L }, { mm: 4.8 }),

  ...turretBase(RING, 0.03, rings[0], { mm: 19 }, { mm: 7.9 }),
  ...loftPlates('turret', 'turret', rings, (seg) => {
    const { side, k } = wall(seg, h);
    if (side === 'front') return { mm: 12.7, mat: 'cast', name: 'Gun aperture' };
    if (side === 'rear') return { mm: 12.7, name: 'Turret bustle' };
    if (k === 0) return { mm: 25.4, mat: 'cast', name: 'Turret front' };
    return { mm: 12.7, name: k === 3 ? 'Turret bustle' : sideName(side, 'turret side') };
  }, IN),
  ...bent('mantlet', 'gun', M18_MANTLET, 0.4, () => ({ mm: 19, mat: 'cast', name: 'Gun mantlet', hidden: true }), () => [], { mm: 19, mat: 'cast', name: 'Mantlet side', hidden: true }),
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
    crew('driver', 'Driver', 'hull', [0.55, 0.92, 1.3], [0.5, 1, 0.6]),
    crew('radio', 'Assistant driver', 'hull', [-0.55, 0.92, 1.3], [0.5, 1, 0.6]),
    crew('gunner', 'Gunner', 'turret', [0.42, 0.08, 0.3], [0.44, 1.05, 0.46]),
    crew('commander', 'Commander', 'turret', [0.41, 0.2, -0.33], [0.44, 1.25, 0.44]),
    crew('loader', 'Loader', 'turret', [-0.46, 0.12, -0.05], [0.44, 1.2, 0.5]),
  ],
  modules: [
    mod('engine', 'engine', 'R-975-C4 radial', 'hull', [0, 0.92, -1.75], [1.05, 0.9, 0.9], 85),
    mod('transmission', 'transmission', 'Torqmatic transmission', 'hull', [0, 0.8, 1.9], [1.2, 0.4, 0.36], 75),
    mod('radiator', 'radiator', 'Oil coolers and fan', 'hull', [0, 1.2, -1.15], [1.2, 0.36, 0.2], 30),
    mod('fuel_l', 'fuel', 'Left fuel tank', 'hull', [1.1, 1.14, -1.35], [0.3, 0.32, 1.1], 40),
    mod('fuel_r', 'fuel', 'Right fuel tank', 'hull', [-1.1, 1.14, -1.35], [0.3, 0.32, 1.1], 40),
    mod('ammo_ready', 'ammo', 'Turret ready rack', 'turret', [-0.66, 0.24, 0.3], [0.24, 0.36, 0.5], 40, { rounds: 9, order: 3 }),
    mod('ammo_l', 'ammo', 'Left sponson rack', 'hull', [1.1, 1.14, 0.1], [0.3, 0.32, 1.1], 40, { rounds: 18, order: 1 }),
    mod('ammo_r', 'ammo', 'Right sponson rack', 'hull', [-1.1, 1.14, 0.1], [0.3, 0.32, 1.1], 40, { rounds: 18, order: 2 }),
    mod('breech', 'breech', 'M1A2 breech', 'gun', [0, 0, -0.45], [0.34, 0.36, 0.95], 75),
    barrel(0.46, MUZZLE, 0.16),
    mod('traverse', 'traverse', 'Hydraulic traverse', 'turret', [0.74, 0.18, 0.24], [0.16, 0.22, 0.28], 40),
    mod('elevation', 'elevation', 'Elevation gear', 'turret', [0.24, 0.22, 0.62], [0.12, 0.24, 0.24], 35),
    mod('optics', 'optics', 'M76C telescope', 'gun', [0.29, 0.04, 0.12], [0.09, 0.1, 0.4], 20),
    ...tracks(2.42, 0.36, 0.9, 5, 60),
  ],
  plates,
  weapons: [
    cannon('main', '76 mm M1A2', MUZZLE, [{ shell: M62, count: 24 }, { shell: M42A1, count: 10 }, { shell: M79, count: 5 }, { shell: M93, count: 6, limited: true }], 5, 0.5),
    m2hb([0.5, 0.78, -0.6], 800),
  ],
  massT: 17.7, powerHp: 400, topKmh: 88, reverseKmh: 32, hullTraverseDegS: 42, neutralSteer: false,
  running: { gauge: 2.42, contactLength: 2.95, trackWidth: 0.36, wheelRadius: 0.33, wheelCount: 5, clearance: 0.36 },
  turret: { pivot: PIVOT, traverseDegS: 24 },
  gun: { pivot: GUN, elevMin: -10, elevMax: 20, elevDegS: 8, barrelLength: MUZZLE, barrelRadius: 0.068, stabilizer: 'none' },
  optics: { zooms: [3, 5], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 1,
};
