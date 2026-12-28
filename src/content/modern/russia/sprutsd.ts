import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { GroundDef } from '../../../core/types/vehicles.ts';
import { mirror, type PlateSpec } from '../../blueprint.ts';
import { at, bands, carve, crew, mod, pair, punch, solid, tracks, turretRing } from '../build.ts';
import { coax, rusTracer, SHELLS } from '../rounds.ts';

const steel = (mm: number, name?: string): PlateSpec => ({ mm, name });
export const SPRUT = { tub: 1.17, sponson: 1.22, deck: 1.75, stern: -3.42, belly: 0.39, tip: [1.406, 3.747], keel: [0.829, 3.334], brow: 2.27, fold: 3.1, side: [1.546, 1.6], roof: 0.78, ring: 0.29 } as const;
const { tub: TUB, sponson: SPONSON, deck: DECK, stern: STERN, belly: BELLY, tip: TIP, keel: KEEL, fold: FOLD, side: SIDE, ring: Z } = SPRUT, STOPS = [1.45, -1.3], RING = 1.0;
const strips = (plates: ArmorPlate[], specs: PlateSpec[]) => plates.filter((p) => p.id.endsWith('_l')).flatMap((p) => bands(p, 2, STOPS, specs)).flatMap((p) => [p, mirror(p)]);
const hull = (() => {
  const nose = [[0, TIP[0], TIP[1]], [1, TIP[0], TIP[1]], [0, KEEL[0], KEEL[1]]] as ReturnType<typeof at>;
  const upper = solid('hull', 'hull', [0, 1.4, 0], [
    { id: 'ufp', at: [[0, TIP[0], TIP[1]], [1, TIP[0], TIP[1]], [0, DECK, SPRUT.brow]], mm: 20, name: 'Upper front plate' },
    { id: 'beak', at: nose, mm: 24, name: 'Bow plate' },
    { id: 'cheek', sym: true, at: [[SIDE[0], SPONSON, FOLD], [SIDE[0] - 0.01, 1.55, FOLD], [1.395, TIP[0], TIP[1]]], mm: 18, name: 'Left bow side' },
    { id: 'side', sym: true, at: [[SIDE[0], SPONSON, FOLD], [SIDE[1], SPONSON, STERN], [SIDE[0] - 0.016, DECK, FOLD]], mm: 16 },
    { id: 'deck', at: at(1, DECK), mm: 8 },
    { id: 'rear', at: at(2, STERN), mm: 12, name: 'Rear plate' },
    { id: 'floor', at: at(1, SPONSON), mm: 8, name: 'Sponson floor' },
  ]);
  const tub = solid('hull_low', 'hull', [0, 0.8, 0], [
    { id: 'nose', at: nose, mm: 24, name: 'Bow plate' },
    { id: 'bow', at: [[0, KEEL[0], KEEL[1]], [1, KEEL[0], KEEL[1]], [0, BELLY, 2.35]], mm: 18, name: 'Lower front plate' },
    { id: 'side', sym: true, at: at(0, TUB), mm: 14 },
    { id: 'belly', at: at(1, BELLY), mm: 8, name: 'Belly' },
    { id: 'slope', at: [[0, 0.59, STERN], [1, 0.59, STERN], [0, BELLY, -3.12]], mm: 10, name: 'Lower rear plate' },
    { id: 'rear', at: at(2, STERN), mm: 12, name: 'Rear plate' },
    { id: 'lid', at: at(1, SPONSON), mm: 1 },
  ]).filter((p) => p.id !== 'hull_low_lid');
  const rest = [...upper, ...tub].filter((p) => !/_(side_[lr]|deck)$/.test(p.id));
  let p = [
    ...rest,
    ...bands(upper.find((q) => q.id === 'hull_deck')!, 2, STOPS, [steel(8, 'Hull roof'), steel(8, 'Hull roof'), steel(6, 'Engine deck')]),
    ...strips(upper.filter((q) => q.id.startsWith('hull_side')), [steel(16, 'Left side, driver'), steel(16, 'Left side, fighting compartment'), steel(14, 'Left side, engine')]),
    ...strips(tub.filter((q) => q.id.startsWith('hull_low_side')), [steel(14, 'Left lower side'), steel(14, 'Left lower side'), steel(12, 'Left lower side')]),
  ];
  p = carve(p, 'hull_floor', '@gone', steel(1), { x: [-TUB, TUB] }).filter((q) => !q.id.startsWith('@gone'));
  p = punch(p, 'hull_deck', 0, Z, RING);
  return carve(p, 'hull_deck_0', 'hatch_driver', steel(8, "Driver's hatch"), { x: [-0.25, 0.25], z: [1.74, 2.24] });
})();
const turret = (() => {
  let p = solid('turret', 'turret', [0, 0.4, -0.4], [
    { id: 'front', at: [[0, 0.66, 0.81], [1, 0.66, 0.81], [0, 0.1, 1.4]], mm: 34, name: 'Gun mount plate' },
    { id: 'cheek', sym: true, at: [[0.386, 0.66, 0.809], [1.212, 0.685, -0.884], [1.354, 0.1, 0.225]], mm: 34, name: 'Left turret cheek' },
    { id: 'side', sym: true, at: [[1.354, 0.1, 0.225], [1.335, 0.1, -1.21], [1.212, 0.685, -0.884]], mm: 22, name: 'Left turret side' },
    { id: 'quarter', sym: true, at: [[1.335, 0.1, -1.21], [0.667, 0.1, -1.654], [1.204, 0.685, -1.12]], mm: 16, name: 'Left turret rear quarter' },
    { id: 'roof_front', at: [[0, 0.66, 0.81], [1, 0.66, 0.81], [0, SPRUT.roof, 0]], mm: 14, name: 'Turret roof, front slope' },
    { id: 'roof', at: at(1, SPRUT.roof), mm: 10, name: 'Turret roof' },
    { id: 'roof_side', sym: true, at: [[1.212, 0.685, -0.884], [1.204, 0.685, -1.12], [0.75, SPRUT.roof, -0.9]], mm: 10, name: 'Turret roof, left edge' },
    { id: 'rear', at: [[0, 0.1, -1.655], [1, 0.1, -1.655], [0, 0.76, -1.562]], mm: 14, name: 'Turret rear' },
    { id: 'floor', at: at(1, 0.1), mm: 8, name: 'Turret underside' },
  ]);
  p = punch(p, 'turret_floor', 0, 0, RING);
  p = carve(p, 'turret_cheek_l', 'sight', steel(34, 'Sight window'), { x: [0.49, 0.71], y: [0.5, 0.65] });
  p = carve(p, 'turret_roof', 'hatch_commander', steel(8, "Commander's hatch"), { x: [-0.72, -0.22], z: [-1.12, -0.62] });
  return carve(p, 'turret_roof', 'hatch_gunner', steel(8, "Gunner's hatch"), { x: [0.22, 0.72], z: [-1.12, -0.62] });
})();

