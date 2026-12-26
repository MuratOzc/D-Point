import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { PlateSpec } from '../../blueprint.ts';
import { at, carve, crew, housing, hullShell, mod, punch, solid, tracks, turretRing } from '../build.ts';
import { coax, roofMg, SHELLS } from '../rounds.ts';

const steel = (mm: number, name?: string): PlateSpec => ({ mm, name });
const hull = (() => {
  let p = hullShell({
    yb: 0.44, ys: 1.24, yd: 1.78, wt: 0.96, ws: 1.46, wd: 1.24,
    belly: [2.95, -3.35], nose: 3.92, glacis: 1.75, rear: [-3.78, -3.9],
    ufp: steel(26), lfp: steel(32), bellyMm: steel(14), floor: steel(10), rearUp: steel(14, 'Rear plate'), rearLow: steel(14),
    stops: [1.4, -1.66],
    side: [steel(18, 'Left side, driver'), steel(18, 'Left side, fighting compartment'), steel(14, 'Left side, ammunition')],
    lower: [steel(16), steel(16), steel(14)],
    deck: [steel(12), steel(12), steel(10, 'Rear deck')],
  });
  p = punch(p, 'hull_deck', 0, -0.62, 1.02);
  p = carve(p, 'hull_ufp', 'engine_grille', steel(10, 'Engine cover'), { x: [-1.05, -0.12], z: [1.85, 3.0] });
  p = carve(p, 'hull_ufp', 'hatch_driver', steel(12, "Driver's hatch"), { x: [0.3, 0.92], z: [1.82, 2.4] });
  return carve(p, 'hull_rear', 'rear_door', steel(12, 'Rear door'), { x: [-0.45, 0.45] });
})();
const turret = (() => {
  let p = solid('turret', 'turret', [0, 0.4, 0], [
    { id: 'front', at: [[0, 0.04, 1.62], [1, 0.04, 1.62], [0, 0.66, 1.32]], mm: 30, name: 'Gun mount plate' },
    { id: 'cheek', sym: true, at: [[0.4, 0.04, 1.62], [1.4, 0.04, 0.62], [0.4, 0.66, 1.32]], mm: 42, name: 'Left turret cheek' },
    { id: 'side', sym: true, at: [[1.4, 0.04, 0.62], [1.34, 0.04, -1.5], [1.18, 0.8, 0.62]], mm: 22, name: 'Left turret side' },
    { id: 'quarter', sym: true, at: [[1.34, 0.04, -1.5], [1.1, 0.04, -2.05], [1.14, 0.8, -1.5]], mm: 18, name: 'Left turret rear quarter' },
    { id: 'roof_front', at: [[0, 0.66, 1.32], [1, 0.66, 1.32], [0, 0.84, 0.3]], mm: 18, name: 'Turret roof, front slope' },
    { id: 'roof', at: [[0, 0.84, 0.3], [1, 0.84, 0.3], [0, 0.8, -2.05]], mm: 14, name: 'Turret roof' },
    { id: 'rear', at: at(2, -2.05), mm: 16, name: 'Turret rear' },
    { id: 'floor', at: at(1, 0.04), mm: 10, name: 'Turret underside' },
  ]);
  p = punch(p, 'turret_floor', 0, 0, 1.02);
  p = carve(p, 'turret_roof', 'hatch_commander', steel(10, "Commander's hatch"), { x: [-0.82, -0.24], z: [-0.7, -0.12] });
  return carve(p, 'turret_roof', 'hatch_loader', steel(10, "Loader's hatch"), { x: [0.24, 0.8], z: [-0.66, -0.12] });
})();

