import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { boxPlates, mirror, plate, type PlateSpec } from '../../blueprint.ts';
import { at, bands, bothSides, carve, crew, housing, hullShell, mod, pair, punch, sidePanel, solid, tracks, turretRing } from '../build.ts';
import { coax, roofMg, SHELLS } from '../rounds.ts';

const steel = (mm: number, name?: string): PlateSpec => ({ mm, name });
const NOSE: [y: number, z: number] = [1.1, 3.6], BROW: [y: number, z: number] = [1.39, 3.08], DECK: [y: number, z: number] = [1.58, 1.5], HULL_W = 1.82;
const hull = (() => {
  const front: PlateSpec = { mm: 85, mat: 'composite', ke: 1.05, ce: 1.4 }, up: V3 = [0, 1.3, 0];
  const across = (id: string, [y0, z0]: [number, number], [y1, z1]: [number, number], spec: PlateSpec) =>
    plate(id, 'hull', [[HULL_W, y0, z0], [-HULL_W, y0, z0], [-HULL_W, y1, z1], [HULL_W, y1, z1]], spec, up);
  let p = hullShell({
    yb: 0.55, ys: NOSE[0], yd: DECK[0], wt: 1.06, ws: HULL_W, wd: HULL_W,
    belly: [3.05, -3.3], nose: NOSE[1], glacis: DECK[1], rear: [-3.7, -3.7],
    ufp: front, lfp: { mm: 448, mat: 'composite', ke: 0.95, ce: 1.5 },
    bellyMm: steel(35, 'Mine-protected belly'), floor: steel(20), rearUp: steel(30), rearLow: steel(30),
    stops: [1.0, -1.1],
    side: [steel(75, 'Left side, crew'), steel(65, 'Left side, fighting compartment'), steel(40, 'Left side, engine')],
    lower: [steel(65), steel(60), steel(40)],
    deck: [steel(40), steel(35), steel(20, 'Engine deck')],
  }).filter((q) => q.id !== 'hull_ufp');
  p.push(across('hull_ufp_nose', NOSE, BROW, { ...front, mm: 180, name: 'Nose plate' }), across('hull_ufp_top', BROW, DECK, { ...front, name: 'Upper front plate' }),
    ...bothSides('hull_cheek', 'hull', [[HULL_W, NOSE[0], NOSE[1]], [HULL_W, BROW[0], BROW[1]], [HULL_W, DECK[0], DECK[1]]], steel(75, 'Left side, crew'), [0, 1.2, 0]));
  p = punch(p, 'hull_deck', 0, 0.2, 1.06);
  return carve(p, 'hull_ufp_top', 'hatch_driver', steel(30, "Driver's hatch"), { x: [-0.36, 0.36], z: [1.52, 1.98] });
})();
const roofFront: [V3, V3, V3] = [[0, 0.66, 1.3], [1, 0.66, 1.3], [0, 0.82, 0.6]];
const turret = (() => {
  let p = solid('turret', 'turret', [0, 0.4, 0], [
    { id: 'front', at: at(2, 1.3), mm: 625, mat: 'composite', ke: 1.02, ce: 1.6, name: 'Turret front' },
    { id: 'corner', sym: true, at: [[0.95, 0, 1.3], [0.95, 1, 1.3], [1.38, 0, 0.6]], mm: 500, mat: 'composite', ke: 1, ce: 1.55, name: 'Left front corner' },
    { id: 'side', sym: true, at: [[1.4, 0, 0.6], [1.26, 0, -2.75], [1.36, 0.82, 0.6]], mm: 225, mat: 'composite', ke: 1, ce: 1.6, name: 'Left turret side' },
    { id: 'roof_front', at: roofFront, mm: 45, name: 'Turret roof, front slope' },
    { id: 'roof', at: at(1, 0.82), mm: 35, name: 'Turret roof' },
    { id: 'rear', at: at(2, -2.75), mm: 40, name: 'Bustle rear plate' },
    { id: 'floor', at: at(1, 0.1), mm: 18, name: 'Turret underside' },
  ]);
  p = punch(p, 'turret_floor', 0, 0, 1.06);
  p = p.flatMap((q) => (q.id.startsWith('turret_side') ? bands(q, 2, [-1.25], [
    { mm: 225, mat: 'composite', ke: 1, ce: 1.6 }, { mm: 70, mat: 'rha', name: q.name.replace('side', 'bustle side') }]) : [q]));
  p = p.flatMap((q) => (q.id === 'turret_roof' ? bands(q, 2, [-1.25], [steel(35), steel(25, 'Bustle roof')]) : [q]));
  p = carve(p, 'turret_front', 'gun_port', steel(60, 'Gun port'), { x: [-0.42, 0.42] });
  p = carve(p, 'turret_roof_1', 'blowoff_l', steel(12, 'Left blow-off panel'), { x: [0.1, 1.05], z: [-2.65, -1.85] });
  p = carve(p, 'turret_roof_1', 'blowoff_r', steel(12, 'Right blow-off panel'), { x: [-1.05, -0.1], z: [-2.65, -1.85] });
  p = carve(p, 'turret_roof_0', 'hatch_commander', steel(25, "Commander's hatch"), { x: [-0.76, -0.16], z: [-0.86, -0.26] });
  return carve(p, 'turret_roof_0', 'hatch_loader', steel(22, "Loader's hatch"), { x: [0.2, 0.8], z: [-0.86, -0.26] });
})();
const spaced: Omit<PlateSpec, 'mm'> = { mat: 'spaced', ke: 1.6, ce: 3.2 };
const NOTCH = { in: 0.42, out: 1.02, face: 1.06 };
const cheek = ((): ArmorPlate[] => {
  const low: V3[] = [[0.42, 0.115, 1.64], [1.08, 0.115, 1.56], [1.54, 0.115, 1.14], [1.5, 0.115, -1.15]];
  const ridge: V3[] = [[0.42, 0.2, 1.74], [1.14, 0.2, 1.62], [1.64, 0.2, 1.19], [1.58, 0.58, -1.15]];
  const brow: V3[] = [[0.42, 0.6, 1.6], [1.02, 0.58, 1.48], [1.52, 0.58, 1.05], [1.54, 0.7, -1.15]];
  const top: V3[] = [[0.42, 0.81, 1.36], [1.02, 0.81, 1.3], [1.36, 0.8, 0.6], [1.44, 0.84, -1.15]];
  const crown: V3[] = [[0.42, 0.84, 0.5], [0.9, 0.84, 0.5], [1.2, 0.84, 0.35], [1.27, 0.84, -1.15]];
  const under: V3[] = [[0.42, 0.115, 1.29], [0.94, 0.115, 1.29], [1.36, 0.115, 0.6], [1.31, 0.115, -1.15]];
  const rows: [string, V3[], V3[], PlateSpec][] = [
    ['face', ridge, brow, { mm: 50 }], ['brow', brow, top, { mm: 35 }], ['chin', low, ridge, { mm: 40 }], ['under', low, under, { mm: 12, ke: 1 }], ['crown', top, crown, { mm: 12, ke: 1 }],
  ];
  const bays = [['front', 'Left cheek module'], ['corner', 'Left cheek corner module'], ['side', 'Left side module']] as const;
  const inside: V3 = [1.2, 0.42, 0.7];
  const all = [
    ...rows.flatMap(([row, a, b, spec]) => bays.flatMap(([bay, name], i) => {
      const s: PlateSpec = { ...spaced, ...(bay === 'side' && row !== 'under' ? { ke: 1, ce: 2.8 } : {}), ...spec, name };
      return [
        ...bothSides(`cheek_${row}_${bay}_a`, 'turret', [a[i], a[i + 1], b[i + 1]], s, inside),
        ...bothSides(`cheek_${row}_${bay}_b`, 'turret', [a[i], b[i + 1], b[i]], s, inside),
      ];
    })),
    ...[0, 3].flatMap((i) => bothSides(`cheek_${i ? 'back' : 'inner'}`, 'turret', [low[i], ridge[i], brow[i], top[i], under[i]], { ...spaced, mm: 20, ke: 1, name: 'Left cheek module end' }, inside)),
  ].filter((p) => !/^cheek_(brow|crown)_front_[ab]_r$/.test(p.id));
  const right = (id: string, verts: V3[], mm: number): ArmorPlate => plate(id, 'turret', verts.map(([x, y, z]): V3 => [-x, y, z]), { ...spaced, mm, name: 'Sight notch' }, [-0.75, 0.5, 1]);
  const { in: n, out: o, face } = NOTCH, back: V3[] = [[n, 0.74, face], [o, 0.74, face]];
  return [
    ...all,
    right('notch_floor_a', [brow[0], brow[1], back[1]], 35), right('notch_floor_b', [brow[0], back[1], back[0]], 35),
    right('notch_wall', [brow[1], top[1], [o, 0.82, face], back[1]], 20),
    right('notch_roof', [[n, 0.84, face], [o, 0.84, face], [o, 0.84, 0.5], [n, 0.84, 0.5]], 12),
    right('notch_side', [[o, 0.82, face], top[1], crown[1]], 12),
    plate('roof_spine', 'turret', [[0.42, 0.84, 0.5], [-0.42, 0.84, 0.5], [-0.42, 0.84, 1.45], [0.42, 0.84, 1.45]], { ...spaced, ke: 1, mm: 12, name: 'Roof over the gun' }, inside),
  ];
})();
const BIN = { y: [0.2, 0.3, 0.74], z: [-2.35, -3.1, -3.56], x: [1.1, 1.34, 1.5] } as const;
const bins = solid('bin', 'turret', [1.2, 0.45, -2.9], [
  { id: 'side', at: [[BIN.x[2], BIN.y[1], BIN.z[0]], [BIN.x[2], BIN.y[1], BIN.z[1]], [1.4, BIN.y[2], BIN.z[0]]], mm: 8 },
  { id: 'corner', at: [[BIN.x[2], BIN.y[1], BIN.z[1]], [BIN.x[0], BIN.y[1], BIN.z[2]], [1.4, BIN.y[2], BIN.z[1] + 0.085]], mm: 8 },
  { id: 'chin', at: [[BIN.x[2], BIN.y[1], BIN.z[0]], [BIN.x[2], BIN.y[1], BIN.z[1]], [BIN.x[1], BIN.y[0], BIN.z[0]]], mm: 8 },
  { id: 'front', at: at(2, BIN.z[0]), mm: 8 }, { id: 'rear', at: [[0, BIN.y[1], BIN.z[2]], [1, BIN.y[1], BIN.z[2]], [0, BIN.y[2], -3.4]], mm: 8 }, { id: 'inner', at: at(0, BIN.x[0]), mm: 8 },
  { id: 'top', at: at(1, BIN.y[2]), mm: 8 }, { id: 'floor', at: [[0, BIN.y[0], BIN.z[0]], [1, BIN.y[0], BIN.z[0]], [0, BIN.y[1], BIN.z[2]]], mm: 8 },
]).flatMap((p) => { const l = { ...p, id: `${p.id}_l`, name: 'Left bustle bin', material: 'spaced' as const }; return [l, mirror(l)]; });
const slat: PlateSpec = { mm: 5, ke: 0.3, ce: 40, name: 'Left slat screen' };
const rearScreen = (id: string, group: 'hull' | 'turret', x: number, y0: number, y1: number, z: number): ArmorPlate =>
  plate(id, group, [[x, y0, z], [-x, y0, z], [-x, y1, z], [x, y1, z]], { ...slat, mat: 'spaced', hidden: true, name: 'Rear slat screen' }, [0, 0.5, 0]);

