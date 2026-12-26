import type { GroundDef } from '../../../core/types/vehicles.ts';
import { boxPlates, type PlateSpec } from '../../blueprint.ts';
import { at, carve, crew, hullShell, mod, pair, punch, solid, tracks, turretRing } from '../build.ts';
import { SHELLS } from '../rounds.ts';

const steel = (mm: number, name?: string): PlateSpec => ({ mm, name });
const hull = (() => {
  let p = hullShell({
    yb: 0.44, ys: 1.0, yd: 1.52, wt: 1.04, ws: 1.6, wd: 1.4,
    belly: [2.9, -3.05], nose: 3.46, glacis: 2.5, rear: [-3.32, -3.4],
    ufp: steel(50), lfp: steel(45), bellyMm: steel(15), floor: steel(15), rearUp: steel(25), rearLow: steel(25),
    stops: [1.5, -1.1],
    side: [steel(35, 'Left side, driver'), steel(35, 'Left side, fighting compartment'), steel(25, 'Left side, engine')],
    lower: [steel(35), steel(35), steel(25)],
    deck: [steel(20), steel(20), steel(12, 'Engine deck')],
  });
  p = punch(p, 'hull_deck', 0, 0.12, 0.98);
  return carve(p, 'hull_deck_0', 'hatch_driver', steel(15, "Driver's hatch"), { x: [-0.86, -0.24], z: [1.72, 2.34] });
})();
const turret = (() => {
  let p = solid('turret', 'turret', [0, 0.5, 0], [
    { id: 'front', at: [[0, 0.04, 1.34], [1, 0.04, 1.34], [0, 1.1, 0.98]], mm: 30, name: 'Turret front' },
    { id: 'corner', sym: true, at: [[0.62, 0.04, 1.34], [1.06, 0.04, 0.86], [0.62, 1.1, 0.98]], mm: 30, name: 'Left front corner' },
    { id: 'side', sym: true, at: [[1.06, 0.04, 0.86], [1.06, 0.04, -1.0], [0.98, 1.1, 0.86]], mm: 25, name: 'Left turret side' },
    { id: 'quarter', sym: true, at: [[1.06, 0.04, -1.0], [0.78, 0.04, -1.55], [0.98, 1.1, -1.0]], mm: 20, name: 'Left turret rear quarter' },
    { id: 'roof_front', at: [[0, 0.96, 1.03], [1, 0.96, 1.03], [0, 1.14, 0.5]], mm: 15, name: 'Turret roof, front slope' },
    { id: 'roof', at: at(1, 1.14), mm: 12, name: 'Turret roof' },
    { id: 'rear', at: [[0, 0.04, -1.55], [1, 0.04, -1.55], [0, 1.1, -1.42]], mm: 20, name: 'Turret rear' },
    { id: 'floor', at: at(1, 0.04), mm: 12, name: 'Turret underside' },
  ]);
  p = punch(p, 'turret_floor', 0, 0, 0.98);
  p = carve(p, 'turret_roof', 'hatch_commander', steel(10, "Commander's hatch"), { x: [-0.68, -0.08], z: [-0.5, 0.1] });
  return carve(p, 'turret_roof', 'hatch_gunner', steel(10, "Gunner's hatch"), { x: [0.08, 0.68], z: [-0.5, 0.1] });
})();
const arm = steel(18, 'Gun housing'), lid = steel(12, 'Gun housing');

