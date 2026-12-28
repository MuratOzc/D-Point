import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate } from '../../blueprint.ts';
import { both, panel, ringDeck, type Edge } from '../shape.ts';

export const PZ4_TUB = 0.9;
const L = PZ4_TUB, e = (y: number, o: number, w = L): Edge => ({ y, o, lo: -w, hi: w });
export const PZ4_HULL = {
  floor: 1.24, front: 0.955, flare: 0.7, brow: 1.6, wide: 1.24, foot: 1.02, fire: -1.03, roof: 1.68, ledge: 1.48, tail: 1.665, rear: -2.2,
  nose: { y: 0.94, z: 2.66 }, chin: { y: 0.52, z: 2.56 }, keel: { y: 0.4, z: 2.3 }, shelf: { y: 0.8, z: -2.45 }, stern: { y: 0.4, z: -2.36 }, dash: 1.735,
};
const { floor: F, front, flare, brow, wide: W, foot, fire, roof, ledge, tail, rear, nose, chin, keel, shelf, stern, dash } = PZ4_HULL;
export const pz4Front = (y: number): number => dash - (y - F) * 0.1765;
export const pz4Half = (z: number): number => Math.min(W, front + ((dash - z) * (W - front)) / (dash - flare));
export const pz4Rear = (y: number): number => -2.515 + (y - F) * 0.24;
export const pz4Glacis = (z: number): number => nose.y + ((nose.z - z) * (F - nose.y)) / (nose.z - dash);
const browW = pz4Half(pz4Front(brow));

export const pz4Tub = (): ArmorPlate[] => [
  ...panel('Lower nose', 'hull', 'x', e(keel.y, keel.z), e(chin.y, chin.z), { mm: 30 }),
  ...panel('Nose plate', 'hull', 'x', e(chin.y, chin.z), e(nose.y, nose.z), { mm: 80 }),
  ...panel('Glacis', 'hull', 'x', e(nose.y, nose.z), e(F, dash), { mm: 20 }),
  ...both([plate('lower_side', 'hull', [keel, chin, nose, { y: F, z: dash }, { y: F, z: pz4Rear(F) }, shelf, stern].map(({ y, z }): V3 => [L, y, z]), { mm: 30, name: 'Left hull side' })]),
  ...panel('Middle rear plate', 'hull', 'x', e(shelf.y, shelf.z), e(F, pz4Rear(F)), { mm: 20 }),
  ...panel('Lower rear plate', 'hull', 'x', e(stern.y, stern.z), e(shelf.y, shelf.z), { mm: 20 }),
  ...panel('Hull floor', 'hull', 'x', e(stern.y, stern.z), e(keel.y, keel.z), { mm: 10 }),
];

export const pz4Superstructure = (pivot: V3, ring: number): ArmorPlate[] => [
  ...panel("Driver's plate", 'hull', 'x', e(F, dash, front), e(brow, pz4Front(brow), browW), { mm: 80 }, [
    { id: 'visor', name: "Driver's visor", mm: 60, ke: 0.9, lo: 0.12, hi: 0.62, v0: 0.22, v1: 0.78 },
    { id: 'bow_mg', name: 'Bow MG ball', mm: 60, mat: 'cast', lo: -0.74, hi: -0.42, v0: 0.05, v1: 0.93 },
  ]),
  ...both([
    plate('cheek', 'hull', [[front, F, dash], [browW, brow, pz4Front(brow)], [W, roof, flare], [W, F, flare]], { mm: 30, name: 'Left superstructure cheek' }),
    plate('upper_side', 'hull', [[W, F, flare], [W, roof, flare], [W, roof, fire], [W, F, fire]], { mm: 30, name: 'Left superstructure side' }),
    plate('engine_step', 'hull', [[foot, F, fire], [W, F, fire], [W, ledge, fire]], { mm: 20, name: 'Left pannier rear' }, [1.1, 1.3, 0]),
    plate('pannier_floor', 'hull', [[L, F, dash], [front, F, dash], [W, F, flare], [W, F, fire], [L, F, fire]], { mm: 10, name: 'Left pannier floor' }, [1.05, 1.5, 0]),
  ]),
  ...ringDeck('ring_deck', 'hull', roof, [[W, flare], [W, fire], [-W, fire], [-W, flare]], [pivot[0], pivot[2]], ring, { mm: 12, name: 'Hull roof' }),
  ...panel('Hull roof', 'hull', 'x', e(roof, flare, W), e(brow, pz4Front(brow), browW), { mm: 16 }, [
    { id: 'driver_hatch', name: "Driver's hatch", mm: 10, lo: 0.32, hi: 0.84, v0: 0.2, v1: 0.78 },
    { id: 'radio_hatch', name: "Radio operator's hatch", mm: 10, lo: -0.84, hi: -0.32, v0: 0.2, v1: 0.78 },
  ]),
];

export const PZ4_RUNNING = { gauge: 2.42, contactLength: 3.52, trackWidth: 0.4, wheelRadius: 0.235, wheelCount: 8, clearance: 0.4 };
export const PZ4_GRILLES = { left: { x: 0.49, z: -1.8, w: 0.42, l: 0.76 }, right: { x: -0.65, z: -1.55, w: 0.4, l: 0.66 } };
const grille = (id: string, name: string, g: { x: number; z: number; w: number; l: number }) => {
  const v = (z: number) => (z - rear) / (fire - rear);
  return { id, name, mm: 6, mat: 'structural' as const, ke: 6, lo: g.x - g.w / 2, hi: g.x + g.w / 2, v0: v(g.z - g.l / 2), v1: v(g.z + g.l / 2) };
};
export const pz4EngineRoom = (): ArmorPlate[] => [
  ...both([
    plate('engine_side', 'hull', [[W, ledge, fire], [W, roof, fire], [W, roof, rear], [W, tail, pz4Rear(tail)], [W, ledge, pz4Rear(ledge)]], { mm: 20, name: 'Left engine side' }),
    plate('engine_under', 'hull', [[foot, F, fire], [W, ledge, fire], [W, ledge, pz4Rear(ledge)], [foot, F, pz4Rear(F)]], { mm: 20, name: 'Left engine side' }, [0.6, 1.6, -1.8]),
    plate('engine_shelf', 'hull', [[L, F, fire], [foot, F, fire], [foot, F, pz4Rear(F)], [L, F, pz4Rear(F)]], { mm: 10, name: 'Left pannier floor' }, [0.95, 1.5, -1.8]),
  ]),
  plate('rear_plate', 'hull', [[-foot, F], [foot, F], [W, ledge], [W, tail], [-W, tail], [-W, ledge]].map(([x, y]): V3 => [x, y, pz4Rear(y)]), { mm: 20, name: 'Rear plate' }),
  ...panel('Rear deck', 'hull', 'x', e(tail, pz4Rear(tail), W), e(roof, rear, W), { mm: 12 }),
  ...panel('Engine deck', 'hull', 'x', e(roof, rear, W), e(roof, fire, W), { mm: 12 }, [
    grille('grille_l', 'Left engine hatch louvres', PZ4_GRILLES.left),
    grille('grille_r', 'Right engine hatch louvres', PZ4_GRILLES.right),
  ]),
];
