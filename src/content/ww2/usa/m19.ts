import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate } from '../../blueprint.ts';
import { M81A1, MK2_40 } from '../rounds.ts';
import { M24_BOW, M24_GAUGE, M24_TRACK, m24Bow, m24Edge, m24Half, m24Sides, m24Wall } from './m24hull.ts';
import { barrel, both, crew, loftPlates, mod, panel, ringDeck, ringOf, sideName, tracks, turretBase, wall, type Half, type Section } from '../shape.ts';

const { floor, foot, roof, roofZ } = M24_BOW;
export const M19_HULL = { ahead: 0.175, brow: 0.35, step: -0.08, deck: 1.4, tail: -2.585, split: 0.95 };
const H = M19_HULL, A = H.ahead;
const PIVOT: V3 = [0, H.deck, -1.55], GUN: V3 = [0, 0.55, 0.35], RING = 0.98, MUZZLE = 2.62, W = m24Half(H.deck);
export const BOFORS_BARRELS: V3[] = [[0.127, 0, MUZZLE], [-0.127, 0, MUZZLE]];
/** The round wall of the mount: centre and radius, and how far its rim falls towards the guns. */
export const M19_WALL = { z: 0.1, r: 1.1, low: 0.5, high: 0.84, from: 0.6, x: 0.27 };
const SHIELD: Half = [[0.27, 1.14], [0.66, 0.98], [0.93, 0.687], [1.1, 0.1], [1.01, -0.35], [0.66, -0.78], [0.22, -0.978]];
const BOXES: Half = [[0.42, 1.14], [0.9, 0.98], [1.34, 0.52], [1.46, 0], [1.34, -0.57], [0.95, -1.11], [0.4, -1.4]];
export const M19_BOXES: Section[] = [{ y: 0.02, pts: BOXES }, { y: 0.36, pts: BOXES }], M19_SHIELD: Section[] = [{ y: 0.36, pts: SHIELD }, { y: 0.84, pts: SHIELD }];
export const M19_SILL = 0.42;
export const M19_FIN: [V3, V3, V3, V3] = [[0.27, 0.5, 1.166], [0.93, 0.785, 0.687], [0.62, 1.5, 0.3], [0.28, 1.53, 0.33]];
const h = 7, low = M19_BOXES.map(ringOf), high = M19_SHIELD.map(ringOf), IN: V3 = [0, 0.4, 0];
const FACE = 1.14;
const fin = (id: string, vs: V3[]) => both([plate(id, 'turret', vs, { mm: 13, mat: 'spaced', name: 'Left front gun shield', hidden: true }, [0.3, 0.6, 0])]);

