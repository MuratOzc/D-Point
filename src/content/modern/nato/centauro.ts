import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate, ringPlates, type PlateSpec } from '../../blueprint.ts';
import { at, carve, crew, housing, mod, tracks } from '../build.ts';
import { both, loftPlates, panel, ringDeck, ringOf, strips, turretBase, wall, type Section } from '../../ww2/shape.ts';
import { coax, roofMg, SHELLS } from '../rounds.ts';

const steel = (mm: number, name?: string): PlateSpec => ({ mm, name });
const TIP: V3 = [0.92, 1.36, 4.18], CHIN: V3 = [1.03, 0.74, 3.62], KEEL: V3 = [0.6, 0.55, 3.445], FOOT: V3 = [1.1, 0.64, 3.23], SILL: V3 = [1.195, 1.372, 3.23], KINK: V3 = [1.42, 1.38, 2.45];
const Y = 1.38, DECK = 1.8, BELT = 1.47, W = 1.12, BACK = 1.38, TUB = 0.96, BELLY = 0.44, WELL = -2.7, WAY = 0.56, DOOR = -3.28, TAIL = -3.5, REAR = -3.17;
export const TURRET_Z = -0.62, GUN_Z = 0.88;
const up: V3 = [0, 1.6, 0], low: V3 = [0, 0.9, 0], nose: V3 = [0, 1, 3.2];
const wing = (id: string, verts: V3[], spec: PlateSpec, inside: V3) => plate(`hull_${id}`, 'hull', verts, spec, inside);
const flat = (id: string, a: V3, b: V3, spec: PlateSpec, inside: V3) => plate(`hull_${id}`, 'hull', [[a[0], a[1], a[2]], [-a[0], a[1], a[2]], [-b[0], b[1], b[2]], [b[0], b[1], b[2]]], spec, inside);
const hull = [
  ...panel('hull_ufp', 'hull', 'x', { y: TIP[1], o: TIP[2], lo: -TIP[0], hi: TIP[0] }, { y: DECK, o: 1.7, lo: -W, hi: W }, { mm: 26, name: 'Upper front plate' }, [
    { id: 'engine_grille', name: 'Engine cover', mm: 10, lo: -0.88, hi: -0.1, v0: 0.42, v1: 0.92 },
  ], nose),
  flat('lfp', TIP, CHIN, steel(32, 'Lower front plate'), nose), flat('lfp_foot', CHIN, KEEL, steel(32, 'Lower front plate'), nose),
  flat('chin', KEEL, [TUB, BELLY, 3], steel(14, 'Belly'), nose),
  flat('belly', [TUB, BELLY, 3], [TUB, BELLY, -2.89], steel(14, 'Belly'), up),
  ...both([
    wing('chin_corner', [CHIN, KEEL, [TUB, BELLY, 3]], steel(14, 'Belly'), nose), wing('chin_edge', [CHIN, [TUB, BELLY, 3], FOOT], steel(14, 'Belly'), nose),
    wing('cheek', [TIP, CHIN, FOOT], steel(16, 'Left lower side'), nose), wing('cheek_top', [TIP, FOOT, SILL], steel(16, 'Left lower side'), nose),
    wing('well_front', [FOOT, SILL, [TUB, Y, 3.23]], steel(16, 'Left wheel well'), nose), wing('well_foot', [FOOT, [TUB, Y, 3.23], [TUB, BELLY, 3]], steel(16, 'Left wheel well'), nose),
    wing('floor_front', [[TUB, Y, 3.23], SILL, KINK], steel(10, 'Left sponson floor'), up), wing('floor_kink', [[TUB, Y, 3.23], KINK, [TUB, Y, 2.45]], steel(10, 'Left sponson floor'), up),
    wing('floor_bend', [[TUB, Y, 2.45], KINK, [BELT, Y, 1.7], [TUB, Y, 1.7]], steel(10, 'Left sponson floor'), up),
    wing('floor', [[TUB, Y, 1.7], [BELT, Y, 1.7], [BELT, Y, WELL], [TUB, Y, WELL]], steel(10, 'Left sponson floor'), up),
    ...([[3.23, 1.4, 16], [1.4, -1.66, 16], [-1.66, WELL, 14]] as const).map(([z0, z1, mm], i) => wing(`lside_${i}`, i ? [[TUB, BELLY, z0], [TUB, Y, z0], [TUB, Y, z1], [TUB, BELLY, z1]] : [[TUB, BELLY, 3], [TUB, Y, z0], [TUB, Y, z1], [TUB, BELLY, z1]], steel(mm, 'Left lower side'), low)),
    wing('brow', [TIP, KINK, [W, DECK, 1.7]], steel(18, 'Left side, driver'), up), wing('brow_rear', [KINK, [BELT, Y, 1.7], [W, DECK, 1.7]], steel(18, 'Left side, driver'), up),
    ...([[1.7, 1.4, 18, 'Left side, driver'], [1.4, -1.66, 18, 'Left side, fighting compartment'], [-1.66, -1.85, 14, 'Left side, ammunition']] as const).map(([z0, z1, mm, name], i) => wing(`side_${i}`, [[BELT, Y, z0], [W, DECK, z0], [W, DECK, z1], [BELT, Y, z1]], steel(mm, name), up)),
    wing('step', [[W, DECK, -1.85], [BELT, Y, -1.85], [BACK, DECK, -2.25]], steel(24, 'Left side, ammunition'), [0, 1.4, -2.6]), wing('step_foot', [[BELT, Y, -1.85], [BELT, Y, -2.25], [BACK, DECK, -2.25]], steel(24, 'Left side, ammunition'), up),
    wing('box', [[BELT, Y, -2.25], [BACK, DECK, -2.25], [BACK, DECK, TAIL], [BELT, Y, TAIL]], steel(14, 'Left side, ammunition'), up),
    wing('tail_top', [[BELT, Y, WELL], [BELT, Y, TAIL], [BACK, 1.14, TAIL], [BACK, 1.14, REAR], [BACK, 1.14, WELL]], steel(14, 'Left lower side'), low),
    wing('tail_side', [[BACK, 1.14, WELL], [BACK, 1.14, REAR], [1.22, 0.72, -3], [1.22, 0.72, WELL]], steel(14, 'Left lower side'), low),
    wing('tail_foot', [[1.22, 0.72, WELL], [1.22, 0.72, -3], [TUB, BELLY, -2.89], [TUB, BELLY, WELL]], steel(14, 'Belly'), up),
    wing('well_rear', [[TUB, BELLY, WELL], [1.22, 0.72, WELL], [BACK, 1.14, WELL], [BELT, Y, WELL], [TUB, Y, WELL]], steel(28, 'Left wheel well'), [1.1, 1, -3]),
    wing('rear_block', [[WAY, 1.14, TAIL], [BACK, 1.14, TAIL], [BELT, Y, TAIL], [BACK, DECK, TAIL], [WAY, DECK, TAIL]], steel(14, 'Rear plate'), up),
    wing('rear_jamb', [[WAY, 1.14, TAIL], [WAY, DECK, TAIL], [WAY, DECK, DOOR], [WAY, 1.14, DOOR]], steel(14, 'Rear plate'), [1, 1.4, -3.4]),
    wing('rear_lip', [[WAY, 1.14, REAR], [BACK, 1.14, REAR], [BACK, 1.14, TAIL], [WAY, 1.14, TAIL]], steel(14, 'Rear plate'), up),
    wing('deck_block', [[WAY, DECK, DOOR], [BACK, DECK, DOOR], [BACK, DECK, TAIL], [WAY, DECK, TAIL]], steel(10, 'Rear deck'), low),
  ]),
  flat('rear_sill', [WAY, 1.14, REAR], [WAY, 1.14, DOOR], steel(14, 'Rear plate'), up),
  flat('rear_door', [WAY, 1.14, DOOR], [WAY, DECK, DOOR], steel(12, 'Rear door'), up),
  flat('rear_low', [BACK, 1.14, REAR], [1.22, 0.72, -3], steel(14, 'Lower rear plate'), low), flat('rear_foot', [1.22, 0.72, -3], [TUB, BELLY, -2.89], steel(14, 'Lower rear plate'), [0, 0.9, -2]),
  ...panel('hull_deck', 'hull', 'x', { y: DECK, o: 1.7, lo: -W, hi: W }, { y: DECK, o: 0.7, lo: -W, hi: W }, { mm: 12, name: 'Hull roof' }, [{ id: 'hatch_driver', name: "Driver's hatch", mm: 12, lo: 0.3, hi: 0.94, v0: 0.24, v1: 0.84 }], low),
  ...ringDeck('hull_ring_deck', 'hull', DECK, [[W, 0.7], [W, -1.72], [-W, -1.72], [-W, 0.7]], [0, TURRET_Z], 1.02, { mm: 12, name: 'Hull roof' }),
  flat('deck_rear', [W, DECK, -1.72], [W, DECK, -1.85], steel(10, 'Rear deck'), low), flat('deck_step', [W, DECK, -1.85], [BACK, DECK, -2.25], steel(10, 'Rear deck'), low), flat('deck_tail', [BACK, DECK, -2.25], [BACK, DECK, DOOR], steel(10, 'Rear deck'), low),
];
export const CENTAURO_TURRET: Section[] = [
  { y: 0.07, pts: [[0.5, 1.27], [0.62, 1.3], [1.15, 0.66], [1.15, -0.9], [1.1, -0.96], [1, -1.7]] },
  { y: [0.44, 0.36, 0.33, 0.33, 0.33, 0.33], pts: [[0.46, 1.57], [0.6, 1.5], [1.3, 0.74], [1.3, -0.9], [1.12, -0.96], [1.03, -1.7]] },
  { y: [0.58, 0.58, 0.6, 0.6, 0.6, 0.58], pts: [[0.454, 1.36], [0.6, 1.28], [1.2, 0.72], [1.2, -0.9], [1.06, -0.96], [0.98, -1.7]] },
  { y: [0.66, 0.66, 0.68, 0.68, 0.68, 0.68], pts: [[0.45, 1.24], [0.56, 1.14], [0.98, 0.6], [0.98, -0.9], [0.97, -0.96], [0.92, -1.7]] },
];
export const BUSTLE: [w: number, y: number][] = [[0.8, 0.2], [0.85, 0.33], [0.83, 0.58], [0.76, 0.63]];
export const BUSTLE_Z = -2.88;
const h = 6, rings = CENTAURO_TURRET.map(ringOf), IN: V3 = [0, 0.4, 0];
const WALLS: PlateSpec[] = [steel(30, 'Gun mount plate'), steel(42, 'Left turret cheek'), steel(22, 'Left turret side'), steel(22, 'Left turret side'), steel(18, 'Left turret rear quarter')];
const spin = (s: PlateSpec, side: string): PlateSpec => (side === 'right' ? { ...s, name: s.name!.replace('Left', 'Right') } : s);
const turret = (() => {
  const knee = CENTAURO_TURRET.map((s): [number, number] => [s.pts[5]![0], typeof s.y === 'number' ? s.y : s.y[5]!]);
  let p = [
    ...turretBase(1.02, 0.07, rings[0]!, { mm: 25, hidden: false }, steel(10, 'Turret underside')),
    ...loftPlates('turret', 'turret', rings, (seg) => { const { side, k } = wall(seg, h); return side === 'rear' ? null : side === 'front' ? steel(30, 'Gun mount plate') : spin(WALLS[k]!, side); }, IN),
    ...strips('turret_roof', 'turret', rings[3]!.slice(0, h), (i) => (i < 2 ? steel(18, 'Turret roof, front slope') : steel(14, 'Turret roof')), IN),
    ...both(BUSTLE.slice(0, 3).flatMap((q, i) => {
      const r = BUSTLE[i + 1]!, a = knee[i]!, b = knee[i + 1]!, v: V3[] = [[a[0], a[1], -1.7], [b[0], b[1], -1.7], [r[0], r[1], BUSTLE_Z], [q[0], q[1], BUSTLE_Z]], s = steel(i === 2 ? 14 : 18, i === 2 ? 'Turret roof' : 'Left turret rear quarter');
      return [plate(`turret_bustle_${i}`, 'turret', [v[0]!, v[1]!, v[2]!], s, [0, 0.4, -2.2]), plate(`turret_bustle_${i}b`, 'turret', [v[0]!, v[2]!, v[3]!], s, [0, 0.4, -2.2])];
    })),
    plate('turret_bustle_roof', 'turret', [[knee[3]![0], knee[3]![1], -1.7], [-knee[3]![0], knee[3]![1], -1.7], [-BUSTLE[3]![0], BUSTLE[3]![1], BUSTLE_Z], [BUSTLE[3]![0], BUSTLE[3]![1], BUSTLE_Z]], steel(14, 'Turret roof'), IN),
    plate('turret_bustle_floor', 'turret', [[knee[0]![0], knee[0]![1], -1.7], [-knee[0]![0], knee[0]![1], -1.7], [-BUSTLE[0]![0], BUSTLE[0]![1], BUSTLE_Z], [BUSTLE[0]![0], BUSTLE[0]![1], BUSTLE_Z]], steel(10, 'Turret underside'), IN),
    plate('turret_rear', 'turret', [...BUSTLE.map(([x, y]): V3 => [x, y, BUSTLE_Z]), ...[...BUSTLE].reverse().map(([x, y]): V3 => [-x, y, BUSTLE_Z])], steel(16, 'Turret rear'), IN),
  ];
  p = carve(p, 'turret_roof_2', 'hatch_commander', steel(10, "Commander's hatch"), { x: [-0.82, -0.24], z: [-0.41, 0.17] });
  return carve(p, 'turret_roof_2', 'hatch_loader', steel(10, "Loader's hatch"), { x: [0.24, 0.82], z: [-0.41, 0.17] });
})();

