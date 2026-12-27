import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { boxPlates, type PlateSpec } from '../../blueprint.ts';
import { at, bands, bothSides, carve, crew, housing, hullShell, mod, pair, punch, sidePanel, solid, tracks, turretRing } from '../build.ts';
import { coax, roofMg, SHELLS } from '../rounds.ts';

const steel = (mm: number, name?: string): PlateSpec => ({ mm, name });
const hull = (() => {
  let p = hullShell({
    yb: 0.5, ys: 1.12, yd: 1.58, wt: 1.06, ws: 1.82, wd: 1.82,
    belly: [2.82, -3.2], nose: 3.55, glacis: 1.6, rear: [-3.62, -3.7],
    ufp: { mm: 85, mat: 'composite', ke: 1.05, ce: 1.4 }, lfp: { mm: 410, mat: 'composite', ke: 0.95, ce: 1.5 },
    bellyMm: steel(35, 'Mine-protected belly'), floor: steel(20), rearUp: steel(30), rearLow: steel(30),
    stops: [1.0, -1.1],
    side: [steel(75, 'Left side, crew'), steel(65, 'Left side, fighting compartment'), steel(40, 'Left side, engine')],
    lower: [steel(65), steel(60), steel(40)],
    deck: [steel(40), steel(35), steel(20, 'Engine deck')],
  });
  p = punch(p, 'hull_deck', 0, 0.2, 1.06);
  return carve(p, 'hull_ufp', 'hatch_driver', steel(30, "Driver's hatch"), { x: [-0.36, 0.36], z: [2.12, 2.62] });
})();
const roofFront: [V3, V3, V3] = [[0, 0.8, 1.3], [1, 0.8, 1.3], [0, 0.92, 0.1]];
const turret = (() => {
  let p = solid('turret', 'turret', [0, 0.4, 0], [
    { id: 'front', at: at(2, 1.3), mm: 625, mat: 'composite', ke: 1.02, ce: 1.6, name: 'Turret front' },
    { id: 'corner', sym: true, at: [[0.95, 0, 1.3], [0.95, 1, 1.3], [1.5, 0, 0.65]], mm: 500, mat: 'composite', ke: 1, ce: 1.55, name: 'Left front corner' },
    { id: 'side', sym: true, at: [[1.5, 0, 0], [1.5, 0, 1], [1.46, 0.92, 0]], mm: 225, mat: 'composite', ke: 1, ce: 1.6, name: 'Left turret side' },
    { id: 'roof_front', at: roofFront, mm: 45, name: 'Turret roof, front slope' },
    { id: 'roof', at: at(1, 0.92), mm: 35, name: 'Turret roof' },
    { id: 'rear', at: [[0, 0.05, -2.62], [1, 0.05, -2.62], [0, 0.92, -2.7]], mm: 40, name: 'Bustle rear plate' },
    { id: 'floor', at: at(1, 0.05), mm: 18, name: 'Turret underside' },
  ]);
  p = punch(p, 'turret_floor', 0, 0, 1.06);
  p = p.flatMap((q) => (q.id.startsWith('turret_side') ? bands(q, 2, [-1.25], [
    { mm: 225, mat: 'composite', ke: 1, ce: 1.6 }, { mm: 70, mat: 'rha', name: q.name.replace('side', 'bustle side') }]) : [q]));
  p = p.flatMap((q) => (q.id === 'turret_roof' ? bands(q, 2, [-1.25], [steel(35), steel(25, 'Bustle roof')]) : [q]));
  p = carve(p, 'turret_front', 'gun_port', steel(60, 'Gun port'), { x: [-0.42, 0.42] });
  p = carve(p, 'turret_roof_1', 'blowoff_l', steel(12, 'Left blow-off panel'), { x: [0.1, 1.1], z: [-2.45, -1.45] });
  p = carve(p, 'turret_roof_1', 'blowoff_r', steel(12, 'Right blow-off panel'), { x: [-1.1, -0.1], z: [-2.45, -1.45] });
  p = carve(p, 'turret_roof_0', 'hatch_commander', steel(25, "Commander's hatch"), { x: [-0.94, -0.34], z: [-0.68, -0.08] });
  return carve(p, 'turret_roof_0', 'hatch_loader', steel(22, "Loader's hatch"), { x: [0.32, 0.92], z: [-0.66, -0.06] });
})();
const cheek = ((): ArmorPlate[] => {
  const low: V3[] = [[0.44, 0.07, 1.62], [1.14, 0.07, 1.44], [1.62, 0.07, 0.76], [1.62, 0.07, -0.6]];
  const ridge: V3[] = [[0.44, 0.25, 1.9], [1.26, 0.25, 1.68], [1.8, 0.25, 0.86], [1.8, 0.25, -0.6]];
  const brow: V3[] = [[0.44, 0.66, 1.72], [1.17, 0.66, 1.52], [1.66, 0.72, 0.8], [1.64, 0.76, -0.6]];
  const top: V3[] = [[0.44, 0.805, 1.29], [0.94, 0.805, 1.29], [1.455, 0.87, 0.66], [1.455, 0.925, -0.6]];
  const under: V3[] = [[0.44, 0.07, 1.29], [0.94, 0.07, 1.29], [1.49, 0.07, 0.66], [1.49, 0.07, -0.6]];
  const rows: [string, V3[], V3[], PlateSpec][] = [
    ['face', ridge, brow, { mm: 50 }], ['brow', brow, top, { mm: 35 }], ['chin', low, ridge, { mm: 40 }], ['under', low, under, { mm: 12, ke: 1 }],
  ];
  const bays = [['front', 'Left cheek module'], ['corner', 'Left cheek corner module'], ['side', 'Left side module']] as const;
  const spaced: Omit<PlateSpec, 'mm'> = { mat: 'spaced', ke: 1.6, ce: 3.2 };
  const inside: V3 = [1.2, 0.42, 0.7];
  return [
    ...rows.flatMap(([row, a, b, spec]) => bays.flatMap(([bay, name], i) => {
      const s: PlateSpec = { ...spaced, ...(bay === 'side' && row !== 'under' ? { ke: 1, ce: 2.8 } : {}), ...spec, name };
      return [
        ...bothSides(`cheek_${row}_${bay}_a`, 'turret', [a[i], a[i + 1], b[i + 1]], s, inside),
        ...bothSides(`cheek_${row}_${bay}_b`, 'turret', [a[i], b[i + 1], b[i]], s, inside),
      ];
    })),
    ...[0, 3].flatMap((i) => bothSides(`cheek_${i ? 'back' : 'inner'}`, 'turret', [low[i], ridge[i], brow[i], top[i], under[i]], { ...spaced, mm: 20, ke: 1, name: 'Left cheek module end' }, inside)),
  ];
})();
const slat: PlateSpec = { mm: 5, ke: 0.3, ce: 40, name: 'Left slat screen' };