const plates = [
  ...m24Bow(13, A),
  plate('roof_front', 'hull', [[-M24_BOW.apex, roof, M24_BOW.apexZ + A], [M24_BOW.apex, roof, M24_BOW.apexZ + A], m24Wall(roof, roofZ + A), [-m24Half(roof), roof, roofZ + A]], { mm: 13, name: 'Hull roof' }),
  ...m24Sides(13, m24Wall(roof, H.brow), A),
  ...both([
    plate('side_engine', 'hull', [m24Wall(floor, H.brow), m24Wall(roof, H.brow), m24Wall(H.deck, H.step), m24Wall(floor, H.step)], { mm: 13, name: 'Left engine side' }),
    plate('side_rear', 'hull', [m24Wall(floor, H.step), m24Wall(H.deck, H.step), m24Wall(H.deck, H.tail), m24Wall(floor, H.tail)], { mm: 13, name: 'Left hull side' }),
  ]),
  ...panel('Upper rear plate', 'hull', 'x', m24Edge(H.split, H.tail), m24Edge(H.deck, H.tail), { mm: 13 }),
  ...panel('Lower rear plate', 'hull', 'x', m24Edge(floor, H.tail), m24Edge(H.split, H.tail), { mm: 9.5 }),
  ...panel('Radiator roof', 'hull', 'x', m24Edge(roof, H.brow), m24Edge(roof, roofZ + A), { mm: 13 }, [
    { id: 'inlet_grille', name: 'Radiator air inlet', mm: 6, mat: 'structural', ke: 5, lo: -0.6, hi: 0.6, v0: 0.42, v1: 0.74 },
  ]),
  ...panel('Engine deck', 'hull', 'x', m24Edge(H.deck, H.step), m24Edge(roof, H.brow), { mm: 13 }, [
    { id: 'engine_doors', name: 'Engine compartment door', mm: 6, mat: 'structural', ke: 5, lo: -0.62, hi: 0.62, v0: 0.12, v1: 0.88 },
  ]),
  ...ringDeck('ring_deck', 'hull', H.deck, [[W, H.step], [W, H.tail], [-W, H.tail], [-W, H.step]], [0, PIVOT[2]], RING, { mm: 9.5, name: 'Deck under the mount' }),
  ...panel('Forward floor', 'hull', 'x', m24Edge(floor, 0), m24Edge(floor, foot + A), { mm: 13 }),
  ...panel('Rear floor', 'hull', 'x', m24Edge(floor, H.tail), m24Edge(floor, 0), { mm: 9.5 }),

  ...turretBase(RING, 0.02, low[0], { mm: 8 }, { mm: 8 }),
  ...loftPlates('boxes', 'turret', low, (seg) => { const { side } = wall(seg, h); return side === 'front' ? null : { mm: 8, name: side === 'rear' ? 'Rear ammunition boxes' : sideName(side, 'ammunition boxes'), hidden: true }; }, IN),
  ...loftPlates('box_lids', 'turret', [low[1]!, high[0]!], (seg) => (wall(seg, h).side === 'front' ? null : { mm: 5, mat: 'structural', name: 'Lids of the ammunition boxes', hidden: true }), [0, 0.1, 0]),
  ...loftPlates('shield', 'turret', high, (seg) => {
    const { side, k } = wall(seg, h);
    if (side === 'front') return null;
    if (side === 'rear') return { mm: 8, name: 'Turret rear', hidden: true };
    return k === 0 ? { mm: 13, name: 'Front gun shield', hidden: true } : { mm: 8, name: sideName(side, 'turret side'), hidden: true };
  }, IN),
  ...panel('front_sill', 'turret', 'x', { y: 0.02, o: FACE, lo: -0.42, hi: 0.42 }, { y: 0.36, o: FACE, lo: -0.42, hi: 0.42 }, { mm: 13, name: 'Front gun shield', hidden: true }, [], IN),
  ...panel('front_shield', 'turret', 'x', { y: 0.36, o: FACE, lo: -0.27, hi: 0.27 }, { y: 0.84, o: FACE, lo: -0.27, hi: 0.27 }, { mm: 13, name: 'Front gun shield', hidden: true }, [
    { id: 'gun_slot', name: 'Gun slot', mm: 5, mat: 'structural', lo: -0.25, hi: 0.25, v0: (M19_SILL - 0.36) / 0.48, v1: 1, hidden: true },
  ], IN),
  ...fin('fin_a', [M19_FIN[0], M19_FIN[1], M19_FIN[2]]),
  ...fin('fin_b', [M19_FIN[0], M19_FIN[2], M19_FIN[3]]),
];

