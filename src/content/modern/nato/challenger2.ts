import type { GroundDef } from '../../../core/types/vehicles.ts';
import { boxPlates, type PlateSpec } from '../../blueprint.ts';
import { at, carve, crew, hullShell, mod, pair, punch, sidePanel, solid, tracks, turretRing } from '../build.ts';
import { coax, roofMg, SHELLS } from '../rounds.ts';

const steel = (mm: number, name?: string): PlateSpec => ({ mm, name });
const hull = (() => {
  let p = hullShell({
    yb: 0.5, ys: 1.06, yd: 1.5, wt: 1.02, ws: 1.68, wd: 1.68,
    belly: [3.18, -3.5], nose: 3.86, glacis: 1.86, rear: [-3.9, -3.98],
    ufp: { mm: 150, mat: 'composite', ke: 0.9, ce: 1.3 }, lfp: { mm: 260, mat: 'composite', ke: 0.78, ce: 1.2 }, bellyMm: steel(25), floor: steel(20), rearUp: steel(35), rearLow: steel(35),
    stops: [1.2, -1.25],
    side: [steel(70, 'Left side, driver'), steel(65, 'Left side, fighting compartment'), steel(40, 'Left side, engine')],
    lower: [steel(60), steel(55), steel(40)],
    deck: [steel(40), steel(35), steel(20, 'Engine deck')],
  });
  p = punch(p, 'hull_deck', 0, 0.3, 1.05);
  return carve(p, 'hull_ufp', 'hatch_driver', { mm: 28, mat: 'rha', name: "Driver's hatch" }, { x: [-0.36, 0.36], z: [1.95, 2.5] });
})();
const turret = (() => {
  let p = solid('turret', 'turret', [0, 0.4, 0], [
    { id: 'front', at: [[0, 0.05, 1.98], [1, 0.05, 1.98], [0, 0.82, 1.42]], mm: 90, name: 'Gun recess' },
    { id: 'cheek', sym: true, at: [[0.46, 0.05, 1.98], [1.66, 0.05, 0.9], [0.46, 0.82, 1.42]], mm: 545, mat: 'composite', ke: 1, ce: 1.75, name: 'Left turret cheek' },
    { id: 'side', sym: true, at: [[1.66, 0.05, 0.9], [1.6, 0.05, -1.5], [1.46, 0.92, 0.9]], mm: 210, mat: 'composite', ke: 1, ce: 1.7, name: 'Left turret side' },
    { id: 'quarter', sym: true, at: [[1.6, 0.05, -1.5], [1.28, 0.05, -2.5], [1.42, 0.92, -1.5]], mm: 70, name: 'Left bustle side' },
    { id: 'roof_front', at: [[0, 0.82, 1.42], [1, 0.82, 1.42], [0, 0.95, 0.35]], mm: 45, name: 'Turret roof, front slope' },
    { id: 'roof', at: [[0, 0.95, 0.35], [1, 0.95, 0.35], [0, 0.9, -2.5]], mm: 35, name: 'Turret roof' },
    { id: 'rear', at: [[0, 0.05, -2.5], [1, 0.05, -2.5], [0, 0.9, -2.42]], mm: 45, name: 'Bustle rear plate' },
    { id: 'floor', at: at(1, 0.05), mm: 18, name: 'Turret underside' },
  ]);
  p = punch(p, 'turret_floor', 0, 0, 1.05);
  p = carve(p, 'turret_front', 'gun_port', steel(60, 'Gun port'), { x: [-0.3, 0.3], y: [0.05, 0.7] });
  p = carve(p, 'turret_roof', 'hatch_commander', steel(25, "Commander's hatch"), { x: [-0.9, -0.28], z: [-0.72, -0.1] });
  return carve(p, 'turret_roof', 'hatch_loader', steel(22, "Loader's hatch"), { x: [0.28, 0.88], z: [-0.7, -0.12] });
})();
const togs = steel(18, 'Thermal imager box');