export const centauro: GroundDef = {
  kind: 'ground', id: 'centauro', era: 'modern', name: 'Centauro B1', short: 'Centauro', nation: 'Italy', cls: 'td', cost: 135,
  blurb: 'Eight-wheeled tank destroyer. A 105 mm gun with modern fire control on a chassis that passes 100 km/h by road.',
  tips: [
    'Use the road net to reach a flank before anyone expects you, then fire from hull-down.',
    'Autocannons go through you from any angle. Do not trade shots, relocate.',
    'Against heavy fronts aim for side armour, the turret ring or the lower plate. The 105 will not beat a cheek.',
  ],
  dims: [3.05, 2.73, 7.85], paint: { base: 0x4a5338, camo: [0x2a2c27, 0x5a4632], roughness: 0.78, metal: 0.07 },
  crew: [
    crew('driver', 'Driver', 'hull', [0.62, 1.06, 2.05], [0.55, 0.85, 0.85]),
    crew('gunner', 'Gunner', 'turret', [-0.54, -0.22, 0.32], [0.48, 1.1, 0.55]),
    crew('commander', 'Commander', 'turret', [-0.54, -0.06, -0.42], [0.48, 1.25, 0.52]),
    crew('loader', 'Loader', 'turret', [0.54, -0.1, -0.2], [0.5, 1.35, 0.55]),
  ],
  modules: [
    mod('engine', 'engine', 'V6 turbo diesel', 'hull', [-0.4, 1.0, 2.05], [0.95, 0.75, 1.35], 80),
    mod('trans', 'transmission', 'Transmission', 'hull', [-0.1, 0.72, 1.02], [0.8, 0.4, 0.6], 70),
    mod('radiator', 'radiator', 'Radiator', 'hull', [-0.55, 1.12, 2.92], [0.75, 0.24, 0.24], 35),
    mod('fuel', 'fuel', 'Fuel cell', 'hull', [0, 0.72, -2.0], [1.4, 0.4, 0.8], 45),
    mod('ammo_ready', 'ammo', 'Turret ready rack', 'turret', [0.35, 0.36, -1.5], [1.2, 0.42, 0.7], 40, { rounds: 14, order: 1 }),
    mod('ammo_hull_l', 'ammo', 'Left hull rack', 'hull', [0.6, 1.3, -2.75], [0.55, 0.7, 1.1], 40, { rounds: 13, order: 0 }),
    mod('ammo_hull_r', 'ammo', 'Right hull rack', 'hull', [-0.6, 1.3, -2.75], [0.55, 0.7, 1.1], 40, { rounds: 13, order: 0 }),
    mod('breech', 'breech', '105 mm breech', 'gun', [0, 0, -0.35], [0.38, 0.4, 1.0], 65),
    mod('barrel', 'barrel', '105 mm L/52 barrel', 'gun', [0, 0, 2.6], [0.2, 0.2, 3.2], 50, { shape: 'cylZ' }),
    mod('traverse', 'traverse', 'Turret drive', 'turret', [0.78, 0.2, 0.55], [0.24, 0.24, 0.26], 40),
    mod('elevation', 'elevation', 'Elevation drive', 'turret', [0.3, 0.2, 0.85], [0.16, 0.24, 0.26], 40),
    mod('optics', 'optics', "Gunner's sight", 'turret', [-0.58, 0.88, 0.5], [0.32, 0.24, 0.32], 25),
    mod('optics_cmd', 'optics', 'Panoramic sight', 'turret', [-0.52, 1.02, 0.08], [0.26, 0.4, 0.26], 25, { shape: 'cylY' }),
    mod('radio', 'radio', 'Radio set', 'turret', [-0.6, 0.4, -1.5], [0.5, 0.35, 0.5], 25),
    ...tracks(2.6, 0.38, 1.24, 5.7, 0.2, 'wheels'),
  ],
  plates: [
    ...hull, ...turret,
    ...turretRing(1.02, 0, 0.04, 25),
    ...solid('mantlet', 'gun', [0, 0, 0.5], [
      { id: 'front', at: [[0, -0.22, 0.84], [1, -0.22, 0.84], [0, 0.22, 0.68]], mm: 60, mat: 'cast', name: 'Gun mantlet' },
      { id: 'side', sym: true, at: at(0, 0.36), mm: 35, mat: 'cast', name: 'Left mantlet side' },
      { id: 'top', at: at(1, 0.24), mm: 20, mat: 'cast', name: 'Mantlet top' },
      { id: 'under', at: at(1, -0.24), mm: 20, mat: 'cast', name: 'Mantlet underside' },
      { id: 'back', at: at(2, 0.3), mm: 15, mat: 'cast', name: 'Gun rotor' },
    ]),
    ...housing('sight', [-0.83, -0.33], [0.31, 0.78], 1.04, [[0, 0.66, 1.32], [1, 0.66, 1.32], [0, 0.84, 0.3]], steel(12, 'Sight housing')),
  ],
  weapons: [
    { id: 'main', name: '105 mm L/52', kind: 'cannon', mount: 'gun', muzzles: [[0, 0, 4.2]], ammo: [{ shell: SHELLS.dm33, count: 20 }, { shell: SHELLS.m456, count: 10 }, { shell: SHELLS.m393, count: 10 }], reloadS: 6, dispersionMrad: 0.24 },
    coax('7.62 mm coaxial MG', [0.24, 0.02, 0.95], 1500, 900),
    roofMg('7.62 mm roof MG', [0.52, 0.95, 0.3], 2500, SHELLS.mg762),
  ],
  massT: 25, powerHp: 520, topKmh: 105, reverseKmh: 20, hullTraverseDegS: 32, neutralSteer: false, wheeled: true,
  running: { gauge: 2.6, contactLength: 4.5, trackWidth: 0.36, wheelRadius: 0.6, wheelCount: 4, clearance: 0.44 },
  turret: { pivot: [0, 1.78, -0.62], traverseDegS: 32 },
  gun: { pivot: [0, 0.38, 0.88], elevMin: -6, elevMax: 15, elevDegS: 18, barrelLength: 4.2, barrelRadius: 0.07, stabilizer: 'full' },
  optics: { zooms: [3, 10], lrf: true, thermal: 1, commander: true }, smokeSalvos: 2, fpe: 1,
};
