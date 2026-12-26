import type { PropKind } from '../types.ts';
import type { V3 } from '../../core/types/ids.ts';
import { defineBuilding } from './define.ts';
import type { BuildingShape, BuildingSpec, CoverId, DoorId, Skin, StyleSpec, WallId } from './types.ts';

export type ClassicKind = 'house' | 'barn' | 'church' | 'ruin' | 'hangar' | 'tower' | 'silo' | 'bunker';
const HOUSE: readonly { wall: WallId; upper?: WallId; cover: CoverId; roof: 'gable' | 'halfhip' | 'hip'; pitch: number; door: DoorId; quoins?: boolean; dormers?: number; bay: number; style?: StyleSpec }[] = [
  { wall: 'plaster', cover: 'tile', roof: 'gable', pitch: 42, door: 'door', bay: 2.7 },
  { wall: 'fieldstone', cover: 'slate', roof: 'gable', pitch: 45, door: 'door', bay: 3.1 },
  { wall: 'plaster_worn', cover: 'tile_dark', roof: 'halfhip', pitch: 46, door: 'double', bay: 2.8, dormers: 1 },
  { wall: 'brick', cover: 'tile_dark', roof: 'gable', pitch: 38, door: 'door', bay: 2.6 },
  { wall: 'stone', upper: 'plaster', cover: 'tile', roof: 'hip', pitch: 38, door: 'double', bay: 2.9, quoins: true },
  { wall: 'fieldstone', upper: 'halftimber', cover: 'tile', roof: 'gable', pitch: 50, door: 'door', bay: 2.5 },
];
const step = (v: number, to: readonly number[]) => to.filter((x) => x <= v + 1e-6).pop() ?? to[0];

