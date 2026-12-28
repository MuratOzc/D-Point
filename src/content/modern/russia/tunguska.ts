import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { ShellDef } from '../../../core/types/weapons.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { boxPlates, mirror, plate, type PlateSpec } from '../../blueprint.ts';
import { at, bands, carve, clip, crew, mod, pair, punch, sidePanel, solid, tracks, turretRing } from '../build.ts';
import { SHELLS } from '../rounds.ts';

const steel = (mm: number, name?: string): PlateSpec => ({ mm, name });
const RING = 1.1;
export const TUNGUSKA = { wt: 1.02, ws: 1.46, belly: 0.5, sponson: 1.24, deck: 1.91, tip: [1.34, 3.94], chin: [1.02, 3.68], shelf: [1.5, 3.28], brow: 2.78, back: [1.92, -3.2], tail: [1.7, -4.04] } as const;
const hull = (() => {
  const { wt, ws, belly, sponson, deck, tip: [ty, tz], chin: [cy, cz], shelf: [hy, hz], brow, back: [by, bz], tail: [ry, rz] } = TUNGUSKA;
  const low: V3 = [0, 0.8, 0], up: V3 = [0, 1.4, 0], arch = 3.42, rl = rz + (ry - sponson) * 0.2;
  const quad = (id: string, w: number, y0: number, z0: number, y1: number, z1: number, spec: PlateSpec, inside = up): ArmorPlate => plate(id, 'hull', [[w, y0, z0], [-w, y0, z0], [-w, y1, z1], [w, y1, z1]], spec, inside);
  const side = (id: string, x: number, zy: [number, number][], name: string, inside = up, mm = 1): ArmorPlate => plate(id, 'hull', zy.map(([z, y]): V3 => [x, y, z]), { mm, name }, inside);
  const both = (p: ArmorPlate[]) => p.flatMap((q) => [q, mirror(q)]);
  const under = (id: string, y0: number, z0: number, y1: number, z1: number) => plate(id, 'hull', [[wt, y0, z0], [ws, y0, z0], [ws, y1, z1], [wt, y1, z1]], steel(8, 'Left sponson floor'), [wt + 0.2, 1.4, 0]);
  const stops = [1.9, -0.95], walls = [steel(12, 'Left side, driver'), steel(12, 'Left side, fighting compartment'), steel(10, 'Left side, engine')], lower = [steel(12), steel(12), steel(10)];
  let p = [
    quad('hull_ufp', ws, hy, hz, deck, brow, steel(15, 'Upper front plate')),
    quad('hull_shelf', ws, ty, tz, hy, hz, steel(12, 'Nose top')),
    quad('hull_nose', ws, cy, cz, ty, tz, steel(15, 'Nose plate')),
    quad('hull_lfp', wt, 0.66, 3.39, cy, cz, steel(15, 'Lower front plate'), low),
    quad('hull_lfp_low', wt, belly, 3.0, 0.66, 3.39, steel(15, 'Lower front plate'), low),
    quad('hull_belly', wt, belly, 3.0, belly, -3.5, steel(8, 'Belly'), low),
    quad('hull_rear', ws, sponson, rl, ry, rz, steel(10, 'Rear plate')),
    quad('hull_rear_low', wt, belly, -3.5, sponson, rl, steel(10, 'Lower rear plate'), low),
    ...bands(quad('hull_deck', ws, deck, brow, deck, -0.95, steel(1, 'Hull roof')), 2, [1.9], [steel(8), steel(8)]),
    quad('hull_deck_2', ws, deck, -0.95, by, bz, steel(6, 'Engine deck')), quad('hull_deck_3', ws, by, bz, ry, rz, steel(6, 'Engine deck')),
    ...both(bands(side('hull_lside_l', wt, [[3.0, belly], [3.39, 0.66], [cz, cy], [arch, sponson], [rl, sponson], [-3.5, belly]], 'Left lower side', low), 2, stops, lower)),
    ...both(bands(side('hull_side_l', ws, [[hz, sponson], [hz, hy], [brow, deck], [-0.95, deck], [bz, by], [rz, ry], [rl, sponson]], 'Left hull side'), 2, stops, walls)),
    ...both([side('hull_cheek_l', ws, [[hz, sponson], [hz, hy], [tz, ty], [arch, sponson]], 'Left nose side', up, 12), side('hull_cheek_low_l', ws, [[arch, sponson], [tz, ty], [cz, cy]], 'Left nose side', up, 12)]),
    ...both([under('hull_floor_l', sponson, arch, sponson, rl), under('hull_floor_nose_l', cy, cz, sponson, arch)]),
  ];
  p = punch(p, 'hull_deck_1', 0, 0.64, RING);
  p = carve(p, 'hull_deck_0', 'hatch_driver', steel(8, "Driver's hatch"), { x: [0.16, 0.72], z: [2.12, 2.68] });
  return carve(p, 'hull_ufp', 'windscreen', steel(12, "Driver's armoured window"), { x: [0.14, 0.76], y: [1.56, 1.84] });
})();
const WELL: [x: number, z: number][] = [[0.46, 0.92], [0.7, 0.64], [0.7, -1.1], [-0.7, -1.1], [-0.7, 0.64], [-0.46, 0.92]];
const open = (plates: ArmorPlate[], target: string): ArmorPlate[] => plates.flatMap((p) => {
  if (p.id !== target) return [p];
  const out: ArmorPlate[] = [];
  let rest = p.verts;
  WELL.forEach(([x0, z0], i) => {
    const [x1, z1] = WELL[(i + 1) % WELL.length], l = Math.hypot(x1 - x0, z1 - z0), n: V3 = [(z0 - z1) / l, 0, (x1 - x0) / l], d = n[0] * x0 + n[2] * z0;
    const s = d >= 0 ? 1 : -1, piece = clip(rest, { n: [-n[0] * s, 0, -n[2] * s], d: -d * s });
    if (piece.length) out.push({ ...p, id: `${p.id}.${i}`, verts: piece });
    rest = clip(rest, { n: [n[0] * s, 0, n[2] * s], d: d * s });
  });
  return out;
});
export const COLLAR = { y0: 0.09, y1: 0.28, plan: [[0.62, 1.76], [1.06, 1.46], [1.5, 0.5], [1.5, -0.4], [1.22, -0.95], [0.7, -1.32], [-0.7, -1.32], [-1.22, -0.95], [-1.5, -0.4], [-1.5, 0.5], [-1.06, 1.46], [-0.62, 1.76]] as [x: number, z: number][] };
export const SHIELD: [z: number, y: number][] = [[0.94, 0.02], [1.0, -0.04], [1.0, -0.41], [0.94, -0.47], [-0.25, -0.47], [-0.31, -0.41], [-0.31, -0.04], [-0.25, 0.02]];
export const TUBES = { x: [1.07, 1.26], y: [-0.12, -0.33], front: 1.92, rear: -0.52 } as const;
const turret = ((): ArmorPlate[] => {
  const { plan, y0, y1 } = COLLAR, c = [0, 0.2, 0] as V3;
  let collar = [
    ...plan.map(([x, z], i): ArmorPlate => { const [u, w] = plan[(i + 1) % plan.length]; return plate(`collar_${i}`, 'turret', [[x, y0, z], [u, y0, w], [u, y1, w], [x, y1, z]], steel(12, 'Turret collar'), c); }),
    plate('collar_roof', 'turret', plan.map(([x, z]): V3 => [x, y1, z]), steel(8, 'Turret collar, top'), c), plate('collar_floor', 'turret', plan.map(([x, z]): V3 => [x, y0, z]), steel(8, 'Turret underside'), c),
  ];
  collar = punch(collar, 'collar_floor', 0, 0, RING);
  collar = open(collar, 'collar_roof');
  let p = solid('turret', 'turret', [0, 0.6, 0], [
    { id: 'front', at: [[0, 0.28, 1.21], [1, 0.28, 1.21], [0, 1.12, 1.02]], mm: 12, name: 'Turret front' },
    { id: 'corner', sym: true, at: [[0.4, 0.28, 1.21], [0.6, 0.28, 1.1], [0.38, 1.12, 1.02]], mm: 12, name: 'Left front corner' },
    { id: 'shoulder', sym: true, at: [[0.6, 0.28, 1.1], [0.7, 0.28, 0.9], [0.56, 1.12, 0.93]], mm: 12, name: 'Left front corner' },
    { id: 'side', sym: true, at: [[0.7, 0.28, 0], [0.7, 0.28, 1], [0.665, 1.0, 0]], mm: 10, name: 'Left turret side' },
    { id: 'bevel', sym: true, at: [[0.664, 1.03, 0], [0.664, 1.03, 1], [0.59, 1.12, 0]], mm: 8, name: 'Left roof edge' },
    { id: 'roof_front', at: [[0, 1.06, 1.034], [1, 1.06, 1.034], [0, 1.13, 0.88]], mm: 8, name: 'Turret roof, front slope' },
    { id: 'roof', at: [[0, 1.13, 0.88], [1, 1.13, 0.88], [0, 1.09, -1.82]], mm: 6, name: 'Turret roof' },
    { id: 'rear', at: at(2, -2.28), mm: 8, name: 'Turret rear' },
    { id: 'floor', at: at(1, 0.28), mm: 6, name: 'Turret underside' },
  ]);
  p = open(p, 'turret_floor').map((q) => (q.id.startsWith('turret_floor') ? { ...q, verts: q.verts.map(([x, y, z]): V3 => [x, y + 0.00005, z]) } : q));
  p = carve(p, 'turret_roof', 'hatch_commander', steel(6, "Commander's hatch"), { x: [-0.47, -0.07], z: [0.02, 0.44] });
  p = carve(p, 'turret_roof', 'hatch_crew', steel(6, 'Crew hatch'), { x: [-0.3, 0.22], z: [-0.84, -0.4] });
  return [...collar, ...p, ...boxPlates('hood', 'turret', [0, 1.143, -2.05], [1.36, 0.095, 0.46], [steel(6, 'Radar housing'), steel(6, 'Radar housing'), steel(6, 'Radar housing'), steel(6, 'Radar housing'), steel(6, 'Radar housing'), null])];
})();
const SAM: ShellDef = { ...SHELLS.stinger, id: '9m311', name: '9M311 SAM', caliberMm: 76, massKg: 42, tntKg: 2.4 };
const arm = steel(6, 'Gun cradle');
const shield: PlateSpec = { mm: 6, mat: 'structural', name: 'Left launcher shield' };