export const gepard: GroundDef = {
  kind: 'ground', id: 'gepard', era: 'modern', name: 'Gepard 1A2', short: 'Gepard', nation: 'Germany', cls: 'spaa', cost: 200,
  blurb: 'Radar-directed anti-aircraft tank with two 35 mm cannons and a pair of heat-seeking missiles.',
  tips: [
    'Fire short bursts and give the target plenty of lead. Proximity rounds do the rest.',
    'Save the missiles for aircraft that have just used their flares or are flying straight away from you.',
    'Frangible armour-piercing rounds shred light vehicles and the side of a careless tank.',
  ],
  dims: [3.27, 3.01, 6.94], paint: { base: 0x4c5640, camo: [0x272a27, 0x54402f], roughness: 0.76, metal: 0.08 },
  crew: [
    crew('driver', 'Driver', 'hull', [-0.55, 0.96, 1.95], [0.52, 0.85, 0.85]),
    crew('gunner', 'Gunner', 'turret', [0.4, -0.05, -0.15], [0.5, 1.3, 0.6]),
    crew('commander', 'Commander', 'turret', [-0.4, 0, -0.18], [0.5, 1.35, 0.6]),
  ],
  modules: [
    mod('engine', 'engine', 'Multi-fuel diesel', 'hull', [0, 0.98, -1.95], [1.4, 0.8, 1.5], 100),
    mod('trans', 'transmission', 'Transmission', 'hull', [0, 0.86, -2.92], [1.6, 0.56, 0.32], 85),
    ...pair('fuel', 'fuel', 'fuel cell', 'hull', [0.86, 0.9, -1.9], [0.24, 0.6, 1.4], 50),
    mod('apu', 'radio', 'Auxiliary power unit', 'hull', [0.55, 0.92, 1.95], [0.6, 0.6, 0.9], 40),
    ...pair('ammo', 'ammo', '35 mm belt feed', 'turret', [0.62, -0.42, 0.1], [0.4, 0.6, 1.0], 45, { rounds: 320, order: 0 }),
    ...pair('breech', 'breech', '35 mm receiver', 'gun', [1.44, 0, 0.1], [0.28, 0.3, 1.1], 50),
    ...pair('barrel', 'barrel', '35 mm barrel', 'gun', [1.44, 0, 2.35], [0.14, 0.14, 2.7], 40, { shape: 'cylZ' }),
    ...pair('launcher', 'launcher', 'missile tube', 'gun', [1.44, 0.4, 0.25], [0.18, 0.18, 1.55], 20, { shape: 'cylZ' }),
    mod('traverse', 'traverse', 'Turret drive', 'turret', [0, 0.2, 0.72], [0.4, 0.24, 0.3], 40),
    mod('elevation', 'elevation', 'Elevation drive', 'turret', [0, 0.62, -0.1], [1.7, 0.16, 0.16], 40, { shape: 'cylX' }),
    mod('radar_track', 'radar', 'Tracking radar', 'turret', [0, 0.62, 1.5], [1.05, 1.05, 0.5], 35, { shape: 'cylZ' }),
    mod('radar_search', 'radar', 'Search radar', 'turret', [0, 1.98, -1.5], [2.0, 0.6, 0.4], 35),
    ...pair('optics', 'optics', 'periscope sight', 'turret', [0.4, 1.32, 0.34], [0.24, 0.34, 0.26], 25),
    ...tracks(2.7, 0.55, 0.98, 6.4),
  ],
  plates: [
    ...hull, ...turret,
    ...turretRing(0.98, 0, 0.04, 30),
    ...boxPlates('arm_l', 'gun', [1.44, 0, 0.16], [0.42, 0.5, 1.42], [arm, arm, arm, arm, lid, lid]),
    ...boxPlates('arm_r', 'gun', [-1.44, 0, 0.16], [0.42, 0.5, 1.42], [arm, arm, arm, arm, lid, lid]),
  ],
  weapons: [
    { id: 'main', name: 'Twin 35 mm KDA', kind: 'autocannon', mount: 'gun', muzzles: [[1.44, 0, 3.75], [-1.44, 0, 3.75]], ammo: [{ shell: SHELLS.vt35, count: 460 }, { shell: SHELLS.fapds35, count: 180 }], reloadS: 4.5, rpm: 1100, magazine: 48, dispersionMrad: 2 },
    { id: 'sam', name: 'FIM-92 launcher', kind: 'aam', mount: 'gun', muzzles: [[1.44, 0.4, 1.05], [-1.44, 0.4, 1.05]], ammo: [{ shell: SHELLS.stinger, count: 2 }], reloadS: 3, dispersionMrad: 1 },
  ],
  massT: 47.5, powerHp: 830, topKmh: 65, reverseKmh: 25, hullTraverseDegS: 38, neutralSteer: true,
  running: { gauge: 2.7, contactLength: 4.24, trackWidth: 0.55, wheelRadius: 0.33, wheelCount: 7, clearance: 0.44 },
  turret: { pivot: [0, 1.52, 0.12], traverseDegS: 56 },
  gun: { pivot: [0, 0.62, -0.1], elevMin: -5, elevMax: 85, elevDegS: 45, barrelLength: 3.75, barrelRadius: 0.045, stabilizer: 'full' },
  optics: { zooms: [1.5, 6], lrf: true, thermal: 1, commander: true }, smokeSalvos: 2, fpe: 1,
};