export const altay: GroundDef = {
  kind: 'ground', id: 'altay', era: 'modern', name: 'Altay T1', short: 'Altay', nation: 'Turkey', cls: 'mbt', cost: 280,
  blurb: 'Turkish main battle tank with blunt modular cheeks, a long L/55 gun and a remote weapon station on the roof.',
  tips: [
    'Shells in the bustle burn out through the roof. The hull rack does not, so carry 16 rounds or fewer when you can.',
    'The slat screens at the back stop rockets and missiles, not armour-piercing shot. Keep the front turned to tanks.',
    'The heavy machine gun on the roof opens light vehicles and saves the main gun for tanks.',
  ],
  dims: [4.2, 2.6, 7.3], paint: { base: 0x59634a, camo: [0x34383a, 0x79503c], roughness: 0.78, metal: 0.07 },
  crew: [
    crew('driver', 'Driver', 'hull', [0, 0.88, 2.15], [0.55, 0.62, 1.15]),
    crew('gunner', 'Gunner', 'turret', [-0.52, -0.2, 0.4], [0.5, 1.1, 0.6]),
    crew('commander', 'Commander', 'turret', [-0.56, 0.0, -0.5], [0.5, 1.35, 0.55]),
    crew('loader', 'Loader', 'turret', [0.54, -0.1, -0.4], [0.5, 1.45, 0.55]),
  ],
  modules: [
    mod('engine', 'engine', 'DV27K V12 diesel', 'hull', [0, 1.0, -2.05], [1.5, 0.88, 1.7], 120),
    mod('trans', 'transmission', 'Transmission', 'hull', [0, 0.98, -3.08], [1.7, 0.56, 0.4], 100),
    mod('radiator', 'radiator', 'Radiators', 'hull', [0, 1.43, -3.2], [2.4, 0.18, 0.6], 50),
    ...pair('fuel', 'fuel', 'sponson fuel cell', 'hull', [1.4, 1.34, -2.1], [0.55, 0.36, 1.9], 60),
    mod('ammo_ready', 'ammo', 'Ready rack, bustle', 'turret', [0, 0.5, -1.95], [2.3, 0.6, 1.1], 50, { rounds: 16, order: 0, blowout: true }),
    mod('ammo_hull', 'ammo', 'Hull rack', 'hull', [0.7, 0.86, 1.85], [0.6, 0.56, 1.1], 45, { rounds: 24, order: 1 }),
    mod('breech', 'breech', '120 mm breech', 'gun', [0, 0, -0.35], [0.42, 0.44, 1.1], 80),
    mod('barrel', 'barrel', 'MKE L/55 barrel', 'gun', [0, 0, 3.3], [0.24, 0.24, 4.4], 60, { shape: 'cylZ' }),
    mod('traverse', 'traverse', 'Turret drive', 'turret', [0.84, 0.34, 0.6], [0.28, 0.28, 0.3], 50),
    mod('elevation', 'elevation', 'Elevation drive', 'turret', [0.33, 0.34, 0.9], [0.2, 0.28, 0.3], 50),
    mod('optics', 'optics', "Gunner's main sight", 'turret', [-0.75, 0.9, 0.86], [0.42, 0.24, 0.38], 30),
    mod('optics_cmd', 'optics', 'Panoramic sight', 'turret', [0.6, 1.15, 0.15], [0.4, 0.56, 0.4], 30),
    mod('radio', 'radio', 'Radio and electronics', 'turret', [1.06, 0.46, -0.85], [0.35, 0.42, 0.5], 30),
    ...tracks(2.8, 0.635, 1.07, 6.5, 0),
  ],
  plates: [
    ...hull, ...turret, ...cheek, ...bins,
    ...turretRing(1.06, 0, 0.1, 85),
    ...boxPlates('blast_door', 'turret', [0, 0.495, -1.3], [2.62, 0.65, 0.06], [{ mm: 25, name: 'Blast door', hidden: true }, null, null, null, null, null]),
    ...solid('mantlet', 'gun', [0, 0, 0.6], [
      { id: 'front', at: [[0, -0.2, 0.86], [1, -0.2, 0.86], [0, 0.3, 0.83]], mm: 420, mat: 'composite', ke: 0.95, ce: 1.4, name: 'Gun mantlet' },
      { id: 'side', sym: true, at: at(0, 0.4), mm: 110, mat: 'cast', name: 'Left mantlet side' },
      { id: 'top', at: at(1, 0.35), mm: 45, mat: 'cast', name: 'Mantlet top' },
      { id: 'under', at: at(1, -0.22), mm: 45, mat: 'cast', name: 'Mantlet underside' },
      { id: 'back', at: at(2, 0.36), mm: 30, mat: 'cast', name: 'Gun rotor' },
    ]),
    ...housing('sight', [-1.0, -0.5], [0.62, 1.05], 1.04, roofFront, steel(20, 'Sight housing')),
    ...sidePanel('skirt', 1.95, [[3.35, 1.36], [1.28, 1.6], [-0.7, 1.6], [-0.7, 0.97], [2.9, 0.97], [3.35, 1.1]], { mm: 65, ke: 0.8, ce: 2.8, name: 'Left armoured skirt' }),
    ...sidePanel('slat_hull', 2.1, [[-0.7, 1.7], [-0.7, 0.98], [-4.42, 0.98], [-4.42, 1.7]], slat),
    ...sidePanel('slat_turret', 1.56, [[-1.15, 0.82], [-1.15, 0.2], [-2.35, 0.24], [-2.35, 0.78]], slat, 'turret').slice(0, 1),
    ...sidePanel('slat_turret', 1.56, [[-1.15, 0.82], [-1.15, 0.2], [-3.05, 0.26], [-3.05, 0.78]], slat, 'turret').slice(1),
    rearScreen('slat_hull_rear', 'hull', 2.1, 0.98, 1.7, -4.42), rearScreen('slat_turret_rear', 'turret', 1.1, 0.24, 0.74, -3.58),
  ],
  weapons: [
    { id: 'main', name: '120 mm MKE L/55', kind: 'cannon', mount: 'gun', muzzles: [[0, 0, 5.5]], ammo: [{ shell: SHELLS.dm53, count: 21 }, { shell: SHELLS.dm12, count: 12 }, { shell: SHELLS.dm11, count: 7 }], reloadS: 5.8, dispersionMrad: 0.19 },
    coax('7.62 mm coaxial MG', [0.28, 0.02, 1.06], 3000),
    roofMg('12.7 mm remote station', [-0.08, 1.71, -0.45], 600),
  ],
  massT: 65, powerHp: 1500, topKmh: 65, reverseKmh: 31, hullTraverseDegS: 42, neutralSteer: true,
  running: { gauge: 2.8, contactLength: 4.68, trackWidth: 0.635, wheelRadius: 0.33, wheelCount: 7, clearance: 0.5 },
  turret: { pivot: [0, 1.58, 0.2], traverseDegS: 40 },
  gun: { pivot: [0, 0.46, 1.0], elevMin: -9, elevMax: 20, elevDegS: 24, barrelLength: 5.5, barrelRadius: 0.08, stabilizer: 'full' },
  optics: { zooms: [3, 12], lrf: true, thermal: 3, commander: true }, smokeSalvos: 2, fpe: 2,
};