export const m19: GroundDef = {
  kind: 'ground', id: 'm19', era: 'ww2', name: 'M19 Twin 40 mm GMC', short: 'M19', nation: 'USA', cls: 'spaa', cost: 140,
  blurb: 'Two 40 mm Bofors guns in an open mount on a lengthened Chaffee hull. One hit usually brings an aircraft down, but it fires slower than a 20 mm mount and hides behind tin.',
  tips: [
    'Four rounds a second leave gaps: lead well, fire short bursts and correct by the tracers.',
    'Its solid shot goes through 50 mm at 500 m. That is enough for light vehicles and the sides of most mediums.',
    'Against it: 13 mm at best and no roof. A machine gun, a near miss or a strafing run will do.',
  ],
  dims: [2.93, 2.96, 5.46], paint: { base: 0x4b4d33, camo: [0x4b4d33, 0x4b4d33], roughness: 0.82, metal: 0.05 },
  crew: [
    crew('driver', 'Driver', 'hull', [0.5, 0.95, 1.36], [0.5, 0.95, 0.6]),
    crew('radio', 'Section leader', 'hull', [-0.5, 0.95, 1.36], [0.5, 0.95, 0.6]),
    crew('gunner', 'Gun pointer', 'turret', [0.6, 0.28, 0.25], [0.44, 1.1, 0.46]),
    crew('commander', 'Squad leader', 'turret', [-0.6, 0.28, 0.25], [0.44, 1.1, 0.46]),
    crew('loader', 'Left cannoneer', 'turret', [0.52, 0.28, -0.42], [0.44, 1.1, 0.44]),
    crew('loader', 'Right cannoneer', 'turret', [-0.52, 0.28, -0.42], [0.44, 1.1, 0.44], 'loader2'),
  ],
  modules: [
    mod('engine', 'engine', 'Twin Cadillac 44T4', 'hull', [0, 0.86, -0.16], [1.1, 0.6, 0.86], 85),
    mod('transmission', 'transmission', 'Controlled differential', 'hull', [0, 0.88, 1.88 + A], [1.3, 0.38, 0.5], 75),
    mod('radiator', 'radiator', 'Radiators and fan', 'hull', [0, 1.1, 0.58], [1.2, 0.66, 0.18], 35),
    mod('fuel_l', 'fuel', 'Left fuel tank', 'hull', [0.74, 1.02, -0.12], [0.26, 0.4, 0.8], 45),
    mod('fuel_r', 'fuel', 'Right fuel tank', 'hull', [-0.74, 1.02, -0.12], [0.26, 0.4, 0.8], 45),
    mod('ammo_l', 'ammo', 'Left ammunition boxes', 'turret', [1.24, 0.19, -0.03], [0.18, 0.28, 0.8], 35, { rounds: 120, order: 2 }),
    mod('ammo_r', 'ammo', 'Right ammunition boxes', 'turret', [-1.24, 0.19, -0.03], [0.18, 0.28, 0.8], 35, { rounds: 120, order: 1 }),
    mod('ammo_rear', 'ammo', 'Rear ammunition boxes', 'turret', [0, 0.19, -1.24], [0.78, 0.28, 0.18], 35, { rounds: 112, order: 0 }),
    mod('breech', 'breech', '40 mm M2 receivers', 'gun', [0, 0, -0.3], [0.5, 0.36, 0.9], 65),
    barrel(0.3, MUZZLE, 0.42, 50),
    mod('traverse', 'traverse', 'Oilgear traverse', 'turret', [0.32, 0.12, 0.62], [0.18, 0.18, 0.2], 35),
    mod('elevation', 'elevation', 'Elevation gear', 'turret', [-0.32, 0.3, 0.6], [0.14, 0.24, 0.22], 35),
    mod('optics', 'optics', 'M13 computing sight', 'gun', [0, 0.34, -0.1], [0.9, 0.12, 0.2], 20),
    ...tracks(M24_GAUGE, M24_TRACK, 1.05, 5.2, 60),
  ],
  plates,
  weapons: [{
    id: 'main', name: '2 x 40 mm M2', kind: 'autocannon', mount: 'gun', muzzles: BOFORS_BARRELS,
    ammo: [{ shell: MK2_40, count: 240 }, { shell: M81A1, count: 112 }],
    reloadS: 3.2, rpm: 240, magazine: 28, dispersionMrad: 1.2,
  }],
  massT: 17.7, powerHp: 296, topKmh: 56, reverseKmh: 24, hullTraverseDegS: 38, neutralSteer: false,
  running: { gauge: M24_GAUGE, contactLength: 3.15, trackWidth: M24_TRACK, wheelRadius: 0.324, wheelCount: 5, clearance: floor },
  turret: { pivot: PIVOT, traverseDegS: 40 },
  gun: { pivot: GUN, elevMin: -3, elevMax: 85, elevDegS: 25, barrelLength: MUZZLE, barrelRadius: 0.035, stabilizer: 'none' },
  optics: { zooms: [1.5, 3], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 1,
};
