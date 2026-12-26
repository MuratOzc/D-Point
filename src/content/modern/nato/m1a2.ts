import type { GroundDef } from '../../../core/types/vehicles.ts';
import { boxPlates, type PlateSpec } from '../../blueprint.ts';
import { at, bands, carve, crew, housing, hullShell, mod, pair, punch, sidePanel, solid, tracks, turretRing } from '../build.ts';
import { coax, roofMg, SHELLS } from '../rounds.ts';

const steel = (mm: number, name?: string): PlateSpec => ({ mm, name });
const hull = (() => {
  let p = hullShell({
    yb: 0.47, ys: 1.1, yd: 1.46, wt: 1.09, ws: 1.72, wd: 1.72,
    belly: [2.82, -3.42], nose: 3.72, glacis: 1.62, rear: [-3.8, -3.86],
    ufp: steel(50), lfp: { mm: 390, mat: 'composite', ke: 0.92, ce: 1.55 }, bellyMm: steel(25), floor: steel(20), rearUp: steel(32), rearLow: steel(40),
    stops: [1.0, -1.05],
    side: [steel(75, 'Left side, crew'), steel(65, 'Left side, fighting compartment'), steel(38, 'Left side, engine')],
    lower: [steel(65), steel(60), steel(45)],
    deck: [steel(40), steel(40), steel(22, 'Engine deck')],
  });
  p = punch(p, 'hull_deck', 0, 0.32, 1.08);
  return carve(p, 'hull_ufp', 'hatch_driver', steel(28, "Driver's hatch"), { x: [-0.36, 0.36], z: [1.72, 2.2] });
})();
const turret = (() => {
  let p = solid('turret', 'turret', [0, 0.4, 0], [
    { id: 'front', at: [[0, 0.05, 1.86], [1, 0.05, 1.86], [0, 0.62, 1.74]], mm: 60, name: 'Gun shield mount' },
    { id: 'cheek', sym: true, at: [[0.42, 0.05, 1.86], [1.66, 0.05, 1.2], [0.42, 0.62, 1.74]], mm: 700, mat: 'composite', ke: 1.02, ce: 1.6, name: 'Left turret cheek' },
    { id: 'side', sym: true, at: [[1.66, 0.05, 1.2], [1.53, 0.05, -2.66], [1.53, 0.86, 1.2]], mm: 230, mat: 'composite', ke: 1, ce: 1.7, name: 'Left turret side' },
    { id: 'roof_front', at: [[0, 0.62, 1.74], [1, 0.62, 1.74], [0, 0.9, 0.42]], mm: 45, name: 'Turret roof, front slope' },
    { id: 'roof', at: [[0, 0.9, 0.42], [1, 0.9, 0.42], [0, 0.87, -2.66]], mm: 32, name: 'Turret roof' },
    { id: 'rear', at: [[0, 0.05, -2.66], [1, 0.05, -2.66], [0, 0.87, -2.62]], mm: 40, name: 'Bustle rear plate' },
    { id: 'floor', at: at(1, 0.05), mm: 18, name: 'Turret underside' },
  ]);
  p = punch(p, 'turret_floor', 0, 0, 1.08);
  p = p.flatMap((q) => (q.id.startsWith('turret_side') ? bands(q, 2, [-1.18], [
    { mm: 230, mat: 'composite', ke: 1, ce: 1.7 }, { mm: 75, mat: 'rha', name: q.name.replace('side', 'bustle side') }]) : [q]));
  p = p.flatMap((q) => (q.id === 'turret_roof' ? bands(q, 2, [-1.18], [steel(32), steel(14, 'Blow-off panels')]) : [q]));
  p = carve(p, 'turret_roof_0', 'hatch_commander', steel(25, "Commander's hatch"), { x: [-0.86, -0.22], z: [-0.78, -0.12] });
  return carve(p, 'turret_roof_0', 'hatch_loader', steel(22, "Loader's hatch"), { x: [0.24, 0.82], z: [-0.74, -0.16] });
})();
const bulkhead = boxPlates('blast_doors', 'turret', [0, 0.46, -1.21], [2.86, 0.78, 0.06], [{ mm: 25, name: 'Blast doors', hidden: true }, null, null, null, null, null]);

