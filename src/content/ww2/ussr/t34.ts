import type { ArmorPlate, ModuleDef } from '../../../core/types/armour.ts';
import { plate } from '../../blueprint.ts';
import { both, mod, panel } from '../shape.ts';

export const T34H = { belly: 0.4, nose: 0.74, apex: 0.85, apexZ: -2.875, floor: 1.12, footZ: -2.57, deck: 1.58, tailZ: -2.05, cover: 1.69, tub: 0.9, wide: 1.3 };
const { belly, apex, apexZ, floor, footZ, deck, tailZ, cover, tub, wide } = T34H;
export const t34HalfW = (y: number): number => wide - (y - floor) * 0.8391;
const deckW = t34HalfW(deck), bellyZ = -2.4, COVER_W = 0.87, COVER_END = -1.93;

export const t34Flanks = (upper: ArmorPlate, nose: [number, number][]): ArmorPlate[] => {
  const z = nose.at(-1)![1];
  return both([
    upper,
    plate('lower_side', 'hull', [...nose.map(([y, q]) => [tub, y, q] as const), [tub, floor, footZ], [tub, apex, apexZ], [tub, belly, bellyZ]], { mm: 45, name: 'Left lower side' }),
    plate('sponson_floor', 'hull', [[tub, floor, z], [wide, floor, z], [wide, floor, footZ], [tub, floor, footZ]], { mm: 16, name: 'Left sponson floor' }, [1.1, 1.4, 0]),
  ]);
};
export const t34Tail = (): ArmorPlate[] => [
  ...panel('Upper rear plate', 'hull', 'x', { y: floor, o: footZ, lo: -wide, hi: wide }, { y: deck, o: tailZ, lo: -deckW, hi: deckW }, { mm: 45 }),
  ...panel('Rear plate foot', 'hull', 'x', { y: apex, o: apexZ, lo: -tub, hi: tub }, { y: floor, o: footZ, lo: -tub, hi: tub }, { mm: 45, name: 'Upper rear plate' }),
  ...panel('Lower rear plate', 'hull', 'x', { y: belly, o: bellyZ, lo: -tub, hi: tub }, { y: apex, o: apexZ, lo: -tub, hi: tub }, { mm: 45 }),
];
export const t34EngineDeck = (from: number): ArmorPlate[] => {
  const top = from - 0.06, v = (z: number) => (z - top) / (COVER_END - top), spec = { mm: 20, name: 'Engine deck' }, edge = { mm: 45, name: 'Engine deck edge' };
  return [
    ...panel('Engine deck', 'hull', 'x', { y: cover, o: top, lo: -COVER_W, hi: COVER_W }, { y: cover, o: COVER_END, lo: -COVER_W, hi: COVER_W }, spec, [
      { id: 'grille_l', name: 'Left radiator grille', mm: 8, mat: 'structural', ke: 4.5, lo: 0.48, hi: 0.84, v0: v(-0.75), v1: v(-1.36) },
      { id: 'grille_r', name: 'Right radiator grille', mm: 8, mat: 'structural', ke: 4.5, lo: -0.84, hi: -0.48, v0: v(-0.75), v1: v(-1.36) },
      { id: 'fan_grille', name: 'Fan outlet mesh', mm: 6, mat: 'structural', ke: 6, lo: -0.7, hi: 0.7, v0: v(-1.46), v1: v(-1.9) },
    ]),
    ...panel('Engine deck front', 'hull', 'x', { y: deck, o: from, lo: -deckW, hi: deckW }, { y: cover, o: top, lo: -COVER_W, hi: COVER_W }, edge, [], [0, 1.2, -1.3]),
    ...panel('Engine deck rear', 'hull', 'x', { y: deck, o: tailZ, lo: -deckW, hi: deckW }, { y: cover, o: COVER_END, lo: -COVER_W, hi: COVER_W }, edge),
    ...both(panel('engine_deck_side', 'hull', 'z', { y: deck, o: deckW, lo: tailZ, hi: from }, { y: cover, o: COVER_W, lo: COVER_END, hi: top }, edge)),
  ];
};
export const t34Floor = (front: number): ArmorPlate[] => [
  ...panel('Fighting compartment floor', 'hull', 'x', { y: belly, o: -0.55, lo: -tub, hi: tub }, { y: belly, o: front, lo: -tub, hi: tub }, { mm: 20 }),
  ...panel('Engine floor', 'hull', 'x', { y: belly, o: bellyZ, lo: -tub, hi: tub }, { y: belly, o: -0.55, lo: -tub, hi: tub }, { mm: 16 }),
];
export const t34Drive = (): ModuleDef[] => [
  mod('engine', 'engine', 'V-2-34 diesel', 'hull', [0, 0.92, -1.2], [0.8, 0.8, 1.15], 110),
  mod('transmission', 'transmission', 'Gearbox and clutches', 'hull', [0, 0.8, -2.08], [1.5, 0.6, 0.5], 90),
  mod('radiator', 'radiator', 'Radiators', 'hull', [0, 1.4, -1.25], [1.5, 0.12, 1], 35),
];
export const T34_RUNNING = { gauge: 2.45, contactLength: 3.85, trackWidth: 0.5, wheelRadius: 0.415, wheelCount: 5, clearance: 0.4 };
