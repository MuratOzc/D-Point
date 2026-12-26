import type { ArmorPlate, ModuleDef } from '../../../core/types/armour.ts';
import { plate } from '../../blueprint.ts';
import { both, mod, panel } from '../shape.ts';

export const T34H = { belly: 0.4, floor: 0.99, deck: 1.58, tub: 0.9, wide: 1.42, ring: -0.55, tail: 1.5, tailZ: -2.42 };
const { belly, floor, deck, tub, wide, ring, tail, tailZ } = T34H;
export const t34HalfW = (y: number): number => wide - (y - floor) * 0.8391;
const deckW = t34HalfW(deck), tailW = t34HalfW(tail);

export const t34Flanks = (upper: ArmorPlate, nose: [number, number][]): ArmorPlate[] => {
  const z = nose.at(-1)![1];
  return both([
    upper,
    plate('lower_side', 'hull', [...nose.map(([y, q]) => [tub, y, q] as const), [tub, floor, -2.97], [tub, belly, -2.37]], { mm: 45, name: 'Left lower side' }),
    plate('sponson_floor', 'hull', [[tub, floor, z], [wide, floor, z], [wide, floor, -2.97], [tub, floor, -2.97]], { mm: 16, name: 'Left sponson floor' }, [1.1, 1.4, 0]),
  ]);
};
export const t34Tail = (): ArmorPlate[] => [
  ...panel('Upper rear plate', 'hull', 'x', { y: floor, o: -2.97, lo: -wide, hi: wide }, { y: tail, o: tailZ, lo: -tailW, hi: tailW }, { mm: 45 }),
  ...panel('Lower rear plate', 'hull', 'x', { y: belly, o: -2.37, lo: -tub, hi: tub }, { y: floor, o: -2.97, lo: -tub, hi: tub }, { mm: 45 }),
];
export const t34EngineDeck = (): ArmorPlate[] => panel('Engine deck', 'hull', 'x', { y: deck, o: ring, lo: -deckW, hi: deckW }, { y: tail, o: tailZ, lo: -tailW, hi: tailW }, { mm: 20 }, [
  { id: 'grille_l', name: 'Left radiator grille', mm: 8, mat: 'structural', ke: 4.5, lo: 0.52, hi: 0.88, v0: 0.12, v1: 0.62 },
  { id: 'grille_r', name: 'Right radiator grille', mm: 8, mat: 'structural', ke: 4.5, lo: -0.88, hi: -0.52, v0: 0.12, v1: 0.62 },
  { id: 'fan_grille', name: 'Fan outlet mesh', mm: 6, mat: 'structural', ke: 6, lo: -0.7, hi: 0.7, v0: 0.72, v1: 0.95 },
]);
export const t34Floor = (): ArmorPlate[] => [
  ...panel('Fighting compartment floor', 'hull', 'x', { y: belly, o: ring, lo: -tub, hi: tub }, { y: belly, o: 2.2, lo: -tub, hi: tub }, { mm: 20 }),
  ...panel('Engine floor', 'hull', 'x', { y: belly, o: -2.37, lo: -tub, hi: tub }, { y: belly, o: ring, lo: -tub, hi: tub }, { mm: 16 }),
];
export const t34Drive = (): ModuleDef[] => [
  mod('engine', 'engine', 'V-2-34 diesel', 'hull', [0, 0.92, -1.2], [0.8, 0.8, 1.15], 110),
  mod('transmission', 'transmission', 'Gearbox and clutches', 'hull', [0, 0.78, -2.1], [1.5, 0.6, 0.5], 90),
  mod('radiator', 'radiator', 'Radiators', 'hull', [0, 1.4, -1.25], [1.5, 0.12, 1], 35),
];
export const T34_RUNNING = { gauge: 2.45, contactLength: 3.85, trackWidth: 0.5, wheelRadius: 0.415, wheelCount: 5, clearance: 0.4 };
