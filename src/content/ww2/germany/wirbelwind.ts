import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate } from '../../blueprint.ts';
import { MGR_20, PZGR40_20, PZGR_20, SPRGR_20 } from '../rounds.ts';
import { PZ4_RUNNING, PZ4_TUB, pz4Bow, pz4Floor, pz4Sides, pz4Tail } from './pz4.ts';
import { barrel, both, crew, loftPlates, mod, panel, ringDeck, ringOf, sideName, tracks, turretBase, wall, type Edge, type Half, type Section } from '../shape.ts';

const PIVOT: V3 = [0, 1.68, 0.1], GUN: V3 = [0, 0.6, 0.12], RING = 0.84, MUZZLE = 1.62, W = 1.3, L = PZ4_TUB;
const nonagon = (r: number): Half => [20, 60, 100, 140, 180].map((a): [number, number] => [a === 180 ? 0 : Math.sin((a * Math.PI) / 180) * r, Math.cos((a * Math.PI) / 180) * r]);
export const WIRBEL_TURRET: Section[] = [{ y: 0.06, pts: nonagon(1.13) }, { y: 0.4, pts: nonagon(1.3) }, { y: 1.04, pts: nonagon(1.05) }];
export const WIRBEL_SLOTS: [number, number][] = [[0.13, 0.33], [-0.33, -0.13]];
export const FLAK_BARRELS: V3[] = [[0.23, 0.14, MUZZLE], [-0.23, -0.14, MUZZLE], [-0.23, 0.14, MUZZLE], [0.23, -0.14, MUZZLE]];
const h = 5, rings = WIRBEL_TURRET.map(ringOf), IN: V3 = [0, 0.4, 0];
const e = (y: number, o: number, w: number): Edge => ({ y, o, lo: -w, hi: w });
const fz = (r: number) => Math.cos(Math.PI / 9) * r, fx = (r: number) => Math.sin(Math.PI / 9) * r;

const plates = [
  ...pz4Bow(),
  ...panel("Driver's plate", 'hull', 'x', e(1.17, 1.74, W), e(1.68, 1.65, W), { mm: 80 }, [
    { id: 'visor', name: "Driver's visor", mm: 60, ke: 0.9, lo: 0.42, hi: 0.84, v0: 0.42, v1: 0.72 },
    { id: 'bow_mg', name: 'Bow MG ball', mm: 60, mat: 'cast', lo: -0.82, hi: -0.46, v0: 0.24, v1: 0.8 },
  ]),
  ...pz4Sides(),
  ...both([
    plate('upper_side', 'hull', [[W, 1.17, 1.74], [W, 1.68, 1.65], [W, 1.68, -2], [W, 1.5, -2.68], [W, 1.17, -2.74]], { mm: 30, name: 'Left superstructure side' }),
    plate('pannier_floor', 'hull', [[L, 1.17, 1.74], [W, 1.17, 1.74], [W, 1.17, -2.74], [L, 1.17, -2.74]], { mm: 10, name: 'Left pannier floor' }, [1.1, 1.5, 0]),
  ]),
  ...panel('Rear plate', 'hull', 'x', e(1.17, -2.74, W), e(1.5, -2.68, W), { mm: 20 }),
  ...pz4Tail(),
  ...panel('Rear deck', 'hull', 'x', e(1.5, -2.68, W), e(1.68, -2, W), { mm: 12 }),
  ...panel('Engine deck', 'hull', 'x', e(1.68, -2, W), e(1.68, -0.92, W), { mm: 12 }, [
    { id: 'grille_l', name: 'Left air intake', mm: 6, mat: 'structural', ke: 6, lo: 0.86, hi: 1.24, v0: 0.12, v1: 0.88 },
    { id: 'grille_r', name: 'Right air intake', mm: 6, mat: 'structural', ke: 6, lo: -1.24, hi: -0.86, v0: 0.12, v1: 0.88 },
  ]),
  ...ringDeck('ring_deck', 'hull', 1.68, [[W, 1.12], [W, -0.92], [-W, -0.92], [-W, 1.12]], [0, PIVOT[2]], RING, { mm: 12, name: 'Hull roof' }),
  ...panel('Hull roof', 'hull', 'x', e(1.68, 1.12, W), e(1.68, 1.65, W), { mm: 16 }, [
    { id: 'driver_hatch', name: "Driver's hatch", mm: 10, lo: 0.38, hi: 0.92, v0: 0.14, v1: 0.86 },
    { id: 'radio_hatch', name: "Radio operator's hatch", mm: 10, lo: -0.92, hi: -0.38, v0: 0.14, v1: 0.86 },
  ]),
  ...pz4Floor(),

  ...turretBase(RING, 0.06, rings[0], { mm: 30 }, { mm: 10 }),
  ...loftPlates('turret', 'turret', rings, (seg, lvl) => {
    const { side, k } = wall(seg, h, true);
    if (side === 'front') return lvl === 1 ? null : { mm: 16, name: 'Turret front' };
    if (side === 'rear' || k === 3) return { mm: 16, name: 'Turret rear' };
    return { mm: 16, name: k === 0 ? 'Turret front' : sideName(side, 'turret side') };
  }, IN),
  ...panel('Turret front', 'turret', 'x', e(0.4, fz(1.3), fx(1.3)), e(1.04, fz(1.05), fx(1.05)), { mm: 16 }, WIRBEL_SLOTS.map(([lo, hi], i) => ({ id: `slot_${i}`, name: 'Gun slot', mm: 5, mat: 'structural' as const, lo, hi, v0: 0, v1: 1, hidden: true })), IN),
];

