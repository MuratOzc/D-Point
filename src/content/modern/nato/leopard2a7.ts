import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { boxPlates, plate, type PlateSpec } from '../../blueprint.ts';
import { at, bands, bothSides, carve, crew, housing, hullShell, mod, pair, punch, sidePanel, solid, tracks, turretRing } from '../build.ts';
import { coax, SHELLS } from '../rounds.ts';

const steel = (mm: number, name?: string): PlateSpec => ({ mm, name });
const HUMP: [z: number, y: number][] = [[-1.12, 1.6], [-1.38, 1.76], [-3.88, 1.78]];
const hull = (() => {
  const W = 1.78, mid: V3 = [0, 1.4, -2], across = ([z, y]: [number, number], [q, u]: [number, number]): V3[] => [[W, y, z], [-W, y, z], [-W, u, q], [W, u, q]];
  let p = hullShell({
    yb: 0.53, ys: 1.16, yd: 1.6, wt: 1.06, ws: W, wd: W,
    belly: [2.95, -3.35], nose: 3.6, glacis: 1.85, rear: [-3.88, -3.68],
    ufp: { mm: 75, mat: 'composite', ke: 1.05, ce: 1.35 }, lfp: { mm: 400, mat: 'composite', ke: 0.95, ce: 1.5 },
    bellyMm: steel(35, 'Mine-protected belly'), floor: steel(20), rearUp: steel(30), rearLow: steel(30),
    stops: [1.0, -1.12],
    side: [steel(80, 'Left side, ammunition and driver'), steel(70, 'Left side, fighting compartment'), steel(40, 'Left side, engine')],
    lower: [steel(70), steel(60), steel(40)],
    deck: [steel(40), steel(35), steel(20, 'Engine deck')],
  }).filter((q) => !/^hull_(rear|deck_2|side_2_[lr])$/.test(q.id));
  p.push(
    plate('hull_deck_step', 'hull', across(HUMP[0]!, HUMP[1]!), steel(20, 'Engine deck'), mid),
    plate('hull_deck_2', 'hull', across(HUMP[1]!, HUMP[2]!), steel(20, 'Engine deck'), mid),
    plate('hull_rear', 'hull', across(HUMP[2]!, [-3.68, 1.16]), steel(30, 'Rear plate'), mid),
    ...bothSides('hull_side_2', 'hull', [[W, 1.16, -1.12], ...HUMP.map(([z, y]): V3 => [W, y, z]), [W, 1.16, -3.68]], steel(40, 'Left side, engine'), mid),
  );
  p = punch(p, 'hull_deck', 0, 0.64, 1.06);
  return carve(p, 'hull_ufp', 'hatch_driver', { mm: 30, mat: 'rha', name: "Driver's hatch" }, { x: [-0.88, -0.24], z: [1.95, 2.42] });
})();
const ROOF: [V3, V3, V3] = [[0, 0.76, 1.2], [1, 0.76, 1.2], [0, 0.85, -0.1]];
const turret = (() => {
  let p = solid('turret', 'turret', [0, 0.4, 0], [
    { id: 'front', at: at(2, 1.2), mm: 620, mat: 'composite', ke: 1.02, ce: 1.55, name: 'Turret front' },
    { id: 'corner', sym: true, at: [[1.02, 0, 1.2], [1.02, 1, 1.2], [1.3, 0, 0.85]], mm: 480, mat: 'composite', ke: 1, ce: 1.5, name: 'Left front corner' },
    { id: 'side', sym: true, at: [[1.3, 0, 0.85], [1.3, 1, 0.85], [1.22, 0, -2.6]], mm: 220, mat: 'composite', ke: 1, ce: 1.6, name: 'Left turret side' },
    { id: 'roof_front', at: ROOF, mm: 45, name: 'Turret roof, front slope' },
    { id: 'roof', at: at(1, 0.85), mm: 35, name: 'Turret roof' },
    { id: 'rear', at: at(2, -2.75), mm: 40, name: 'Bustle rear plate' },
    { id: 'floor', at: at(1, 0.06), mm: 18, name: 'Turret underside' },
    { id: 'floor_rear', at: [[0, 0.06, -1.3], [1, 0.06, -1.3], [0, 0.25, -2.6]], mm: 18, name: 'Bustle underside' },
  ]);
  p = punch(p, 'turret_floor', 0, 0, 1.06);
  p = p.flatMap((q) => (q.id.startsWith('turret_side') ? bands(q, 2, [-1.15], [
    { mm: 220, mat: 'composite', ke: 1, ce: 1.6 }, { mm: 70, mat: 'rha', name: q.name.replace('side', 'bustle side') }]) : [q]));
  p = p.flatMap((q) => (q.id === 'turret_roof' ? bands(q, 2, [-1.15], [steel(35), steel(25, 'Bustle roof')]) : [q]));
  p = carve(p, 'turret_front', 'gun_port', { mm: 60, mat: 'rha', name: 'Gun port' }, { x: [-0.42, 0.42] });
  p = carve(p, 'turret_roof_1', 'blowoff', steel(12, 'Blow-off panel'), { x: [0.12, 1.18], z: [-2.5, -1.3] });
  p = carve(p, 'turret_roof_0', 'hatch_commander', steel(25, "Commander's hatch"), { x: [-0.94, -0.34], z: [-0.88, -0.28] });
  return carve(p, 'turret_roof_0', 'hatch_loader', steel(22, "Loader's hatch"), { x: [0.32, 0.92], z: [-0.88, -0.28] });
})();
const wedge = (() => {
  const s: PlateSpec = { mm: 45, mat: 'spaced', ke: 1.6, ce: 3.2 };
  const tip: V3 = [0.44, 0.47, 2.32], end: V3 = [1.35, 0.47, 1.56];
  const inTop: V3 = [0.44, 0.76, 1.8], inLow: V3 = [0.44, 0.1, 1.79];
  const oTop: V3 = [1.35, 0.76, 1.04], oLow: V3 = [1.35, 0.1, 1.03], oMid: V3 = [1.35, 0.45, 1.035];
  const rTop: V3 = [1.46, 0.82, -0.37], rLow: V3 = [1.46, 0.08, -0.37], fold: V3 = [1.436, 0.45, -0.07];
  const wTop: V3 = [1.272, 0.82, -0.37], wLow: V3 = [1.272, 0.08, -0.37];
  const inside: V3 = [0.95, 0.42, 1.2], box: V3 = [1.33, 0.45, 0.2];
  const side = { mm: 10, mat: 'spaced', name: 'Left side module' } as const;
  return [
    ...bothSides('wedge_up', 'turret', [tip, end, oTop, inTop], { ...s, name: 'Left arrowhead, upper face' }, inside),
    ...bothSides('wedge_low', 'turret', [tip, end, oLow, inLow], { ...s, name: 'Left arrowhead, lower face' }, inside),
    ...bothSides('wedge_in', 'turret', [tip, inTop, inLow], { ...s, mm: 20, name: 'Left arrowhead, inner face' }, inside),
    ...bothSides('wedge_out', 'turret', [end, oTop, oLow], { ...s, mm: 30, name: 'Left arrowhead, outer face' }, inside),
    ...bothSides('wedge_top', 'turret', [inTop, oTop, [1.02, 0.76, 1.2]], side, inside),
    ...bothSides('wedge_top_in', 'turret', [inTop, [1.02, 0.76, 1.2], [0.44, 0.76, 1.2]], side, inside),
    ...bothSides('wedge_top_out', 'turret', [oTop, [1.28, 0.781, 0.9], [1.02, 0.76, 1.2]], side, inside),
    ...bothSides('wedge_floor', 'turret', [inLow, oLow, [1.02, 0.1, 1.2]], side, inside),
    ...bothSides('wedge_floor_in', 'turret', [inLow, [1.02, 0.1, 1.2], [0.44, 0.1, 1.2]], side, inside),
    ...bothSides('wedge_floor_out', 'turret', [oLow, [1.28, 0.1, 0.9], [1.02, 0.1, 1.2]], side, inside),
    ...bothSides('module_side_up', 'turret', [oTop, rTop, fold, oMid], { ...s, mm: 50, ke: 1, ce: 2.6, name: 'Left side module' }, box),
    ...bothSides('module_side_low', 'turret', [oMid, fold, rLow, oLow], { ...s, mm: 50, ke: 1, ce: 2.6, name: 'Left side module' }, box),
    ...bothSides('module_top', 'turret', [oTop, rTop, wTop], side, box),
    ...bothSides('module_top_in', 'turret', [oTop, wTop, [1.28, 0.78, 0.9]], side, box),
    ...bothSides('module_low', 'turret', [oLow, rLow, wLow, [1.28, 0.1, 0.9]], side, box),
    ...bothSides('module_back_up', 'turret', [rTop, fold, wTop], side, box),
    ...bothSides('module_back_low', 'turret', [rLow, fold, wLow], side, box),
    ...bothSides('module_back', 'turret', [fold, wTop, wLow], side, box),
  ];
})();

