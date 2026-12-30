import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { boxPlates, mirror, plate, type PlateSpec } from '../../blueprint.ts';
import { at, bands, bothSides, carve, crew, frustum, mod, pair, punch, sidePanel, solid, tracks, turretRing } from '../build.ts';
import { coax, rusTracer, SHELLS } from '../rounds.ts';

const steel = (mm: number, name?: string): PlateSpec => ({ mm, name });
export const BMP_HULL = { nose: 3.4, bow: 1.27, sill: 1.22, floor: 0.44, wall: 1.39, lean: 0.4, body: 1.06, deck: [[1.9, 1.5], [0.35, 1.63], [-1.75, 1.63], [-3.16, 1.56]] as [z: number, y: number][] };
export const BMP_TURRET = { low: 1.12, top: 0.8, h: 0.46 };
const hull = (() => {
  const { nose, bow, sill, floor, wall, lean, body, deck } = BMP_HULL, edge = (y: number) => wall - (y - sill) * lean, run = (nose - 2.2) / (bow - floor);
  const span = (w0: number, y0: number, z0: number, w1: number, y1: number, z1: number): V3[] => [[w0, y0, z0], [-w0, y0, z0], [-w1, y1, z1], [w1, y1, z1]];
  const mid: V3 = [0, 1, 0], sides = (id: string, verts: V3[], spec: PlateSpec, inside = mid) => bothSides(id, 'hull', verts, spec, inside);
  const [d0, d1, d2, d3] = deck, knee: V3 = [edge(1.3926), 1.3926, 2.6], tip: V3 = [1.14, bow, nose], toe: V3 = [body, sill, nose - (bow - sill) * run], shoulder: V3 = [wall, sill, 2.6];
  const quad = (a: [number, number], b: [number, number]): V3[] => [[wall, sill, a[0]], [edge(a[1]), a[1], a[0]], [edge(b[1]), b[1], b[0]], [wall, sill, b[0] < -3 ? -3.2 : b[0]]];
  const front = steel(18, 'Left side, driver'), middle = steel(18, 'Left side, fighting compartment'), bay = steel(16, 'Left side, troop bay');
  let p: ArmorPlate[] = [
    plate('hull_ufp', 'hull', [tip, knee, [edge(d0[1]), d0[1], d0[0]], [-edge(d0[1]), d0[1], d0[0]], [-knee[0], knee[1], knee[2]], [-tip[0], tip[1], tip[2]]], steel(15, 'Upper front plate'), mid),
    plate('hull_lfp', 'hull', [toe, [body, floor, 2.2], [-body, floor, 2.2], [-toe[0], toe[1], toe[2]]], steel(19, 'Lower front plate'), mid),
    plate('hull_lfp_top', 'hull', [tip, toe, [-toe[0], toe[1], toe[2]], [-tip[0], tip[1], tip[2]]], steel(19, 'Lower front plate'), mid),
    plate('hull_belly', 'hull', span(body, floor, 2.2, body, floor, -3.1), steel(7, 'Belly'), mid),
    plate('hull_rear', 'hull', span(wall, sill, -3.2, edge(d3[1]), d3[1], d3[0]), steel(16, 'Rear doors'), mid),
    plate('hull_rear_low', 'hull', span(body, floor, -3.1, body, sill, -3.2), steel(16, 'Lower rear plate'), mid),
    ...[steel(8), steel(8), steel(6, 'Troop bay roof')].map((spec, i) => { const [a, b] = [deck[i], deck[i + 1]]; return plate(`hull_deck_${i}`, 'hull', span(edge(a[1]), a[1], a[0], edge(b[1]), b[1], b[0]), { ...spec, name: spec.name ?? 'Hull roof' }, mid); }),
    ...sides('hull_side_n', [shoulder, knee, tip], front), ...sides('hull_side_0', [shoulder, knee, [edge(d0[1]), d0[1], d0[0]], [edge(d1[1]), d1[1], d1[0]], [wall, sill, d1[0]]], front),
    ...sides('hull_side_1', quad(d1, d2), middle), ...sides('hull_side_2', quad(d2, d3), bay),
    ...sides('hull_floor', [[body, sill, 2.6], shoulder, [wall, sill, -3.2], [body, sill, -3.2]], steel(7, 'Left sponson floor'), [1.2, 1.4, 0]),
    ...sides('hull_floor_n', [[body, sill, 2.6], shoulder, tip], steel(7, 'Left sponson floor'), [1.2, 1.4, 2]), ...sides('hull_floor_t', [[body, sill, 2.6], tip, toe], steel(7, 'Left sponson floor'), [1, 1.4, 2]),
    ...bands(plate('hull_lside_l', 'hull', [[body, floor, 2.2], toe, [body, sill, -3.2], [body, floor, -3.1]], steel(18, 'Left lower side'), mid), 2, [1.1, -1.75], [front, middle, bay]).flatMap((q) => [q, mirror(q)]),
  ];
  p = punch(p, 'hull_deck_1', 0, -0.7, 0.96);
  p = carve(p, 'hull_deck_0', 'engine_cover', steel(10, 'Engine access cover'), { x: [-0.6, 0.06], z: [1.2, 1.72] });
  p = carve(p, 'hull_deck_0', 'hatch_driver', steel(10, "Driver's hatch"), { x: [0.5, 1.0], z: [1.06, 1.54] });
  p = carve(p, 'hull_deck_2', 'hatch_troop_l', steel(6, 'Left troop hatch'), { x: [0.08, 0.76], z: [-2.98, -2.16] });
  return carve(p, 'hull_deck_2', 'hatch_troop_r', steel(6, 'Right troop hatch'), { x: [-0.76, -0.08], z: [-2.98, -2.16] });
})();
const turret = (() => {
  let p = frustum('turret', 'turret', [0, 0.03, 0], BMP_TURRET.low, BMP_TURRET.top, BMP_TURRET.h - 0.03, 16, (deg) => {
    const a = Math.abs(deg);
    return a <= 31 ? steel(38, 'Turret front') : a <= 91 ? steel(27, 'Turret side') : steel(20, 'Turret rear');
  }, steel(8, 'Turret roof'), steel(6, 'Turret underside'));
  p = punch(p, 'turret_floor', 0, 0, 0.96);
  p = carve(p, 'turret_roof', 'hatch_gunner', steel(6, "Gunner's hatch"), { x: [0.26, 0.68], z: [-0.36, -0.02] });
  return carve(p, 'turret_roof', 'hatch_commander', steel(6, "Commander's hatch"), { x: [-0.62, -0.14], z: [-0.2, 0.28] });
})();
const tube: PlateSpec = { mm: 6, mat: 'structural', name: 'Missile container', hidden: true };