export const challenger2: GroundDef = {
  kind: 'ground', id: 'challenger2', era: 'modern', name: 'Challenger 2', short: 'Chally 2', nation: 'United Kingdom', cls: 'mbt', cost: 275,
  blurb: 'Heavily protected main battle tank with a rifled gun. Slow to move, stubborn to kill, and its HESH stays deadly at any range.',
  tips: [
    'HESH does not care about distance. Use it on light vehicles, side armour and anything behind a wall.',
    'The lower front plate is the soft spot. A small rise in the ground is enough to hide it.',
    'All propellant sits low in the hull, so stay hull-down and the tank is very hard to detonate.',
  ],
  dims: [3.52, 2.49, 8.05], paint: { base: 0x4a5139, camo: [0x25272a, 0x434a35], roughness: 0.8, metal: 0.07 },
  crew: [
    crew('driver', 'Driver', 'hull', [0, 0.88, 2.3], [0.55, 0.6, 1.2]),
    crew('gunner', 'Gunner', 'turret', [-0.54, -0.18, 0.4], [0.5, 1.05, 0.6]),
    crew('commander', 'Commander', 'turret', [-0.6, 0.02, -0.4], [0.5, 1.3, 0.55]),
    crew('loader', 'Loader', 'turret', [0.58, -0.05, -0.1], [0.5, 1.4, 0.55]),
  ],
  modules: [
    mod('engine', 'engine', 'CV12 diesel', 'hull', [0, 0.98, -2.25], [1.5, 0.86, 1.7], 120),
    mod('trans', 'transmission', 'Transmission', 'hull', [0, 0.94, -3.36], [1.7, 0.6, 0.44], 100),
    mod('radiator', 'radiator', 'Radiators', 'hull', [0, 1.4, -3.3], [2.4, 0.16, 0.8], 50),
    ...pair('fuel', 'fuel', 'sponson fuel cell', 'hull', [1.35, 1.28, -2.3], [0.5, 0.34, 2.0], 60),
    mod('charges_l', 'ammo', 'Left charge bins', 'hull', [0.84, 0.76, 0.05], [0.3, 0.44, 1.5], 55, { rounds: 20, order: 1 }),
    mod('charges_r', 'ammo', 'Right charge bins', 'hull', [-0.84, 0.76, 0.05], [0.3, 0.44, 1.5], 55, { rounds: 20, order: 0 }),
    mod('charges_rear', 'ammo', 'Rear charge bin', 'hull', [0, 0.76, -1.08], [1.2, 0.44, 0.3], 55, { rounds: 9, order: 2 }),
    mod('breech', 'breech', '120 mm breech', 'gun', [0, 0, -0.35], [0.42, 0.44, 1.1], 80),
    mod('barrel', 'barrel', 'L30A1 barrel', 'gun', [0, 0, 3.4], [0.25, 0.25, 4.3], 60, { shape: 'cylZ' }),
    mod('traverse', 'traverse', 'Turret drive', 'turret', [0.84, 0.22, 0.65], [0.28, 0.28, 0.3], 50),
    mod('elevation', 'elevation', 'Elevation drive', 'turret', [0.33, 0.2, 0.95], [0.18, 0.26, 0.3], 50),
    mod('optics', 'optics', "Gunner's primary sight", 'turret', [-0.66, 1.02, 0.55], [0.36, 0.24, 0.36], 30),
    mod('optics_cmd', 'optics', 'Panoramic sight', 'turret', [-0.58, 1.18, 0.08], [0.3, 0.44, 0.3], 30, { shape: 'cylY' }),
    mod('optics_tis', 'optics', 'Thermal imager', 'gun', [0, 0.53, 0.62], [0.5, 0.26, 0.5], 30),
    mod('radio', 'radio', 'Radio set', 'turret', [0, 0.45, -2.0], [1.4, 0.45, 0.5], 35),
    ...tracks(2.71, 0.65, 1.05, 7.3),
  ],
  plates: [
    ...hull, ...turret,
    ...turretRing(1.05, 0, 0.05, 85),
    ...solid('mantlet', 'gun', [0, 0, 0.8], [
      { id: 'front', at: [[0, -0.24, 1.18], [1, -0.24, 1.18], [0, 0.26, 0.96]], mm: 330, mat: 'composite', ke: 0.95, ce: 1.4, name: 'Gun mantlet' },
      { id: 'side', sym: true, at: at(0, 0.29), mm: 110, mat: 'cast', name: 'Left mantlet side' },
      { id: 'top', at: at(1, 0.28), mm: 45, mat: 'cast', name: 'Mantlet top' },
      { id: 'under', at: at(1, -0.24), mm: 45, mat: 'cast', name: 'Mantlet underside' },
      { id: 'back', at: at(2, 0.45), mm: 30, mat: 'cast', name: 'Gun rotor' },
    ]),
    ...boxPlates('togs', 'gun', [0, 0.5, 0.72], [0.74, 0.36, 0.72], [steel(25, 'Thermal imager door'), togs, togs, togs, togs, togs]),
    ...sidePanel('skirt_front', 1.76, [[3.72, 1.42], [3.72, 1.08], [3.42, 0.74], [0.7, 0.74], [0.7, 1.42]], { mm: 60, ke: 0.7, ce: 3, name: 'Left armoured skirt' }),
    ...sidePanel('skirt_rear', 1.75, [[0.7, 1.42], [0.7, 0.74], [-3.1, 0.74], [-3.35, 1.0], [-3.35, 1.42]], { mm: 10, name: 'Left skirt' }),
  ],
  weapons: [
    { id: 'main', name: '120 mm L30A1', kind: 'cannon', mount: 'gun', muzzles: [[0, 0, 5.75]], ammo: [{ shell: SHELLS.l27, count: 27 }, { shell: SHELLS.l31, count: 22 }], reloadS: 5, dispersionMrad: 0.2 },
    coax('7.62 mm chain gun', [0.22, 0.06, 1.2], 4200, 550),
    roofMg('7.62 mm roof MG', [0.6, 0.95, 0.4], 1200, SHELLS.mg762),
  ],
  massT: 64, powerHp: 1200, topKmh: 59, reverseKmh: 35, hullTraverseDegS: 36, neutralSteer: true,
  running: { gauge: 2.71, contactLength: 4.8, trackWidth: 0.65, wheelRadius: 0.4, wheelCount: 6, clearance: 0.5 },
  turret: { pivot: [0, 1.5, 0.3], traverseDegS: 34 },
  gun: { pivot: [0, 0.4, 0.92], elevMin: -10, elevMax: 20, elevDegS: 20, barrelLength: 5.75, barrelRadius: 0.085, stabilizer: 'full' },
  optics: { zooms: [3, 11.5], lrf: true, thermal: 1, commander: true }, smokeSalvos: 2, fpe: 2,
};