function spec(kind: ClassicKind, variant: number, half: V3): BuildingSpec {
  const [hx, hy, hz] = half, W = 2 * hx, H = 2 * hy, D = 2 * hz;
  switch (kind) {
    case 'house': case 'ruin': {
      if (kind === 'house' && variant === 7) return { name: '', size: [W, D], storeys: 3, storey: 2.6, wall: 'fieldstone', upper: 'planks', roof: { type: 'gable', cover: 'shingle', pitch: 44, chimneys: 0 }, facade: { window: 'small', bay: 3 }, front: { window: 'small', bay: 3, doors: ['gate'] } };
      const v = HOUSE[variant % HOUSE.length], rise = Math.min(hx, hz) * Math.tan((v.pitch * Math.PI) / 180), eaves = Math.max(2.8, H - rise), n = kind === 'ruin' ? 2 : Math.max(1, Math.round(eaves / 2.9));
      return {
        name: '', size: [W, D], storeys: n, storey: n > 1 ? 2.75 : 2.9, wall: v.wall, upper: v.upper, roof: { type: v.roof, cover: v.cover, pitch: v.pitch, dormers: v.dormers }, facade: { bay: v.bay }, front: { bay: v.bay, doors: [{ kind: v.door, at: variant % 2 ? 0.5 : 0.3 }] },
        back: { bay: v.bay, doors: [{ kind: 'door', at: 0.7 }] }, left: { bay: 3.6, skip: 0.3 }, right: { bay: 3.6, skip: 0.3 }, style: { quoins: v.quoins, ...v.style }, ruin: kind === 'ruin' ? 0.5 + (variant % 4) * 0.08 : undefined,
      };
    }
    case 'barn': {
      const wood = variant === 0, rise = hz * Math.tan((40 * Math.PI) / 180), eaves = Math.max(2.8, H - rise);
      return { name: '', size: [W, D], storey: eaves, wall: wood ? 'planks' : variant === 1 ? 'brick' : 'fieldstone', roof: { type: 'gable', cover: wood ? 'shingle' : variant === 1 ? 'tile_dark' : 'sheet_rust', pitch: Math.atan2(H - eaves, hz) * (180 / Math.PI), chimneys: 0 }, floors: false, rooms: false, facade: { window: 'small', bay: 3.8, sill: 1.6 }, front: { window: 'small', bay: 3.8, sill: 1.6, doors: [{ kind: 'gate', h: Math.min(3.3, eaves - 0.3) }] }, back: { window: 'small', bay: 3.8, sill: 1.6, doors: ['gate'] } };
    }
    case 'church': return {
      name: '', size: [W - 1.6, D - 8.2], at: [0, -3.3], storey: 7.2, wall: 'ashlar', roof: { type: 'gable', cover: 'slate', pitch: 50, chimneys: 0 }, floors: false, rooms: false, front: { window: 'none' }, back: { window: 'lancet', bay: 4 }, facade: { window: 'lancet', bay: 3.6 }, style: { quoins: true },
      wings: [{ at: [0, hz - 3.2], size: [6.2, 6.2], storeys: 3, ground: 5.6, storey: 4.6, wall: 'ashlar', facade: { window: 'louvre', bay: 5, sill: 1.6, ground: { window: 'lancet', w: 0.7, h: 1.3, sill: 2.8 } }, front: { window: 'louvre', bay: 5, sill: 1.6, ground: { window: 'none' }, doors: ['portal'] }, back: { window: 'none', doors: ['archway'] }, floors: 'timber', rooms: false, roof: { type: 'spire', cover: 'slate', rise: 9.5, over: 0.25 } }],
      blocks: [-1, 1].flatMap((s) => [0, 1, 2].map((i) => ({ at: [s * (hx - 0.45), 0, -9.4 + i * 6.1] as const, size: [0.9, 5.4, 0.8] as const, look: 'box' as const, mat: 'stone' as const, cuts: 2 }))),
    };
    case 'hangar': {
      const arched = variant < 2, eaves = arched ? H * 0.46 : H * 0.7;
      return { name: '', size: [W, D], storey: eaves, wall: variant % 2 ? 'sheet_rust' : 'sheet', roof: arched ? { type: 'barrel', cover: 'sheet', axis: 'z', rise: H - eaves } : { type: 'gable', cover: variant === 3 ? 'sheet_rust' : 'sheet', axis: W >= D ? 'x' : 'z', rise: H - eaves, chimneys: 0 }, floors: false, rooms: false, grain: W * D > 500 ? 'bulk' : 'coarse', facade: { window: 'strip', bay: 5.5, sill: eaves * 0.5, h: 1.1 }, front: { window: 'none', doors: [{ kind: arched ? 'hangar' : 'roller', w: arched ? W * 0.62 : 4.6, h: Math.min(eaves - 0.4, arched ? 6 : 4.4) }] }, style: { plinth: 0 } };
    }
    case 'tower':
      if (variant === 0) return { name: '', size: [W * 0.72, D * 0.72], storeys: 4, storey: (H - 4.2) / 4, wall: 'plaster', roof: { type: 'flat', cover: 'concrete', parapet: 0 }, floors: 'concrete', rooms: false, facade: { bay: 2.6 }, front: { bay: 2.6, doors: ['door'] }, wings: [{ base: H - 4.2, size: [W, D], storey: 3, wall: 'concrete', facade: { window: 'strip', bay: 2.5, sill: 0.9, h: 1.7 }, rooms: false, roof: { type: 'flat', cover: 'felt', parapet: 0.9 } }] };
      if (variant === 1) return { name: '', at: [0, 0], base: H - 3.6, size: [W, D], storey: 2.3, wall: 'planks', facade: { window: 'open', bay: 3.2, sill: 1, h: 0.9 }, rooms: false, floors: false, roof: { type: 'pyramid', cover: 'shingle', rise: 1.3 }, style: { plinth: 0 }, blocks: legs(W * 0.84, D * 0.84, H - 3.6, 'timber') };
      return { name: '', at: [0, 0], base: H * 0.55, size: [W * 0.92, D * 0.92], round: 10, storey: H * 0.34, wall: 'sheet_rust', facade: { window: 'none' }, rooms: false, floors: false, roof: { type: 'pyramid', cover: 'sheet_rust', rise: H * 0.1 }, style: { plinth: 0 }, blocks: legs(W * 0.6, D * 0.6, H * 0.55, 'sheet') };
    case 'silo': return variant === 0
      ? { name: '', size: [W, D], round: 10, storeys: 3, storey: (H - 1.4) / 3, wall: 'brick', facade: { window: 'none' }, floors: false, rooms: false, roof: { type: 'dome', cover: 'sheet', rise: 1.4 }, style: { cornice: false } }
      : { name: '', size: [W, D], round: 12, storeys: variant === 1 ? 4 : 2, storey: (H - 0.9) / (variant === 1 ? 4 : 2), wall: variant === 1 ? 'sheet' : 'sheet_rust', facade: { window: 'none' }, floors: false, rooms: false, roof: { type: 'pyramid', cover: 'sheet', rise: 0.9 }, style: { plinth: 0 } };
    case 'bunker': return { name: '', size: [W, D], storey: H - 0.1, thick: 0.95, wall: 'concrete', facade: { window: 'none' }, front: { window: 'strip', bay: 3.6, w: 2.1, h: 0.42, sill: 1.35 }, back: { window: 'none', doors: [{ kind: 'passage', w: 1.3, h: 2 }] }, rooms: false, floors: 'concrete', roof: { type: 'flat', cover: 'concrete', parapet: 0 }, style: { plinth: 0, cornice: false, gutters: false } };
  }
}
export const legs = (w: number, d: number, h: number, mat: 'timber' | 'sheet' | 'concrete'): NonNullable<BuildingSpec['blocks']> =>
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => ({ at: [(x * w) / 2, 0, (z * d) / 2] as const, size: [0.3, h, 0.3] as const, look: mat === 'concrete' ? 'column' as const : 'lattice' as const, mat, cuts: Math.max(1, Math.round(h / 3.5)) }));

const made = new Map<string, BuildingShape>();
export function classic(kind: ClassicKind, variant: number, half: V3): BuildingShape {
  const small = kind === 'house' || kind === 'ruin', h: V3 = small ? [step(half[0], [3.6, 4.4, 5.2, 6, 6.8, 7.5]), half[1] > 4.4 ? 4.9 : half[1] > 3.2 ? 3.9 : 2.6, step(half[2], [3.6, 4.2, 5])] : half;
  const key = `${kind}${variant}_${h.map((v) => Math.round(v * 10)).join('x')}`;
  let s = made.get(key);
  if (!s) made.set(key, (s = defineBuilding({ ...spec(kind, variant, h), name: key, kind: kind satisfies PropKind })));
  return s;
}

const WALL_TINTS = [0xffffff, 0xf3e6c8, 0xe8d3a6, 0xead9cf, 0xd9dcd2, 0xe2c9a4, 0xf0ede2, 0xcfd6d8] as const, ROOF_TINTS = [0xffffff, 0xe9d8cf, 0xd8c8bd, 0xf2e2d2, 0xc9c0ba] as const, PAINTS = [0x5d7a5c, 0x6b4a35, 0x3f5a6b, 0x7c2f28, 0x8b8472, 0x34493c, 0xb8ad94] as const;
export function skinOf(seed: number): Skin {
  const k = (Math.imul(seed + 1, 2654435761) >>> 0) % 100003;
  return { wall: WALL_TINTS[k % 8], roof: ROOF_TINTS[(k >> 3) % 5], paint: PAINTS[(k >> 5) % 7] };
}