export const tunguska: GroundDef = {
  kind: 'ground', id: 'tunguska', era: 'modern', name: '2K22M Tunguska', short: 'Tunguska', nation: 'Russia', cls: 'spaa', cost: 200,
  blurb: 'Radar-directed anti-aircraft vehicle with two twin-barrelled 30 mm cannons and eight guided missiles.',
  tips: [
    'Stop to launch, and lock the aircraft first. You carry eight missiles, so do not save them all for later.',
    'Flares can draw a missile away. Fire the next one when the aircraft has used them.',
    'The shells have no proximity fuse, but seventy of them leave the barrels each second. Lead the target and let it fly through.',
    'The armour stops rifle bullets and splinters, no more. Stay behind the tanks.',
  ],
  dims: [3.24, 3.04, 7.98], paint: { base: 0x4a543b, camo: [0x3a4230, 0x6b6246], roughness: 0.82, metal: 0.05 },
  crew: [
    crew('driver', 'Driver', 'hull', [0.45, 1.02, 2.5], [0.52, 0.85, 0.8]),
    crew('gunner', 'Gunner', 'turret', [0.3, 0.2, 0.2], [0.48, 1.25, 0.55]),
    crew('commander', 'Commander', 'turret', [-0.28, 0.24, 0.23], [0.48, 1.3, 0.55]),
    crew('radio', 'Radar operator', 'turret', [-0.02, 0.2, -0.6], [0.5, 1.25, 0.5]),
  ],
  modules: [
    mod('engine', 'engine', 'V-46 diesel engine', 'hull', [0, 1.08, -2.25], [1.4, 0.9, 1.5], 100),
    mod('trans', 'transmission', 'Transmission', 'hull', [0, 0.86, -3.28], [1.8, 0.56, 0.4], 80),
    ...pair('fuel', 'fuel', 'fuel cell', 'hull', [1.22, 1.56, -0.95], [0.4, 0.62, 1.3], 50),
    mod('apu', 'radio', 'Gas turbine generator', 'hull', [-0.5, 1.1, 2.4], [0.6, 0.7, 0.8], 40),
    ...pair('ammo', 'ammo', '30 mm belt feed', 'turret', [0.75, -0.24, 0.1], [0.34, 0.5, 0.8], 45, { rounds: 952, order: 0 }),
    ...pair('breech', 'breech', '2A38M receiver', 'gun', [0.86, -0.1, 0.3], [0.2, 0.28, 1.1], 45),
    ...pair('barrel', 'barrel', '2A38M barrel pair', 'gun', [0.86, -0.1, 1.95], [0.14, 0.2, 2.0], 40, { shape: 'cylZ' }),
    ...pair('launcher', 'launcher', 'missile tubes', 'gun', [1.165, -0.225, 0.7], [0.38, 0.4, 2.4], 25),
    mod('traverse', 'traverse', 'Turret drive', 'turret', [0, 0.185, 1.0], [0.44, 0.16, 0.2], 40),
    mod('elevation', 'elevation', 'Elevation drive', 'turret', [0, 0.75, -1.0], [1.1, 0.16, 0.16], 40, { shape: 'cylX' }),
    mod('cabinet', 'radio', 'Radar electronics', 'turret', [0, 0.62, -1.8], [0.9, 0.58, 0.7], 40),
    mod('radar_track', 'radar', 'Tracking radar', 'turret', [0, 0.76, 1.76], [0.76, 0.76, 0.3], 35, { shape: 'cylZ' }),
    mod('radar_search', 'radar', 'Search radar', 'turret', [0, 1.76, -2.2], [1.74, 0.5, 0.4], 35),
    mod('optics', 'optics', "Gunner's sight", 'turret', [0.38, 1.28, -0.16], [0.3, 0.32, 0.34], 25),
    mod('optics_cmd', 'optics', "Commander's sight", 'turret', [-0.52, 1.36, 0.34], [0.2, 0.3, 0.2], 20, { shape: 'cylY' }),
    ...tracks(2.6, 0.49, 1.14, 6.95, -0.1),
  ],
  plates: [
    ...hull, ...turret,
    ...turretRing(RING, 0, COLLAR.y0, 15),
    ...[1, -1].flatMap((s) => boxPlates(`arm_${s > 0 ? 'l' : 'r'}`, 'gun', [0.86 * s, -0.1, 0.26], [0.24, 0.32, 1.24], [arm, arm, arm, arm, arm, arm])),
    ...sidePanel('shield', 1.4, SHIELD, { ...shield, hidden: true }, 'gun'),
  ],
  weapons: [
    { id: 'main', name: 'Twin 30 mm 2A38M', kind: 'autocannon', mount: 'gun', muzzles: [[0.86, -0.1, 3], [-0.86, -0.1, 3], [0.86, -0.1, 3], [-0.86, -0.1, 3]], ammo: [{ shell: SHELLS.he30, count: 1404 }, { shell: SHELLS.ap30, count: 500 }], reloadS: 4, rpm: 4200, magazine: 160, dispersionMrad: 3.2 },
    { id: 'sam', name: '9M311 launcher', kind: 'aam', mount: 'gun', muzzles: ([[1.26, -0.12], [-1.26, -0.12], [1.07, -0.12], [-1.07, -0.12], [1.26, -0.33], [-1.26, -0.33], [1.07, -0.33], [-1.07, -0.33]] as const).map(([x, y]): V3 => [x, y, 1.94]), ammo: [{ shell: SAM, count: 8 }], reloadS: 3, dispersionMrad: 1, maxFireKmh: 8 },
  ],
  massT: 35, powerHp: 710, topKmh: 65, reverseKmh: 22, hullTraverseDegS: 40, neutralSteer: true,
  running: { gauge: 2.6, contactLength: 4.8, trackWidth: 0.49, wheelRadius: 0.315, wheelCount: 6, clearance: 0.5 },
  turret: { pivot: [0, 1.91, 0.64], traverseDegS: 60 },
  gun: { pivot: [0, 0.75, -1.0], elevMin: -8, elevMax: 85, elevDegS: 48, barrelLength: 3, barrelRadius: 0.035, stabilizer: 'full' },
  optics: { zooms: [1.5, 8], lrf: true, thermal: 1, commander: true }, smokeSalvos: 1, fpe: 1,
};
