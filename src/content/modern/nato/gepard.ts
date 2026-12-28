import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { mirror, plate, type PlateSpec } from '../../blueprint.ts';
import { at, bands, bothSides, carve, crew, mod, pair, punch, solid, tracks, turretRing } from '../build.ts';
import { SHELLS } from '../rounds.ts';

const steel = (mm: number, name?: string): PlateSpec => ({ mm, name });
const both = (id: string, v: V3[], spec: PlateSpec, inside: V3): ArmorPlate[] => bothSides(id, 'hull', v, spec, inside);
const hull = (() => {
  const mid: V3 = [0, 0.9, 0], up: V3 = [0, 1.3, 0], pod: V3 = [1.2, 1.3, 0], T = 1.04, mm = (n: number): PlateSpec => ({ mm: n });
  const wide = (w0: number, y0: number, z0: number, w1: number, y1: number, z1: number): V3[] => [[w0, y0, z0], [-w0, y0, z0], [-w1, y1, z1], [w1, y1, z1]];
  const cut = (id: string, v: V3[], specs: PlateSpec[], inside: V3) => both(id, v, mm(1), inside).filter((q) => q.id.endsWith('_l')).flatMap((q) => bands(q, 2, [1.5, -1.1], specs)).flatMap((q) => [q, mirror(q)]);
  let p: ArmorPlate[] = [
    plate('hull_ufp', 'hull', [[T, 1.0, 3.4], [-T, 1.0, 3.4], [-1.6, 1.14, 3.05], [-1.5, 1.52, 2.1], [1.5, 1.52, 2.1], [1.6, 1.14, 3.05]], steel(50, 'Upper front plate'), up),
    plate('hull_lfp', 'hull', wide(T, 0.44, 2.9, T, 1.0, 3.4), steel(45, 'Lower front plate'), mid),
    plate('hull_belly', 'hull', wide(T, 0.44, 2.9, T, 0.44, -3.05), steel(15, 'Belly'), mid),
    plate('hull_rear', 'hull', wide(1.339, 1.14, -3.773, 1.05, 1.52, -3.97), steel(25, 'Rear plate'), up),
    plate('hull_rear_low', 'hull', wide(T, 0.44, -3.05, T, 1.14, -3.773), steel(25, 'Lower rear plate'), mid),
    ...both('hull_corner', [[1.6, 1.14, -3.5], [1.5, 1.52, -3.5], [1.05, 1.52, -3.97], [1.339, 1.14, -3.773]], steel(25, 'Left rear corner'), up),
    ...both('hull_floor', [[T, 1.14, 3.05], [1.6, 1.14, 3.05], [1.6, 1.14, -3.5], [1.339, 1.14, -3.773], [T, 1.14, -3.773]], steel(15, 'Left sponson floor'), pod),
    ...cut('hull_lside', [[T, 0.44, 2.9], [T, 1.0, 3.4], [T, 1.14, 3.05], [T, 1.14, -3.773], [T, 0.44, -3.05]], [mm(35), mm(35), mm(25)].map((q) => ({ ...q, name: 'Left lower side' })), mid),
    ...cut('hull_side', [[1.6, 1.14, 3.05], [1.5, 1.52, 2.1], [1.5, 1.52, -3.5], [1.6, 1.14, -3.5]], [steel(35, 'Left side, driver'), steel(35, 'Left side, fighting compartment'), steel(25, 'Left side, engine')], up),
    ...bands(plate('hull_deck', 'hull', [[1.5, 1.52, 2.1], [-1.5, 1.52, 2.1], [-1.5, 1.52, -3.5], [-1.05, 1.52, -3.97], [1.05, 1.52, -3.97], [1.5, 1.52, -3.5]], { mm: 1, name: 'Hull roof' }, up), 2, [1.5, -1.1], [steel(20), steel(20), steel(12, 'Engine deck')]),
  ];
  p = punch(p, 'hull_deck', 0, 0.3, 0.98);
  return carve(p, 'hull_deck_0', 'hatch_driver', steel(15, "Driver's hatch"), { x: [-0.86, -0.24], z: [1.52, 2.06] });
})();
const turret = (() => {
  let p = solid('turret', 'turret', [0, 0.5, 0], [
    { id: 'front', at: [[0, 0.04, 1.18], [1, 0.04, 1.18], [0, 1.2, 0.95]], mm: 30, name: 'Turret front' },
    { id: 'cheek', sym: true, at: [[0.52, 0.04, 1.18], [0.86, 0.04, 0.96], [0.46, 1.2, 0.95]], mm: 30, name: 'Left front corner' },
    { id: 'corner', sym: true, at: [[0.86, 0.04, 0.96], [1.0, 0.04, 0.62], [0.8, 1.2, 0.76]], mm: 30, name: 'Left front corner' },
    { id: 'side', sym: true, at: [[1.0, 0.04, 0.62], [1.0, 0.04, -1.0], [0.92, 1.2, 0.62]], mm: 25, name: 'Left turret side' },
    { id: 'quarter', sym: true, at: [[1.0, 0.04, -1.88], [0.86, 0.04, -2.07], [0.92, 1.2, -1.88]], mm: 20, name: 'Left turret rear quarter' },
    { id: 'roof_front', at: [[0, 1.12, 0.97], [1, 1.12, 0.97], [0, 1.2, 0.42]], mm: 15, name: 'Turret roof, front slope' },
    { id: 'roof', at: at(1, 1.2), mm: 12, name: 'Turret roof' },
    { id: 'rear', at: at(2, -2.07), mm: 20, name: 'Turret rear' },
    { id: 'floor', at: at(1, 0.04), mm: 12, name: 'Turret underside' },
  ]);
  p = punch(p, 'turret_floor', 0, 0, 0.98);
  p = carve(p, 'turret_roof', 'hatch_commander', steel(10, "Commander's hatch"), { x: [-0.68, -0.08], z: [-0.55, 0.05] });
  return carve(p, 'turret_roof', 'hatch_gunner', steel(10, "Gunner's hatch"), { x: [0.08, 0.68], z: [-0.55, 0.05] });
})();
const arm = steel(18, 'Gun housing'), lid = steel(12, 'Gun housing'), shelf = steel(15, 'Turret fairing');
const guns = (['l', 'r'] as const).flatMap((s) => {
  const k = s === 'l' ? 1 : -1, by = (a: V3, b: V3, c: V3): [V3, V3, V3] => [a, b, c].map(([x, y, z]): V3 => [x * k, y, z]) as [V3, V3, V3];
  return [
    ...solid(`arm_${s}`, 'gun', [1.25 * k, 0, 0.1], [
      { id: 'out', at: at(0, 1.6 * k), ...arm }, { id: 'in', at: at(0, 1.0 * k), ...arm }, { id: 'nose', at: at(2, 1.24), ...arm }, { id: 'rear', at: at(2, -0.58), ...arm },
      { id: 'top', at: at(1, 0.31), ...lid }, { id: 'bottom', at: at(1, -0.3), ...lid },
      { id: 'top_out', at: by([1.6, 0.18, 0], [1.6, 0.18, 1], [1.36, 0.31, 0]), ...lid }, { id: 'low_out', at: by([1.6, -0.12, 0], [1.6, -0.12, 1], [1.3, -0.3, 0]), ...lid },
      { id: 'front_out', at: by([1.6, 0, 0.36], [1.6, 1, 0.36], [1.34, 0, 1.24]), ...arm }, { id: 'front_top', at: by([0, 0.31, 0.5], [1, 0.31, 0.5], [0, 0.12, 1.24]), ...arm },
      { id: 'front_low', at: by([0, -0.3, 0.36], [1, -0.3, 0.36], [0, -0.1, 1.24]), ...arm }, { id: 'rear_out', at: by([1.6, 0, -0.2], [1.6, 1, -0.2], [1.3, 0, -0.58]), ...arm },
    ]),
    ...solid(`fairing_${s}`, 'turret', [1.1 * k, 0.2, 0.5], [
      { id: 'out', at: at(0, 1.33 * k), ...shelf }, { id: 'in', at: at(0, 0.99 * k), ...shelf }, { id: 'top', at: at(1, 0.42), ...shelf }, { id: 'low', at: at(1, 0.03), ...shelf },
      { id: 'front', at: by([1.33, 0, 0.82], [1.33, 1, 0.82], [0.95, 0, 1.06]), ...shelf }, { id: 'back', at: by([0, 0.42, 0.05], [1, 0.42, 0.05], [0, 0.03, -0.36]), ...shelf },
    ]).filter((q) => !q.id.endsWith('_in')),
  ];
});

