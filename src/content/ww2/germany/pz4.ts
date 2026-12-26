import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate } from '../../blueprint.ts';
import { both, panel, type Edge } from '../shape.ts';

export const PZ4_TUB = 0.9;
const L = PZ4_TUB, e = (y: number, o: number): Edge => ({ y, o, lo: -L, hi: L });

export const pz4Bow = (ahead = 0): ArmorPlate[] => [
  ...panel('Lower nose', 'hull', 'x', e(0.4, 2.06 + ahead), e(0.6, 2.42 + ahead), { mm: 30 }),
  ...panel('Nose plate', 'hull', 'x', e(0.6, 2.42 + ahead), e(0.92, 2.5 + ahead), { mm: 80 }),
  ...panel('Glacis', 'hull', 'x', e(0.92, 2.5 + ahead), e(1.17, 1.74), { mm: 20 }),
];
export const pz4Sides = (ahead = 0): ArmorPlate[] => both([
  plate('lower_side', 'hull', [[L, 0.4, 2.06 + ahead], [L, 0.6, 2.42 + ahead], [L, 0.92, 2.5 + ahead], [L, 1.17, 1.74], [L, 1.17, -2.74], [L, 0.6, -2.62], [L, 0.4, -2.3]], { mm: 30, name: 'Left hull side' }),
]);
export const pz4Tail = (): ArmorPlate[] => [
  ...panel('Middle rear plate', 'hull', 'x', e(0.6, -2.62), e(1.17, -2.74), { mm: 20 }),
  ...panel('Lower rear plate', 'hull', 'x', e(0.4, -2.3), e(0.6, -2.62), { mm: 20 }),
];
export const pz4Floor = (ahead = 0): ArmorPlate[] => panel('Hull floor', 'hull', 'x', e(0.4, -2.3), e(0.4, 2.06 + ahead), { mm: 10 });
export const PZ4_RUNNING = { gauge: 2.42, contactLength: 3.52, trackWidth: 0.4, wheelRadius: 0.235, wheelCount: 8, clearance: 0.4 };
export const PZ4_ENGINE = { wide: 1.24, foot: 1.02, fire: -0.98, roof: 1.68, ledge: 1.42, tail: 1.64 };
const { wide: W, foot, fire, roof, ledge, tail } = PZ4_ENGINE, w = (y: number, o: number): Edge => ({ y, o, lo: -W, hi: W });
export const pz4Rear = (y: number): number => -2.74 + (y - 1.17) * 0.2553;
export const pz4EngineSides = (): ArmorPlate[] => both([
  plate('engine_side', 'hull', [[W, ledge, fire], [W, roof, fire], [W, roof, -2], [W, tail, pz4Rear(tail)], [W, ledge, pz4Rear(ledge)]], { mm: 20, name: 'Left engine side' }),
  plate('engine_under', 'hull', [[foot, 1.17, fire], [W, ledge, fire], [W, ledge, pz4Rear(ledge)], [foot, 1.17, pz4Rear(1.17)]], { mm: 20, name: 'Left engine side' }, [0.6, 1.6, -1.8]),
]);
export const pz4EngineRoom = (): ArmorPlate[] => [
  ...both([plate('engine_shelf', 'hull', [[L, 1.17, fire], [foot, 1.17, fire], [foot, 1.17, pz4Rear(1.17)], [L, 1.17, pz4Rear(1.17)]], { mm: 10, name: 'Left pannier floor' }, [0.95, 1.5, -1.8])]),
  plate('rear_plate', 'hull', [[-foot, 1.17], [foot, 1.17], [W, ledge], [W, tail], [-W, tail], [-W, ledge]].map(([x, y]): V3 => [x, y, pz4Rear(y)]), { mm: 20, name: 'Rear plate' }),
  ...pz4Tail(),
  ...panel('Rear deck', 'hull', 'x', w(tail, pz4Rear(tail)), w(roof, -2), { mm: 12 }),
  ...panel('Engine deck', 'hull', 'x', w(roof, -2), w(roof, fire), { mm: 12 }, [
    { id: 'grille_l', name: 'Left engine hatch louvres', mm: 6, mat: 'structural', ke: 6, lo: 0.24, hi: 0.72, v0: 0.12, v1: 0.88 },
    { id: 'grille_r', name: 'Right engine hatch louvres', mm: 6, mat: 'structural', ke: 6, lo: -0.96, hi: -0.48, v0: 0.12, v1: 0.88 },
  ]),
];