export const leopard2a7: GroundDef = {
  kind: 'ground', id: 'leopard2a7', era: 'modern', name: 'Leopard 2A7', short: 'Leo 2A7', nation: 'Germany', cls: 'mbt', cost: 265,
  blurb: 'Precise all-round main battle tank. The long L/55 gun and the arrowhead turret armour set the pace of a duel.',
  tips: [
    'The front left of the hull holds 27 shells with no blow-off panel. Never show that corner.',
    'Carrying 15 rounds or fewer leaves the hull rack empty and removes the worst way to die.',
    'The arrowhead protects the front only. From the side the turret is thin behind the add-on modules.',
  ],
  dims: [3.76, 2.64, 7.72], paint: { base: 0x4c5640, camo: [0x272a27, 0x54402f], roughness: 0.76, metal: 0.08 },
  crew: [
    crew('driver', 'Driver', 'hull', [-0.55, 0.95, 2.1], [0.55, 0.74, 1.12]),
    crew('gunner', 'Gunner', 'turret', [-0.52, -0.2, 0.42], [0.5, 1.1, 0.6]),
    crew('commander', 'Commander', 'turret', [-0.62, 0.0, -0.4], [0.5, 1.35, 0.55]),
    crew('loader', 'Loader', 'turret', [0.58, -0.1, -0.1], [0.5, 1.45, 0.55]),
  ],
  modules: [
    mod('engine', 'engine', 'V12 diesel', 'hull', [0, 1.03, -2.1], [1.5, 0.9, 1.7], 120),
    mod('trans', 'transmission', 'Transmission', 'hull', [0, 1.0, -3.2], [1.7, 0.6, 0.42], 100),
    mod('radiator', 'radiator', 'Cooling fans', 'hull', [0, 1.62, -3.3], [2.4, 0.2, 0.6], 50),
    ...pair('fuel', 'fuel', 'sponson fuel cell', 'hull', [1.38, 1.36, -2.2], [0.55, 0.38, 2.0], 60),
    mod('ammo_ready', 'ammo', 'Ready rack, bustle', 'turret', [0.64, 0.53, -1.9], [1.08, 0.56, 1.25], 50, { rounds: 15, order: 0, blowout: true }),
    mod('ammo_hull', 'ammo', 'Hull rack', 'hull', [0.55, 0.95, 2.05], [0.85, 0.74, 1.12], 45, { rounds: 27, order: 1 }),
    mod('breech', 'breech', '120 mm breech', 'gun', [0, 0, -0.35], [0.42, 0.44, 1.1], 80),
    mod('barrel', 'barrel', 'L/55 barrel', 'gun', [0, 0, 3.35], [0.24, 0.24, 4.1], 60, { shape: 'cylZ' }),
    mod('traverse', 'traverse', 'Turret drive', 'turret', [0.84, 0.22, 0.72], [0.28, 0.28, 0.3], 50),
    mod('elevation', 'elevation', 'Elevation drive', 'turret', [0.33, 0.22, 1.0], [0.2, 0.28, 0.3], 50),
    mod('optics', 'optics', "Gunner's main sight", 'turret', [-0.68, 0.87, 0.55], [0.42, 0.12, 0.4], 30),
    mod('optics_cmd', 'optics', 'Panoramic periscope', 'turret', [-0.22, 1.1, -1.25], [0.32, 0.44, 0.32], 30, { shape: 'cylY' }),
    mod('radio', 'radio', 'Radio and electronics', 'turret', [-0.66, 0.53, -1.9], [1.0, 0.52, 1.1], 35),
    ...tracks(2.785, 0.635, 1.05, 7.0),
  ],
  plates: [
    ...hull, ...turret, ...wedge,
    ...turretRing(1.06, 0, 0.06, 85),
    ...boxPlates('blast_door', 'turret', [0.67, 0.455, -1.2], [1.14, 0.78, 0.06], [{ mm: 25, name: 'Blast door', hidden: true }, null, null, null, null, null]),
    ...solid('mantlet', 'gun', [0, 0, 0.7], [
      { id: 'front', at: [[0, 0.07, 1.42], [1, 0.07, 1.42], [0, 0.34, 0.95]], mm: 420, mat: 'composite', ke: 0.95, ce: 1.4, name: 'Gun mantlet' },
      { id: 'front_low', at: [[0, 0.07, 1.42], [1, 0.07, 1.42], [0, -0.3, 0.88]], mm: 420, mat: 'composite', ke: 0.95, ce: 1.4, name: 'Gun mantlet' },
      { id: 'side', sym: true, at: at(0, 0.41), mm: 110, mat: 'cast', name: 'Left mantlet side' },
      { id: 'top', at: at(1, 0.34), mm: 45, mat: 'cast', name: 'Mantlet top' },
      { id: 'under', at: at(1, -0.3), mm: 45, mat: 'cast', name: 'Mantlet underside' },
      { id: 'back', at: at(2, 0.36), mm: 30, mat: 'cast', name: 'Gun rotor' },
    ]),
    ...housing('sight', [-0.99, -0.37], [0.25, 0.87], 0.94, ROOF, steel(20, 'Sight housing')),
    ...sidePanel('skirt_front', 1.84, [[1.37, 1.68], [2.63, 1.53], [3.42, 1.35], [3.35, 0.95], [1.37, 0.95]], { mm: 70, ke: 0.8, ce: 2.8, name: 'Left heavy skirt' }),
    ...sidePanel('skirt_rear', 1.84, [[1.37, 1.34], [1.37, 0.92], [-2.75, 0.88], [-2.98, 1.06], [-2.98, 1.29]], { mm: 12, name: 'Left skirt' }),
    ...sidePanel('skirt_tail', 1.84, [[-2.98, 1.29], [-2.98, 1.06], [-3.8, 1.06], [-3.8, 1.28]], { mm: 12, name: 'Left skirt' }),
  ],
  weapons: [
    { id: 'main', name: '120 mm L/55', kind: 'cannon', mount: 'gun', muzzles: [[0, 0, 5.45]], ammo: [{ shell: SHELLS.dm53, count: 22 }, { shell: SHELLS.dm12, count: 12 }, { shell: SHELLS.dm11, count: 8 }], reloadS: 5.8, dispersionMrad: 0.18 },
    coax('7.62 mm coaxial MG', [0.28, 0.1, 1.4], 3000, 900),
  ],
  massT: 66.5, powerHp: 1500, topKmh: 68, reverseKmh: 31, hullTraverseDegS: 42, neutralSteer: true,
  running: { gauge: 2.785, contactLength: 4.95, trackWidth: 0.635, wheelRadius: 0.35, wheelCount: 7, clearance: 0.53 },
  turret: { pivot: [0, 1.6, 0.64], traverseDegS: 40 },
  gun: { pivot: [0, 0.4, 0.86], elevMin: -9, elevMax: 20, elevDegS: 24, barrelLength: 5.45, barrelRadius: 0.08, stabilizer: 'full' },
  optics: { zooms: [4, 12], lrf: true, thermal: 3, commander: true }, smokeSalvos: 2, fpe: 2,
};