export const m1a2: GroundDef = {
  kind: 'ground', id: 'm1a2', era: 'modern', name: 'M1A2 Abrams', short: 'M1A2', nation: 'USA', cls: 'mbt', cost: 300,
  blurb: 'Turbine-driven main battle tank with very thick turret cheeks and its ammunition sealed behind blast doors in the bustle.',
  tips: [
    'Keep only the turret above the ridge. The cheeks shrug off almost anything, the hull front does not.',
    'A bustle hit costs you the shells but not the crew. Pull back, put the fire out and resupply.',
    'It backs up as fast as many tanks drive forward. Shoot, reverse, move.',
  ],
  dims: [3.66, 2.44, 7.92], paint: { base: 0x5d6247, camo: [0x2b2c28, 0x5e4a35], roughness: 0.78, metal: 0.08 },
  crew: [
    crew('driver', 'Driver', 'hull', [0, 0.88, 2.15], [0.55, 0.6, 1.2]),
    crew('gunner', 'Gunner', 'turret', [-0.52, -0.15, 0.36], [0.5, 1.05, 0.6]),
    crew('commander', 'Commander', 'turret', [-0.54, 0.02, -0.45], [0.5, 1.25, 0.55]),
    crew('loader', 'Loader', 'turret', [0.54, -0.05, -0.1], [0.5, 1.35, 0.55]),
  ],
  modules: [
    mod('engine', 'engine', 'Gas turbine', 'hull', [0, 0.96, -2.2], [1.5, 0.82, 1.7], 120),
    mod('trans', 'transmission', 'Transmission', 'hull', [0, 0.92, -3.27], [1.7, 0.6, 0.45], 100),
    ...pair('fuel_front', 'fuel', 'front fuel cell', 'hull', [0.74, 0.86, 2.1], [0.6, 0.56, 1.2], 60),
    ...pair('fuel_rear', 'fuel', 'rear fuel cell', 'hull', [1.4, 1.28, -2.3], [0.5, 0.28, 1.9], 50),
    mod('ammo_ready', 'ammo', 'Ready rack, bustle left', 'turret', [0.66, 0.46, -1.92], [1.15, 0.64, 1.2], 50, { rounds: 18, order: 2, blowout: true }),
    mod('ammo_semi', 'ammo', 'Semi-ready rack, bustle right', 'turret', [-0.66, 0.46, -1.92], [1.15, 0.64, 1.2], 50, { rounds: 18, order: 1, blowout: true }),
    mod('ammo_hull', 'ammo', 'Hull ammunition box', 'hull', [0.55, 0.82, -1.12], [0.7, 0.5, 0.35], 50, { rounds: 6, order: 0, blowout: true }),
    mod('breech', 'breech', '120 mm breech', 'gun', [0, 0, -0.35], [0.42, 0.44, 1.1], 80),
    mod('barrel', 'barrel', 'M256 barrel', 'gun', [0, 0, 2.7], [0.24, 0.24, 3.3], 60, { shape: 'cylZ' }),
    mod('traverse', 'traverse', 'Turret drive', 'turret', [0.8, 0.22, 0.8], [0.28, 0.28, 0.3], 50),
    mod('elevation', 'elevation', 'Elevation drive', 'turret', [0.33, 0.22, 1.05], [0.2, 0.28, 0.3], 50),
    mod('optics', 'optics', "Gunner's primary sight", 'turret', [-0.66, 0.98, 0.66], [0.36, 0.24, 0.3], 30),
    mod('optics_cmd', 'optics', 'Independent thermal viewer', 'turret', [0.7, 1.13, 0.42], [0.3, 0.42, 0.3], 30, { shape: 'cylY' }),
    mod('radio', 'radio', 'Radio set', 'turret', [1.12, 0.42, -0.75], [0.35, 0.4, 0.45], 30),
    ...tracks(2.85, 0.635, 1.0, 7.0),
  ],
  plates: [
    ...hull, ...turret, ...bulkhead,
    ...turretRing(1.08, 0, 0.05, 85),
    ...solid('mantlet', 'gun', [0, 0, 0.6], [
      { id: 'front', at: [[0, -0.3, 0.92], [1, -0.3, 0.92], [0, 0.22, 0.8]], mm: 380, mat: 'composite', ke: 0.9, ce: 1.4, name: 'Gun mantlet' },
      { id: 'side', sym: true, at: at(0, 0.41), mm: 120, mat: 'cast', name: 'Left mantlet side' },
      { id: 'top', at: [[0, 0.24, 0.8], [1, 0.24, 0.8], [0, 0.3, 0.4]], mm: 50, mat: 'cast', name: 'Mantlet top' },
      { id: 'under', at: at(1, -0.33), mm: 50, mat: 'cast', name: 'Mantlet underside' },
      { id: 'back', at: at(2, 0.42), mm: 30, mat: 'cast', name: 'Gun rotor' },
    ]),
    ...housing('sight', [-0.94, -0.38], [0.43, 0.94], 1.12, [[0, 0.62, 1.74], [1, 0.62, 1.74], [0, 0.9, 0.42]], steel(20, 'Sight housing')),
    ...sidePanel('skirt_front', 1.8, [[3.62, 1.4], [3.62, 1.06], [3.32, 0.72], [1.22, 0.72], [1.22, 1.4]], { mm: 60, ke: 0.7, ce: 2.6, name: 'Left ballistic skirt' }),
    ...sidePanel('skirt_rear', 1.8, [[1.22, 1.4], [1.22, 0.72], [-2.72, 0.72], [-2.98, 1.0], [-2.98, 1.4]], { mm: 10, name: 'Left skirt' }),
  ],
  weapons: [
    { id: 'main', name: '120 mm M256', kind: 'cannon', mount: 'gun', muzzles: [[0, 0, 4.4]], ammo: [{ shell: SHELLS.m829, count: 24 }, { shell: SHELLS.m830, count: 18 }], reloadS: 5.6, dispersionMrad: 0.2 },
    coax('7.62 mm M240', [-0.3, 0.02, 1.0], 4400),
    roofMg('12.7 mm M2', [-0.5, 0.92, 0.55], 900),
  ],
  massT: 63.5, powerHp: 1500, topKmh: 67, reverseKmh: 38, hullTraverseDegS: 42, neutralSteer: true,
  running: { gauge: 2.85, contactLength: 4.6, trackWidth: 0.635, wheelRadius: 0.318, wheelCount: 7, clearance: 0.47 },
  turret: { pivot: [0, 1.46, 0.32], traverseDegS: 40 },
  gun: { pivot: [0, 0.38, 1.1], elevMin: -10, elevMax: 20, elevDegS: 25, barrelLength: 4.4, barrelRadius: 0.08, stabilizer: 'full' },
  optics: { zooms: [3, 10], lrf: true, thermal: 2, commander: true }, smokeSalvos: 2, fpe: 2,
};
