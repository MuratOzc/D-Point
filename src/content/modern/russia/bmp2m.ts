import type { GroundDef } from '../../../core/types/vehicles.ts';
import { boxPlates, type PlateSpec } from '../../blueprint.ts';
import { at, carve, crew, frustum, hullShell, mod, pair, punch, sidePanel, solid, tracks, turretRing } from '../build.ts';
import { coax, rusTracer, SHELLS } from '../rounds.ts';

const steel = (mm: number, name?: string): PlateSpec => ({ mm, name });
const hull = (() => {
  let p = hullShell({
    yb: 0.42, ys: 1.0, yd: 1.5, wt: 1.08, ws: 1.46, wd: 1.24,
    belly: [2.56, -3.02], nose: 3.32, glacis: 1.2, rear: [-3.2, -3.3],
    ufp: steel(15), lfp: steel(19), bellyMm: steel(7), floor: steel(7), rearUp: steel(16, 'Rear doors'), rearLow: steel(16),
    stops: [1.1, -1.0],
    side: [steel(18, 'Left side, driver'), steel(18, 'Left side, fighting compartment'), steel(16, 'Left side, troop bay')],
    lower: [steel(18), steel(18), steel(16)],
    deck: [steel(8), steel(8), steel(6, 'Troop bay roof')],
  });
  p = punch(p, 'hull_deck', 0, 0.02, 0.96);
  p = carve(p, 'hull_ufp', 'engine_cover', steel(10, 'Engine access cover'), { x: [-1.0, -0.05], z: [1.75, 2.9] });
  p = carve(p, 'hull_ufp', 'hatch_driver', steel(10, "Driver's hatch"), { x: [0.42, 0.94], z: [1.26, 1.72] });
  p = carve(p, 'hull_deck_2', 'hatch_troop_l', steel(6, 'Left troop hatch'), { x: [0.3, 1.02], z: [-2.65, -1.45] });
  return carve(p, 'hull_deck_2', 'hatch_troop_r', steel(6, 'Right troop hatch'), { x: [-1.02, -0.3], z: [-2.65, -1.45] });
})();
const turret = (() => {
  let p = frustum('turret', 'turret', [0, 0.03, 0], 1.06, 0.78, 0.44, 12, (deg) => {
    const a = Math.abs(deg);
    return a <= 31 ? steel(38, 'Turret front') : a <= 91 ? steel(27, 'Turret side') : steel(20, 'Turret rear');
  }, steel(8, 'Turret roof'), steel(6, 'Turret underside'));
  p = punch(p, 'turret_floor', 0, 0, 0.96);
  p = carve(p, 'turret_roof', 'hatch_gunner', steel(6, "Gunner's hatch"), { x: [0.14, 0.62], z: [-0.34, 0.14] });
  return carve(p, 'turret_roof', 'hatch_commander', steel(6, "Commander's hatch"), { x: [-0.62, -0.14], z: [-0.4, 0.1] });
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
  dims: [3.15, 2.07, 6.74], paint: { base: 0x4c563c, camo: [0x424b34, 0x565f45], roughness: 0.82, metal: 0.05 },
  crew: [
    crew('driver', 'Driver', 'hull', [0.68, 0.88, 1.62], [0.5, 0.78, 0.8]),
    crew('gunner', 'Gunner', 'turret', [0.42, -0.28, -0.05], [0.46, 1.2, 0.55]),
    crew('commander', 'Commander', 'turret', [-0.42, -0.26, -0.1], [0.46, 1.2, 0.55]),
  ],
  modules: [
    mod('engine', 'engine', 'Diesel engine', 'hull', [-0.42, 0.86, 1.9], [1.0, 0.66, 1.2], 80),
    mod('trans', 'transmission', 'Transmission', 'hull', [0.1, 0.82, 2.6], [1.5, 0.32, 0.2], 60),
    mod('fuel_main', 'fuel', 'Troop bay fuel cell', 'hull', [0, 0.75, -1.9], [0.44, 0.5, 1.7], 50),
    ...pair('fuel_door', 'fuel', 'rear door fuel cell', 'hull', [0.5, 1.14, -3.08], [0.62, 0.4, 0.16], 30),
    mod('ammo_30', 'ammo', '30 mm belts', 'hull', [0, 0.62, 0.05], [1.3, 0.28, 1.1], 40, { rounds: 500, order: 0 }),
    mod('breech', 'breech', '30 mm receiver', 'gun', [0, 0, -0.35], [0.24, 0.26, 0.9], 45),
    mod('barrel', 'barrel', '2A42 barrel', 'gun', [0, 0, 1.4], [0.12, 0.12, 1.9], 40, { shape: 'cylZ' }),
    mod('launcher_l', 'launcher', 'Left missile pod', 'gun', [1.14, 0.2, 0.22], [0.44, 0.24, 1.2], 25),
    mod('launcher_r', 'launcher', 'Right missile pod', 'gun', [-1.14, 0.2, 0.22], [0.44, 0.24, 1.2], 25),
    mod('traverse', 'traverse', 'Turret drive', 'turret', [0.56, 0.14, 0.4], [0.2, 0.18, 0.24], 35),
    mod('elevation', 'elevation', 'Elevation drive', 'turret', [0.24, 0.16, 0.5], [0.16, 0.2, 0.24], 35),
    mod('optics', 'optics', "Gunner's sight", 'turret', [0.42, 0.6, 0.34], [0.26, 0.24, 0.3], 25),
    mod('optics_cmd', 'optics', 'Panoramic sight', 'turret', [-0.4, 0.74, 0.28], [0.26, 0.42, 0.26], 25, { shape: 'cylY' }),
    mod('radio', 'radio', 'Radio set', 'hull', [1.16, 1.2, 0.4], [0.18, 0.28, 0.5], 25),
    ...tracks(2.6, 0.33, 0.95, 6.0),
  ],
  plates: [
    ...hull, ...turret,
    ...turretRing(0.96, 0, 0.03, 16),
    ...solid('mantlet', 'gun', [0, 0, 0.3], [
      { id: 'front', at: [[0, -0.17, 0.42], [1, -0.17, 0.42], [0, 0.17, 0.32]], mm: 30, mat: 'cast', name: 'Gun mantlet' },
      { id: 'side', sym: true, at: at(0, 0.3), mm: 20, mat: 'cast', name: 'Left mantlet side' },
      { id: 'top', at: at(1, 0.17), mm: 12, mat: 'cast', name: 'Mantlet top' },
      { id: 'under', at: at(1, -0.17), mm: 12, mat: 'cast', name: 'Mantlet underside' },
      { id: 'back', at: at(2, 0.06), mm: 10, mat: 'cast', name: 'Gun rotor' },
    ]),
    ...[1, -1].flatMap((s) => boxPlates(`pod_${s > 0 ? 'l' : 'r'}`, 'gun', [1.14 * s, 0.2, 0.22], [0.46, 0.27, 1.22], [tube, tube, tube, tube, tube, tube])),
    ...sidePanel('skirt', 1.52, [[2.95, 1.06], [2.8, 0.74], [-2.9, 0.74], [-3.05, 1.06]], { mm: 6, name: 'Left buoyancy skirt' }),
  ],
  weapons: [
    { id: 'main', name: '30 mm 2A42', kind: 'autocannon', mount: 'gun', muzzles: [[0, 0, 2.4]], ammo: [{ shell: SHELLS.ap30, count: 220 }, { shell: SHELLS.he30, count: 280 }], reloadS: 6, rpm: 550, magazine: 80, dispersionMrad: 0.7 },
    { id: 'atgm', name: '9M133-1 launcher', kind: 'atgm', mount: 'gun', muzzles: [[1.25, 0.2, 0.84], [-1.25, 0.2, 0.84], [1.03, 0.2, 0.84], [-1.03, 0.2, 0.84]], ammo: [{ shell: SHELLS.kornet, count: 4 }], reloadS: 6, dispersionMrad: 0.4, maxFireKmh: 15 },
    coax('7.62 mm PKTM', [-0.2, 0, 0.6], 2000, 750, rusTracer(SHELLS.mg762)),
  ],
  massT: 15.8, powerHp: 360, topKmh: 65, reverseKmh: 12, hullTraverseDegS: 46, neutralSteer: false,
  running: { gauge: 2.6, contactLength: 3.6, trackWidth: 0.33, wheelRadius: 0.305, wheelCount: 6, clearance: 0.42 },
  turret: { pivot: [0, 1.5, 0.02], traverseDegS: 36 },
  gun: { pivot: [0, 0.27, 0.62], elevMin: -5, elevMax: 60, elevDegS: 35, barrelLength: 2.4, barrelRadius: 0.035, stabilizer: 'full' },
  optics: { zooms: [4, 12], lrf: true, thermal: 2, commander: true }, smokeSalvos: 2, fpe: 1,
};