export const bmp2m: GroundDef = {
  kind: 'ground', id: 'bmp2m', era: 'modern', name: 'BMP-2M', short: 'BMP-2M', nation: 'Russia', cls: 'ifv', cost: 115,
  blurb: 'Amphibious infantry carrier with a fast 30 mm cannon and four laser-guided missiles that can defeat any tank here.',
  tips: [
    'Stop before you launch. The missile rides your sight line until it lands, so hold the aim on the target.',
    'Anything from 12.7 mm upward comes through the side. Speed and cover are your armour.',
    'The cannon elevates far enough to chase low attackers.',
  ],
  dims: [3.15, 2.1, 6.74], paint: { base: 0x4c563c, camo: [0x424b34, 0x565f45], roughness: 0.82, metal: 0.05 },
  crew: [
    crew('driver', 'Driver', 'hull', [0.72, 0.88, 1.36], [0.5, 0.78, 0.8]),
    crew('gunner', 'Gunner', 'turret', [0.42, -0.28, -0.12], [0.46, 1.2, 0.55]),
    crew('commander', 'Commander', 'turret', [-0.42, -0.26, -0.1], [0.46, 1.2, 0.55]),
  ],
  modules: [
    mod('engine', 'engine', 'Diesel engine', 'hull', [-0.42, 0.86, 1.4], [1.0, 0.66, 1.2], 80),
    mod('trans', 'transmission', 'Transmission', 'hull', [0.1, 0.84, 2.3], [1.5, 0.32, 0.2], 60),
    mod('fuel_main', 'fuel', 'Troop bay fuel cell', 'hull', [0, 0.75, -2.1], [0.44, 0.5, 1.7], 50),
    ...pair('fuel_door', 'fuel', 'rear door fuel cell', 'hull', [0.5, 1.14, -3.08], [0.62, 0.4, 0.16], 30),
    mod('ammo_30', 'ammo', '30 mm belts', 'hull', [0, 0.62, -0.65], [1.3, 0.28, 1.1], 40, { rounds: 500, order: 0 }),
    mod('breech', 'breech', '30 mm receiver', 'gun', [0, 0, -0.35], [0.24, 0.26, 0.9], 45),
    mod('barrel', 'barrel', '2A42 barrel', 'gun', [0, 0, 1.4], [0.12, 0.12, 1.9], 40, { shape: 'cylZ' }),
    mod('launcher_l', 'launcher', 'Left missile pod', 'turret', [1.125, 0.39, 0.05], [0.44, 0.24, 1.28], 25),
    mod('launcher_r', 'launcher', 'Right missile pod', 'turret', [-1.125, 0.39, 0.05], [0.44, 0.24, 1.28], 25),
    mod('traverse', 'traverse', 'Turret drive', 'turret', [0.56, 0.14, 0.4], [0.2, 0.18, 0.24], 35),
    mod('elevation', 'elevation', 'Elevation drive', 'turret', [0.24, 0.16, 0.5], [0.16, 0.2, 0.24], 35),
    mod('optics', 'optics', "Gunner's sight", 'turret', [0.46, 0.68, 0.2], [0.3, 0.36, 0.32], 25),
    mod('optics_cmd', 'optics', 'Panoramic sight', 'turret', [-0.58, 0.76, -0.9], [0.3, 0.4, 0.3], 25, { shape: 'cylY' }),
    mod('radio', 'radio', 'Radio set', 'hull', [1.12, 1.37, 0.4], [0.16, 0.28, 0.5], 25),
    ...tracks(2.55, 0.3, 0.98, 5.4, -0.26),
  ],
  plates: [
    ...hull, ...turret,
    ...turretRing(0.96, 0, 0.03, 16),
    ...solid('mantlet', 'gun', [0, 0, 0.3], [
      { id: 'front', at: [[0, -0.17, 0.4], [1, -0.17, 0.4], [0, 0.17, 0.28]], mm: 30, mat: 'cast', name: 'Gun mantlet' },
      { id: 'side', sym: true, at: at(0, 0.3), mm: 20, mat: 'cast', name: 'Left mantlet side' },
      { id: 'top', at: at(1, 0.17), mm: 12, mat: 'cast', name: 'Mantlet top' },
      { id: 'under', at: at(1, -0.17), mm: 12, mat: 'cast', name: 'Mantlet underside' },
      { id: 'back', at: at(2, 0.06), mm: 10, mat: 'cast', name: 'Gun rotor' },
    ]),
    ...[1, -1].flatMap((s) => boxPlates(`pod_${s > 0 ? 'l' : 'r'}`, 'turret', [1.125 * s, 0.39, 0.05], [0.46, 0.25, 1.3], [tube, tube, tube, tube, tube, tube])),
    ...sidePanel('skirt', 1.56, [[1.36, 1.24], [1.36, 0.88], [-3.0, 0.88], [-3.1, 1.02], [-2.8, 1.24]], { mm: 6, name: 'Left buoyancy skirt' }),
    ...sidePanel('skirt_nose', 1.56, [[2.3, 1.24], [2.98, 1.05], [2.5, 0.75], [1.36, 0.88], [1.36, 1.24]], { mm: 6, name: 'Left buoyancy skirt' }),
  ],
  weapons: [
    { id: 'main', name: '30 mm 2A42', kind: 'autocannon', mount: 'gun', muzzles: [[0, 0, 2.4]], ammo: [{ shell: SHELLS.ap30, count: 220 }, { shell: SHELLS.he30, count: 280 }], reloadS: 6, rpm: 550, magazine: 80, dispersionMrad: 0.7 },
    { id: 'atgm', name: '9M133-1 launcher', kind: 'atgm', mount: 'gun', muzzles: [[1.235, 0.08, 0.1], [-1.235, 0.08, 0.1], [1.015, 0.08, 0.1], [-1.015, 0.08, 0.1]], ammo: [{ shell: SHELLS.kornet, count: 4 }], reloadS: 6, dispersionMrad: 0.4, maxFireKmh: 15 },
    coax('7.62 mm PKTM', [-0.13, 0.005, 0.64], 2000, 750, rusTracer(SHELLS.mg762)),
  ],
  massT: 15.8, powerHp: 360, topKmh: 65, reverseKmh: 12, hullTraverseDegS: 46, neutralSteer: false,
  running: { gauge: 2.55, contactLength: 3.4, trackWidth: 0.3, wheelRadius: 0.305, wheelCount: 6, clearance: 0.42 },
  turret: { pivot: [0, 1.63, -0.7], traverseDegS: 36 },
  gun: { pivot: [0, 0.31, 0.62], elevMin: -5, elevMax: 60, elevDegS: 35, barrelLength: 2.4, barrelRadius: 0.035, stabilizer: 'full' },
  optics: { zooms: [4, 12], lrf: true, thermal: 2, commander: true }, smokeSalvos: 2, fpe: 1,
};