export const wirbelwind: GroundDef = {
  kind: 'ground', id: 'wirbelwind', era: 'ww2', name: 'Flakpanzer IV Wirbelwind', short: 'Wirbelwind', nation: 'Germany', cls: 'spaa', cost: 140,
  blurb: 'Four 20 mm Flak 38 cannon in an open nine-sided turret on a Panzer IV hull. Murder for low aircraft and light armour, and nervous work whenever a tank looks its way.',
  tips: [
    'Lead aircraft by their own length for every 100 m or so, and fire in one-second bursts to spare the magazines.',
    'Tungsten rounds go through light hulls and the sides of some mediums up close. Aim for the tracks of anything heavier.',
    'Against it: a high-explosive shell anywhere on the turret kills the crew. Aircraft should dive from directly above or behind.',
  ],
  dims: [2.88, 2.76, 5.89], paint: { base: 0x9a8455, camo: [0x515c38, 0x6b442b], roughness: 0.82, metal: 0.05 },
  crew: [
    crew('driver', 'Driver', 'hull', [0.55, 1.08, 1.24], [0.5, 1.06, 0.62]),
    crew('radio', 'Radio operator', 'hull', [-0.55, 1.08, 1.24], [0.5, 1.06, 0.62]),
    crew('gunner', 'Gunner and commander', 'turret', [0, 0.28, -0.54], [0.5, 1.1, 0.5]),
    crew('loader', 'Left loader', 'turret', [0.55, 0.28, -0.05], [0.44, 1.1, 0.48]),
    crew('loader', 'Right loader', 'turret', [-0.55, 0.28, -0.05], [0.44, 1.1, 0.48], 'loader2'),
  ],
  modules: [
    mod('engine', 'engine', 'Maybach HL 120 TRM', 'hull', [0.05, 1.02, -1.6], [0.8, 0.85, 1.1], 95),
    mod('transmission', 'transmission', 'SSG 77 gearbox and steering', 'hull', [0, 0.76, 1.9], [1.4, 0.38, 0.7], 80),
    mod('radiator', 'radiator', 'Radiators', 'hull', [-0.95, 1.42, -1.5], [0.6, 0.36, 0.9], 35),
    mod('fuel', 'fuel', 'Fuel tanks', 'hull', [0, 0.56, -0.2], [1.4, 0.26, 1.1], 55),
    mod('ammo_ready_l', 'ammo', 'Left ready magazines', 'turret', [0.72, 0.24, 0.42], [0.36, 0.26, 0.3], 35, { rounds: 600, order: 3 }),
    mod('ammo_ready_r', 'ammo', 'Right ready magazines', 'turret', [-0.72, 0.24, 0.42], [0.36, 0.26, 0.3], 35, { rounds: 600, order: 2 }),
    mod('ammo_l', 'ammo', 'Left pannier boxes', 'hull', [1.08, 1.42, 0.1], [0.32, 0.38, 1.4], 40, { rounds: 1000, order: 1 }),
    mod('ammo_r', 'ammo', 'Right pannier boxes', 'hull', [-1.08, 1.42, 0.1], [0.32, 0.38, 1.4], 40, { rounds: 1000, order: 0 }),
    mod('breech', 'breech', 'Flakvierling receivers', 'gun', [0, 0, -0.12], [0.62, 0.42, 0.9], 70),
    barrel(0.4, MUZZLE, 0.56, 50),
    mod('traverse', 'traverse', 'Hand traverse', 'turret', [0.35, 0.12, -0.3], [0.16, 0.24, 0.2], 35),
    mod('elevation', 'elevation', 'Elevation gear', 'turret', [-0.35, 0.3, -0.2], [0.14, 0.24, 0.24], 35),
    mod('optics', 'optics', 'Flakvisier 40', 'gun', [0, 0.42, -0.3], [0.2, 0.16, 0.2], 20),
    ...tracks(2.42, 0.4, 0.98, 5.3, 65),
  ],
  plates,
  weapons: [{
    id: 'main', name: '4 x 2 cm Flak 38', kind: 'autocannon', mount: 'gun', muzzles: FLAK_BARRELS,
    ammo: [{ shell: SPRGR_20, count: 1600 }, { shell: MGR_20, count: 640 }, { shell: PZGR_20, count: 640 }, { shell: PZGR40_20, count: 320, limited: true }],
    reloadS: 3.4, rpm: 1600, magazine: 80, dispersionMrad: 1.7,
  }],
  massT: 22, powerHp: 300, topKmh: 40, reverseKmh: 8, hullTraverseDegS: 32, neutralSteer: false,
  running: PZ4_RUNNING,
  turret: { pivot: PIVOT, traverseDegS: 38 },
  gun: { pivot: GUN, elevMin: -10, elevMax: 90, elevDegS: 32, barrelLength: MUZZLE, barrelRadius: 0.025, stabilizer: 'none' },
  optics: { zooms: [1.5, 3], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 1,
};