export const sprutsd: GroundDef = {
  kind: 'ground', id: 'sprutsd', era: 'modern', name: '2S25 Sprut-SD', short: 'Sprut-SD', nation: 'Russia', cls: 'td', cost: 115,
  blurb: 'Airborne tank destroyer. The 125 mm gun of a main battle tank with its autoloader on a light 18 ton hull.',
  tips: [
    'Your gun hurts any tank here, but every gun here goes through you. Fire first, then move.',
    'It is light and quick on soft ground. Take a flank and shoot at side armour.',
    'The ammunition lies under the turret. Keep the hull behind a rise and show only the gun.',
  ],
  dims: [3.2, 2.84, 7.17], paint: { base: 0x49553a, camo: [0x3a3f3a, 0x8a835e], roughness: 0.82, metal: 0.05 },
  crew: [
    crew('driver', 'Driver', 'hull', [0, 1.0, 1.9], [0.54, 0.86, 0.95]),
    crew('gunner', 'Gunner', 'turret', [0.5, -0.16, -0.4], [0.46, 1.12, 0.6]),
    crew('commander', 'Commander', 'turret', [-0.5, -0.14, -0.42], [0.46, 1.14, 0.6]),
  ],
  modules: [
    mod('engine', 'engine', 'Diesel engine', 'hull', [0, 1.02, -2.08], [1.5, 0.74, 0.95], 85),
    mod('trans', 'transmission', 'Transmission', 'hull', [0, 0.86, -2.94], [1.7, 0.42, 0.5], 65),
    mod('radiator', 'radiator', 'Radiator', 'hull', [0, 1.5, -2.95], [1.7, 0.2, 0.55], 35),
    ...pair('fuel', 'fuel', 'bow fuel cell', 'hull', [0.74, 0.82, 1.85], [0.56, 0.6, 1.0], 45),
    mod('carousel', 'autoloader', 'Autoloader carousel', 'hull', [0, 0.5, Z], [1.86, 0.12, 1.86], 60, { shape: 'cylY' }),
    mod('ammo_carousel', 'ammo', 'Carousel ammunition', 'hull', [0, 0.72, Z], [1.76, 0.3, 1.76], 45, { rounds: 22, order: 0, shape: 'cylY' }),
    mod('ammo_hull', 'ammo', 'Rear hull rack', 'hull', [0, 1.0, -1.05], [1.9, 0.72, 0.42], 45, { rounds: 18, order: 1 }),
    mod('breech', 'breech', '125 mm breech', 'gun', [0, 0, -0.6], [0.4, 0.4, 1.1], 75),
    mod('barrel', 'barrel', '2A75 barrel', 'gun', [0, 0, 3.35], [0.23, 0.23, 4.2], 60, { shape: 'cylZ' }),
    mod('traverse', 'traverse', 'Turret drive', 'turret', [0.84, 0.24, 0.2], [0.2, 0.22, 0.28], 40),
    mod('elevation', 'elevation', 'Elevation drive', 'turret', [0.3, 0.24, 0.72], [0.16, 0.22, 0.26], 40),
    mod('optics', 'optics', "Gunner's sight", 'turret', [0.6, 0.57, 0.24], [0.22, 0.16, 0.3], 25),
    mod('optics_cmd', 'optics', "Commander's sight", 'turret', [-0.6, 0.93, -0.35], [0.3, 0.3, 0.32], 25),
    mod('radio', 'radio', 'Radio set', 'turret', [-0.4, 0.34, -1.3], [0.5, 0.32, 0.34], 25),
    ...tracks(2.77, 0.38, 1.02, 6.1, -0.17),
  ],
  plates: [
    ...hull, ...turret,
    ...turretRing(RING, 0, 0.1, 30),
    ...solid('mantlet', 'gun', [0, 0, 0.45], [
      { id: 'front', at: [[0, -0.15, 0.95], [1, -0.15, 0.95], [0, 0.17, 0.9]], mm: 50, mat: 'cast', name: 'Gun mantlet' },
      { id: 'side', sym: true, at: at(0, 0.34), mm: 30, mat: 'cast', name: 'Left mantlet side' },
      { id: 'top', at: [[0, 0.17, 0.9], [1, 0.17, 0.9], [0, 0.38, 0.2]], mm: 20, mat: 'cast', name: 'Mantlet top' },
      { id: 'under', at: at(1, -0.17), mm: 20, mat: 'cast', name: 'Mantlet underside' },
      { id: 'back', at: at(2, 0.12), mm: 15, mat: 'cast', name: 'Gun rotor' },
    ]),
  ],
  weapons: [
    { id: 'main', name: '125 mm 2A75', kind: 'cannon', mount: 'gun', muzzles: [[0, 0, 5.55]], ammo: [{ shell: SHELLS.bm42, count: 20 }, { shell: SHELLS.bk29, count: 8 }, { shell: SHELLS.of26, count: 12 }], reloadS: 8, dispersionMrad: 0.26 },
    coax('7.62 mm PKT', [-0.24, 0.02, 1.06], 2000, 750, rusTracer(SHELLS.mg762)),
  ],
  massT: 18, powerHp: 510, topKmh: 70, reverseKmh: 20, hullTraverseDegS: 44, neutralSteer: true,
  running: { gauge: 2.77, contactLength: 4.27, trackWidth: 0.38, wheelRadius: 0.29, wheelCount: 7, clearance: 0.39 },
  turret: { pivot: [0, DECK, Z], traverseDegS: 32 },
  gun: { pivot: [0, 0.235, 0.75], elevMin: -5, elevMax: 15, elevDegS: 15, barrelLength: 5.55, barrelRadius: 0.08, stabilizer: 'full' },
  optics: { zooms: [4, 12], lrf: true, thermal: 1, commander: true }, smokeSalvos: 2, fpe: 1,
};