export const centauro: GroundDef = {
  kind: 'ground', id: 'centauro', era: 'modern', name: 'Centauro B1', short: 'Centauro', nation: 'Italy', cls: 'td', cost: 135,
  blurb: 'Eight-wheeled tank destroyer. A 105 mm gun with modern fire control on a chassis that passes 100 km/h by road.',
  tips: [
    'Use the road net to reach a flank before anyone expects you, then fire from hull-down.',
    'Autocannons go through you from any angle. Do not trade shots, relocate.',
    'Against heavy fronts aim for side armour, the turret ring or the lower plate. The 105 will not beat a cheek.',
  ],
  dims: [3.05, 2.73, 7.68], paint: { base: 0x4a5338, camo: [0x2a2c27, 0x5a4632], roughness: 0.78, metal: 0.07 },
  crew: [
    crew('driver', 'Driver', 'hull', [0.62, 1.12, 1.5], [0.55, 0.85, 0.85]),
    crew('gunner', 'Gunner', 'turret', [-0.54, -0.22, 0.32], [0.48, 1.1, 0.55]),
    crew('commander', 'Commander', 'turret', [-0.54, -0.06, -0.42], [0.48, 1.25, 0.52]),
    crew('loader', 'Loader', 'turret', [0.54, -0.1, -0.2], [0.5, 1.35, 0.55]),
  ],
  modules: [
    mod('engine', 'engine', 'V6 turbo diesel', 'hull', [-0.4, 1.0, 2.0], [0.95, 0.75, 1.35], 80),
    mod('trans', 'transmission', 'Transmission', 'hull', [-0.1, 0.72, 0.95], [0.8, 0.4, 0.6], 70),
    mod('radiator', 'radiator', 'Radiator', 'hull', [-0.55, 1.12, 2.92], [0.75, 0.24, 0.24], 35),
    mod('fuel', 'fuel', 'Fuel cell', 'hull', [0, 0.72, -2.0], [1.4, 0.4, 0.8], 45),
    mod('ammo_ready', 'ammo', 'Turret ready rack', 'turret', [0.35, 0.36, -1.5], [1.2, 0.42, 0.7], 40, { rounds: 14, order: 1 }),
    mod('ammo_hull_l', 'ammo', 'Left hull rack', 'hull', [0.62, 1.45, -2.62], [0.55, 0.66, 1], 40, { rounds: 13, order: 0 }),
    mod('ammo_hull_r', 'ammo', 'Right hull rack', 'hull', [-0.62, 1.45, -2.62], [0.55, 0.66, 1], 40, { rounds: 13, order: 0 }),
    mod('breech', 'breech', '105 mm breech', 'gun', [0, 0, -0.35], [0.38, 0.4, 1.0], 65),
    mod('barrel', 'barrel', '105 mm L/52 barrel', 'gun', [0, 0, 2.98], [0.24, 0.24, 3.6], 50, { shape: 'cylZ' }),
    mod('traverse', 'traverse', 'Turret drive', 'turret', [0.78, 0.2, 0.55], [0.24, 0.24, 0.26], 40),
    mod('elevation', 'elevation', 'Elevation drive', 'turret', [0.3, 0.2, 0.85], [0.16, 0.24, 0.26], 40),
    mod('optics', 'optics', "Gunner's sight", 'turret', [-0.59, 0.77, 0.51], [0.32, 0.16, 0.32], 25),
    mod('optics_cmd', 'optics', 'Panoramic sight', 'turret', [0.46, 0.87, 0.5], [0.26, 0.36, 0.26], 25, { shape: 'cylY' }),
    mod('radio', 'radio', 'Radio set', 'turret', [-0.6, 0.4, -1.5], [0.5, 0.35, 0.5], 25),
    ...tracks(2.5, 0.38, 1.24, 5.7, 0.25, 'wheels'),
  ],
  plates: [
    ...hull, ...turret,
    ...ringPlates('mantlet', 'gun', [0, 0, 0.35], 0.3, 0.29, 0.35, 12, { mm: 35, mat: 'cast', name: 'Gun rotor' }),
    ...ringPlates('mantlet_cone', 'gun', [0, 0, 0.7], 0.29, 0.2, 0.46, 12, { mm: 60, mat: 'cast', name: 'Gun mantlet' }, 'z', { mm: 60, mat: 'cast', name: 'Gun mantlet' }),
    ...housing('sight', [-0.82, -0.36], [0.3, 0.72], 0.86, at(1, 0.685), steel(12, 'Sight housing')),
  ],
  weapons: [
    { id: 'main', name: '105 mm L/52', kind: 'cannon', mount: 'gun', muzzles: [[0, 0, 4.79]], ammo: [{ shell: SHELLS.dm33, count: 20 }, { shell: SHELLS.m456, count: 10 }, { shell: SHELLS.m393, count: 10 }], reloadS: 6, dispersionMrad: 0.24 },
    coax('7.62 mm coaxial MG', [-0.3, -0.1, 0.76], 1500, 900),
    roofMg('7.62 mm roof MG', [0.53, 1.05, 1.02], 2500, SHELLS.mg762),
  ],
  massT: 25, powerHp: 520, topKmh: 105, reverseKmh: 20, hullTraverseDegS: 32, neutralSteer: false, wheeled: true,
  running: { gauge: 2.5, contactLength: 4.5, trackWidth: 0.36, wheelRadius: 0.6, wheelCount: 4, clearance: 0.44 },
  turret: { pivot: [0, DECK, TURRET_Z], traverseDegS: 32 },
  gun: { pivot: [0, 0.38, GUN_Z], elevMin: -6, elevMax: 15, elevDegS: 18, barrelLength: 4.79, barrelRadius: 0.07, stabilizer: 'full' },
  optics: { zooms: [3, 10], lrf: true, thermal: 1, commander: true }, smokeSalvos: 2, fpe: 1,
};