export const altay: GroundDef = {
  kind: 'ground', id: 'altay', era: 'modern', name: 'Altay T1', short: 'Altay', nation: 'Turkey', cls: 'mbt', cost: 280,
  blurb: 'Turkish main battle tank with blunt modular cheeks, a long L/55 gun and a remote weapon station on the roof.',
  tips: [
    'Shells in the bustle burn out through the roof. The hull rack does not, so carry 16 rounds or fewer when you can.',
    'The slat screens at the back stop rockets and missiles, not armour-piercing shot. Keep the front turned to tanks.',
    'The heavy machine gun on the roof opens light vehicles and saves the main gun for tanks.',
  ],
  dims: [3.9, 2.6, 7.3], paint: { base: 0x59634a, camo: [0x34383a, 0x79503c], roughness: 0.78, metal: 0.07 },
  crew: [
    crew('driver', 'Driver', 'hull', [0, 0.88, 2.15], [0.55, 0.62, 1.15]),
    crew('gunner', 'Gunner', 'turret', [-0.52, -0.2, 0.4], [0.5, 1.1, 0.6]),
    crew('commander', 'Commander', 'turret', [-0.62, 0.0, -0.4], [0.5, 1.35, 0.55]),
    crew('loader', 'Loader', 'turret', [0.58, -0.1, -0.2], [0.5, 1.45, 0.55]),
  ],
  modules: [
    mod('engine', 'engine', 'DV27K V12 diesel', 'hull', [0, 1.0, -2.05], [1.5, 0.88, 1.7], 120),
    mod('trans', 'transmission', 'Transmission', 'hull', [0, 0.98, -3.08], [1.7, 0.56, 0.4], 100),
    mod('radiator', 'radiator', 'Radiators', 'hull', [0, 1.45, -3.2], [2.4, 0.18, 0.6], 50),
    ...pair('fuel', 'fuel', 'sponson fuel cell', 'hull', [1.4, 1.34, -2.1], [0.55, 0.36, 1.9], 60),
    mod('ammo_ready', 'ammo', 'Ready rack, bustle', 'turret', [0, 0.46, -1.95], [2.3, 0.66, 1.1], 50, { rounds: 16, order: 1, blowout: true }),
    mod('ammo_hull', 'ammo', 'Hull rack', 'hull', [0.7, 0.86, 1.85], [0.6, 0.56, 1.1], 45, { rounds: 24, order: 0 }),
    mod('breech', 'breech', '120 mm breech', 'gun', [0, 0, -0.35], [0.42, 0.44, 1.1], 80),
    mod('barrel', 'barrel', 'MKE L/55 barrel', 'gun', [0, 0, 3.3], [0.24, 0.24, 4.4], 60, { shape: 'cylZ' }),
    mod('traverse', 'traverse', 'Turret drive', 'turret', [0.84, 0.22, 0.6], [0.28, 0.28, 0.3], 50),
    mod('elevation', 'elevation', 'Elevation drive', 'turret', [0.33, 0.22, 0.9], [0.2, 0.28, 0.3], 50),
    mod('optics', 'optics', "Gunner's main sight", 'turret', [-0.68, 1.0, 0.62], [0.42, 0.26, 0.4], 30),
    mod('optics_cmd', 'optics', 'Panoramic sight', 'turret', [0.74, 1.18, 0.36], [0.34, 0.5, 0.34], 30),
    mod('radio', 'radio', 'Radio and electronics', 'turret', [1.16, 0.42, -0.85], [0.35, 0.42, 0.5], 30),
    ...tracks(2.8, 0.635, 1.07, 6.75, -0.02),
  ],
  plates: [
    ...hull, ...turret, ...cheek,
    ...turretRing(1.06, 0, 0.05, 85),
    ...boxPlates('blast_door', 'turret', [0, 0.47, -1.3], [2.86, 0.82, 0.06], [{ mm: 25, name: 'Blast door', hidden: true }, null, null, null, null, null]),
    ...solid('mantlet', 'gun', [0, 0, 0.6], [
      { id: 'front', at: [[0, -0.3, 0.98], [1, -0.3, 0.98], [0, 0.3, 0.8]], mm: 420, mat: 'composite', ke: 0.95, ce: 1.4, name: 'Gun mantlet' },
      { id: 'side', sym: true, at: at(0, 0.4), mm: 110, mat: 'cast', name: 'Left mantlet side' },
      { id: 'top', at: at(1, 0.34), mm: 45, mat: 'cast', name: 'Mantlet top' },
      { id: 'under', at: at(1, -0.33), mm: 45, mat: 'cast', name: 'Mantlet underside' },
      { id: 'back', at: at(2, 0.36), mm: 30, mat: 'cast', name: 'Gun rotor' },
    ]),
    ...housing('sight', [-0.99, -0.37], [0.29, 0.91], 1.15, roofFront, steel(20, 'Sight housing')),
    ...sidePanel('skirt', 1.9, [[3.5, 1.1], [1.6, 1.54], [-1.15, 1.54], [-1.15, 0.76], [2.95, 0.76], [3.5, 0.95]], { mm: 65, ke: 0.8, ce: 2.8, name: 'Left armoured skirt' }),
    ...sidePanel('slat_hull', 1.9, [[-1.2, 1.5], [-1.2, 0.7], [-3.97, 0.7], [-3.97, 1.5]], slat),
    ...sidePanel('slat_turret', 1.7, [[-0.68, 0.76], [-0.68, 0.12], [-2.9, 0.12], [-2.9, 0.76]], slat, 'turret'),
  ],
  weapons: [
    { id: 'main', name: '120 mm MKE L/55', kind: 'cannon', mount: 'gun', muzzles: [[0, 0, 5.5]], ammo: [{ shell: SHELLS.dm53, count: 21 }, { shell: SHELLS.dm12, count: 12 }, { shell: SHELLS.dm11, count: 7 }], reloadS: 5.8, dispersionMrad: 0.19 },
    coax('7.62 mm coaxial MG', [0.28, 0.02, 1.06], 3000),
    roofMg('12.7 mm remote station', [-0.08, 0.96, -0.71], 600),
  ],
  massT: 65, powerHp: 1500, topKmh: 65, reverseKmh: 31, hullTraverseDegS: 42, neutralSteer: true,
  running: { gauge: 2.8, contactLength: 4.68, trackWidth: 0.635, wheelRadius: 0.33, wheelCount: 7, clearance: 0.5 },
  turret: { pivot: [0, 1.58, 0.2], traverseDegS: 40 },
  gun: { pivot: [0, 0.4, 1.0], elevMin: -9, elevMax: 20, elevDegS: 24, barrelLength: 5.5, barrelRadius: 0.08, stabilizer: 'full' },
  optics: { zooms: [3, 12], lrf: true, thermal: 3, commander: true }, smokeSalvos: 2, fpe: 2,
};