export const gepard: GroundDef = {
  kind: 'ground', id: 'gepard', era: 'modern', name: 'Gepard 1A2', short: 'Gepard', nation: 'Germany', cls: 'spaa', cost: 200,
  blurb: 'Radar-directed anti-aircraft tank with two 35 mm cannons and a pair of heat-seeking missiles.',
  tips: [
    'Fire short bursts and give the target plenty of lead. Proximity rounds do the rest.',
    'Save the missiles for aircraft that have just used their flares or are flying straight away from you.',
    'Frangible armour-piercing rounds shred light vehicles and the side of a careless tank.',
  ],
  dims: [3.27, 3.01, 7.37], paint: { base: 0x4c5640, camo: [0x272a27, 0x54402f], roughness: 0.76, metal: 0.08 },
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
    ...pair('breech', 'breech', '35 mm receiver', 'gun', [1.25, 0, 0.06], [0.28, 0.3, 0.9], 50),
    ...pair('barrel', 'barrel', '35 mm barrel', 'gun', [1.25, 0, 2.5], [0.14, 0.14, 2.4], 40, { shape: 'cylZ' }),
    ...pair('launcher', 'launcher', 'missile tube', 'gun', [1.12, 0.42, 0.0], [0.18, 0.18, 1.2], 20, { shape: 'cylZ' }),
    mod('traverse', 'traverse', 'Turret drive', 'turret', [0, 0.2, 0.72], [0.4, 0.24, 0.3], 40),
    mod('elevation', 'elevation', 'Elevation drive', 'turret', [0, 0.74, -0.82], [1.7, 0.16, 0.16], 40, { shape: 'cylX' }),
    mod('radar_track', 'radar', 'Tracking radar', 'turret', [0, 0.76, 1.4], [0.9, 0.85, 0.5], 35, { shape: 'cylZ' }),
    mod('radar_search', 'radar', 'Search radar', 'turret', [0, 2.25, -1.9], [2.0, 0.8, 0.45], 35),
    ...pair('optics', 'optics', 'periscope sight', 'turret', [0.44, 1.33, 0.36], [0.3, 0.26, 0.3], 25),
    ...tracks(2.7, 0.55, 0.98, 6.4),
  ],
  plates: [
    ...hull, ...turret,
    ...turretRing(0.98, 0, 0.04, 30),
    ...guns,
  ],
  weapons: [
    { id: 'main', name: 'Twin 35 mm KDA', kind: 'autocannon', mount: 'gun', muzzles: [[1.25, 0, 3.75], [-1.25, 0, 3.75]], ammo: [{ shell: SHELLS.vt35, count: 460 }, { shell: SHELLS.fapds35, count: 180 }], reloadS: 4.5, rpm: 1100, magazine: 48, dispersionMrad: 2 },
    { id: 'sam', name: 'FIM-92 launcher', kind: 'aam', mount: 'gun', muzzles: [[1.12, 0.42, 0.65], [-1.12, 0.42, 0.65]], ammo: [{ shell: SHELLS.stinger, count: 2 }], reloadS: 3, dispersionMrad: 1 },
  ],
  massT: 47.5, powerHp: 830, topKmh: 65, reverseKmh: 25, hullTraverseDegS: 38, neutralSteer: true,
  running: { gauge: 2.7, contactLength: 4.24, trackWidth: 0.55, wheelRadius: 0.33, wheelCount: 7, clearance: 0.44 },
  turret: { pivot: [0, 1.52, 0.3], traverseDegS: 56 },
  gun: { pivot: [0, 0.74, -0.82], elevMin: -5, elevMax: 85, elevDegS: 45, barrelLength: 3.75, barrelRadius: 0.045, stabilizer: 'full' },
  optics: { zooms: [1.5, 6], lrf: true, thermal: 1, commander: true }, smokeSalvos: 2, fpe: 1,
};
