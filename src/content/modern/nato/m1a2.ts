import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { boxPlates, plate, type PlateSpec } from '../../blueprint.ts';
import { at, bands, bothSides, carve, crew, housing, mod, pair, punch, sidePanel, solid, tracks, turretRing } from '../build.ts';
import { coax, roofMg, SHELLS } from '../rounds.ts';

const steel = (mm: number, name?: string): PlateSpec => ({ mm, name });
const LOW = 1.09, WIDE = 1.75;
export const M1 = { deck: 1.46, high: 1.7, step: [-1.35, -2.1], nose: [3.8, 1.1], glacis: 1.62, corner: -3.5, block: -3.97 } as const;
const STATIONS: [z: number, floor: number, deck: number][] = [[3.8, 1.1, 1.1], [1.62, 1.1, 1.46], [1.0, 1.1, 1.46], [-1.05, 1.1, 1.46], [-1.35, 1.1, 1.46], [-2.1, 1.28, 1.7], [-3.5, 1.28, 1.7]];
const hull = (() => {
  const low: V3 = [0, 0.8, 0], up: V3 = [0, 1.25, 0], pod: V3 = [1.4, 1.3, -3];
  const across = (id: string, w: number, [y0, z0]: [number, number], [y1, z1]: [number, number], spec: PlateSpec, inside: V3) => plate(id, 'hull', [[w, y0, z0], [-w, y0, z0], [-w, y1, z1], [w, y1, z1]], spec, inside);
  const zone = (z: number, crew: PlateSpec, fight: PlateSpec, engine: PlateSpec) => (z > 1 ? crew : z > -1.05 ? fight : engine), out: ArmorPlate[] = [];
  STATIONS.slice(1).forEach(([z1, f1, d1], i) => {
    const [z0, f0, d0] = STATIONS[i]!, m = (z0 + z1) / 2, level = d0 === d1;
    out.push(across(i ? `hull_deck_${i - 1}` : 'hull_ufp', WIDE, [d0, z0], [d1, z1], i ? { ...zone(m, steel(40), steel(40), steel(22)), name: m < -1.05 ? 'Engine deck' : 'Hull roof' } : steel(50, 'Upper front plate'), level ? up : [0, 1.2, m]));
    out.push(...bothSides(`hull_side_${i}`, 'hull', f0 === d0 ? [[WIDE, f0, z0], [WIDE, d1, z1], [WIDE, f1, z1]] : [[WIDE, f0, z0], [WIDE, d0, z0], [WIDE, d1, z1], [WIDE, f1, z1]], zone(m, steel(75, 'Left side, crew'), steel(65, 'Left side, fighting compartment'), steel(38, 'Left side, engine')), up));
    out.push(...bothSides(`hull_floor_${i}`, 'hull', [[LOW, f0, z0], [WIDE, f0, z0], [WIDE, f1, z1], [LOW, f1, z1]], steel(20, 'Left sponson floor'), [1.4, 1.36, m]));
    const belly = (z: number): number => (z > 2.9 ? 0.47 + (z - 2.9) * 0.7 : 0.47), foot: V3[] = z0 > 2.9 ? [[LOW, 0.47, 2.9]] : [];
    out.push(...bothSides(`hull_lside_${i}`, 'hull', [[LOW, f0, z0], ...(i ? [[LOW, belly(z0), z0] as V3] : foot), ...(z1 < -3.35 ? [[LOW, 0.47, -3.35], [LOW, 0.5861, z1]] as V3[] : [[LOW, 0.47, z1] as V3]), [LOW, f1, z1]], zone(m, steel(65), steel(60), steel(45)), low));
  });
  const rear = steel(32, 'Rear plate');
  return punch([
    ...out,
    across('hull_lfp', LOW, [0.47, 2.9], [1.1, 3.8], { mm: 390, mat: 'composite', ke: 0.92, ce: 1.55, name: 'Lower front plate' }, low),
    across('hull_belly', LOW, [0.47, 2.9], [0.47, -3.35], steel(25, 'Belly'), low),
    across('hull_rear_low', LOW, [0.47, -3.35], [0.95, M1.block], steel(40, 'Lower rear plate'), low),
    across('hull_rear', LOW, [0.95, M1.block], [1.33, M1.block], { ...rear, name: 'Exhaust grille' }, up),
    across('hull_rear_top', LOW, [1.33, M1.block], [1.7, -3.72], rear, up),
    across('hull_deck_tail', LOW, [1.7, -3.5], [1.7, -3.72], steel(22, 'Engine deck'), up),
    ...bothSides('hull_rear_side', 'hull', [[LOW, 0.5861, -3.5], [LOW, 1.7, -3.5], [LOW, 1.7, -3.72], [LOW, 1.33, M1.block], [LOW, 0.95, M1.block]], steel(38, 'Left side, engine'), low),
    ...bothSides('hull_corner', 'hull', [[LOW, 1.28, -3.5], [WIDE, 1.28, -3.5], [WIDE, 1.7, -3.5], [LOW, 1.7, -3.5]], { ...rear, name: 'Left rear corner' }, pod),
  ], 'hull_deck', 0, 0.32, 1.08);
})();
const SLOT = 0.32, BACK = 1.38;
const turret = (() => {
  let p = solid('turret', 'turret', [0, 0.5, 0], [
    { id: 'cheek', sym: true, at: [[0.3, 0.18, 1.87], [1.56, 0.195, 1.18], [0.32, 0.735, 1.725]], mm: 700, mat: 'composite', ke: 1.02, ce: 1.6, name: 'Left turret cheek' },
    { id: 'lip', sym: true, at: [[0.3, 0.18, 1.87], [1.56, 0.195, 1.18], [0.3, 0.06, 1.63]], mm: 60, name: 'Left cheek underside' },
    { id: 'side', sym: true, at: [[1.56, 0.195, 1.18], [1.245, 0.735, 1.18], [1.52, 0.195, -1.18]], mm: 230, mat: 'composite', ke: 1, ce: 1.7, name: 'Left turret side' },
    { id: 'skid', sym: true, at: [[1.56, 0.195, 1.18], [1.52, 0.195, -1.18], [1.3, 0.06, 1.18]], mm: 60, name: 'Left side underside' },
    { id: 'roof_front', sym: true, at: [[0.32, 0.735, 1.725], [1.245, 0.735, 1.218], [0.8, 0.9, 0.43]], mm: 45, name: 'Turret roof, front slope' },
    { id: 'roof', at: [[0, 0.9, 0.42], [1, 0.9, 0.42], [0, 0.88, -2.62]], mm: 32, name: 'Turret roof' },
    { id: 'rear', at: [[0, 0.34, -2.62], [1, 0.34, -2.62], [0, 0.88, -2.6]], mm: 40, name: 'Bustle rear plate' },
    { id: 'floor', at: at(1, 0.06), mm: 18, name: 'Turret underside' },
    { id: 'floor_rear', at: [[0, 0.06, -1.1], [1, 0.06, -1.1], [0, 0.34, -2.62]], mm: 18, name: 'Bustle underside' },
  ]);
  p = punch(p, 'turret_floor', 0, 0, 1.08);
  p = p.flatMap((q) => (q.id.startsWith('turret_side') ? bands(q, 2, [-1.18], [
    { mm: 230, mat: 'composite', ke: 1, ce: 1.7 }, { mm: 75, mat: 'rha', name: q.name.replace('side', 'bustle side') }]) : [q]));
  p = p.flatMap((q) => (q.id === 'turret_roof' ? bands(q, 2, [-1.18], [steel(32), steel(14, 'Blow-off panels')]) : [q]));
  p = carve(p, 'turret_roof_0', 'hatch_commander', steel(25, "Commander's hatch"), { x: [-0.82, -0.18], z: [-1.02, -0.42] });
  p = carve(p, 'turret_roof_0', 'hatch_loader', steel(22, "Loader's hatch"), { x: [0.24, 0.8], z: [-1.0, -0.44] });
  p = carve(p, 'turret_', '@slot', { mm: 1 }, { x: [-SLOT, SLOT], z: [BACK, 4] }).filter((q) => !q.id.startsWith('@slot'));
  const eaves = 0.735 + 0.16 * (1.725 - BACK), ridge = 0.735 + 0.16 * (1.9004 - BACK);
  return [...p,
    plate('turret_front', 'turret', [[-SLOT, 0.06, BACK], [SLOT, 0.06, BACK], [SLOT, eaves, BACK], [0, ridge, BACK], [-SLOT, eaves, BACK]], steel(60, 'Gun shield mount'), [0, 0.4, 0]),
    ...bothSides('turret_slot', 'turret', [[SLOT, 0.06, BACK], [SLOT, 0.06, 1.619], [SLOT, 0.1802, 1.859], [SLOT, 0.735, 1.725], [SLOT, eaves, BACK]], steel(60, 'Left wall of the gun slot'), [1, 0.4, 1.2]),
  ];
})();
const bulkhead = boxPlates('blast_doors', 'turret', [0, 0.49, -1.21], [2.3, 0.72, 0.06], [{ mm: 25, name: 'Blast doors', hidden: true }, null, null, null, null, null]);

export const SKIRTS: [number, number][][] = [
  [[3.55, 1.31], [3.86, 1.25], [3.64, 0.64], [1.78, 0.62], [1.78, 1.31]],
  [[1.765, 1.31], [1.765, 0.62], [0.77, 0.62], [0.77, 1.31]],
  [[0.755, 1.31], [0.755, 0.62], [-0.52, 0.62], [-0.52, 1.31]],
  [[-0.535, 1.31], [-0.535, 0.62], [-1.3, 0.62], [-1.3, 1.31]],
  [[-1.315, 1.31], [-1.315, 0.62], [-2.42, 0.62], [-2.42, 1.3]],
  [[-2.435, 1.3], [-2.435, 1.12], [-3.48, 1.12], [-3.48, 1.29]],
];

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
    mod('trans', 'transmission', 'Transmission', 'hull', [0, 0.92, -3.22], [1.7, 0.6, 0.45], 100),
    ...pair('fuel_front', 'fuel', 'front fuel cell', 'hull', [0.74, 0.86, 2.1], [0.6, 0.56, 1.2], 60),
    ...pair('fuel_rear', 'fuel', 'rear fuel cell', 'hull', [1.42, 1.49, -2.77], [0.5, 0.34, 1.3], 50),
    mod('ammo_ready', 'ammo', 'Ready rack, bustle left', 'turret', [0.57, 0.6, -1.92], [1.05, 0.5, 1.2], 50, { rounds: 18, order: 2, blowout: true }),
    mod('ammo_semi', 'ammo', 'Semi-ready rack, bustle right', 'turret', [-0.57, 0.6, -1.92], [1.05, 0.5, 1.2], 50, { rounds: 18, order: 1, blowout: true }),
    mod('ammo_hull', 'ammo', 'Hull ammunition box', 'hull', [0.55, 0.82, -1.12], [0.7, 0.5, 0.35], 50, { rounds: 6, order: 0, blowout: true }),
    mod('breech', 'breech', '120 mm breech', 'gun', [0, 0, -0.35], [0.42, 0.44, 1.1], 80),
    mod('barrel', 'barrel', 'M256 barrel', 'gun', [0, 0, 2.85], [0.24, 0.24, 3.7], 60, { shape: 'cylZ' }),
    mod('traverse', 'traverse', 'Turret drive', 'turret', [0.8, 0.26, 0.8], [0.28, 0.28, 0.3], 50),
    mod('elevation', 'elevation', 'Elevation drive', 'turret', [0.33, 0.24, 1.05], [0.2, 0.28, 0.3], 50),
    mod('optics', 'optics', "Gunner's primary sight", 'turret', [-0.66, 0.98, 0.66], [0.36, 0.24, 0.3], 30),
    mod('optics_cmd', 'optics', 'Independent thermal viewer', 'turret', [0.73, 1.12, 0.03], [0.5, 0.42, 0.5], 30, { shape: 'cylY' }),
    mod('radio', 'radio', 'Radio set', 'turret', [1.02, 0.4, -0.75], [0.35, 0.4, 0.45], 30),
    ...tracks(2.85, 0.635, 1.0, 7.0),
  ],
  plates: [
    ...hull, ...turret, ...bulkhead,
    ...turretRing(1.08, 0, 0.06, 85),
    ...solid('mantlet', 'gun', [0, 0, 0.35], [
      { id: 'front', at: [[0, -0.27, 0.62], [1, -0.27, 0.62], [0, 0.24, 0.5]], mm: 380, mat: 'composite', ke: 0.9, ce: 1.4, name: 'Gun mantlet' },
      { id: 'side', sym: true, at: at(0, 0.3), mm: 120, mat: 'cast', name: 'Left mantlet side' },
      { id: 'top', at: at(1, 0.24), mm: 50, mat: 'cast', name: 'Mantlet top' },
      { id: 'under', at: at(1, -0.27), mm: 50, mat: 'cast', name: 'Mantlet underside' },
      { id: 'back', at: at(2, 0.18), mm: 30, mat: 'cast', name: 'Gun rotor' },
    ]),
    ...housing('sight', [-0.94, -0.38], [0.43, 0.94], 1.07, [[-0.32, 0.735, 1.725], [-1.245, 0.735, 1.218], [-0.8, 0.9, 0.43]], steel(20, 'Sight housing')),
    ...SKIRTS.flatMap((zy, i) => sidePanel(`skirt_${i}`, 1.81, zy, i < 2 ? { mm: 60, ke: 0.7, ce: 2.6, name: 'Left ballistic skirt' } : { mm: 10, name: 'Left skirt' })),
  ],
  weapons: [
    { id: 'main', name: '120 mm M256', kind: 'cannon', mount: 'gun', muzzles: [[0, 0, 4.75]], ammo: [{ shell: SHELLS.m829, count: 24 }, { shell: SHELLS.m830, count: 18 }], reloadS: 5.6, dispersionMrad: 0.2 },
    coax('7.62 mm M240', [-0.24, 0.17, 1.02], 4400),
    roofMg('12.7 mm M2', [-0.5, 1.33, 1.04], 900),
  ],
  massT: 63.5, powerHp: 1500, topKmh: 67, reverseKmh: 38, hullTraverseDegS: 42, neutralSteer: true,
  running: { gauge: 2.85, contactLength: 4.6, trackWidth: 0.635, wheelRadius: 0.318, wheelCount: 7, clearance: 0.47 },
  turret: { pivot: [0, 1.46, 0.32], traverseDegS: 40 },
  gun: { pivot: [0, 0.42, 1.1], elevMin: -10, elevMax: 20, elevDegS: 25, barrelLength: 4.75, barrelRadius: 0.08, stabilizer: 'full' },
  optics: { zooms: [3, 10], lrf: true, thermal: 2, commander: true }, smokeSalvos: 2, fpe: 2,
};
