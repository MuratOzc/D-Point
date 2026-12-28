import { defineBuilding, legs, type BlockSpec, type BuildingSpec, type Facade, type Skin, type StyleSpec } from '../../structures/index.ts';

type Spec = Omit<BuildingSpec, 'name'>;
const big = (name: string, spec: Spec) => defineBuilding({ grain: 'coarse', rooms: false, ...spec, name });
const block = (name: string, spec: Spec) => defineBuilding({ grain: 'bulk', rooms: false, ...spec, name });
const shops: Facade = { window: 'shop', bay: 4.2, w: 2.6 }, DEEP = 10.4;

const grand = (w: number, storeys: number, o: Partial<BuildingSpec> = {}, front: Facade = {}): Spec => ({
  size: [w, 13], storeys, storey: 3.3, ground: 4.1, wall: 'stucco', roof: { type: 'mansard', cover: 'slate', rise: 3.4, dormers: Math.round(w / 6) },
  facade: { window: 'casement', bay: 3.6, skip: 0.2, shutters: false }, front: { window: 'tall', bay: 2.9, balcony: 0.18, doors: ['double'], ground: shops, ...front }, style: { quoins: true }, ...o,
});
const lodging = (w: number, storeys: number, o: Partial<BuildingSpec> = {}, front: Facade = {}): Spec => ({
  size: [w, DEEP], storeys, storey: 3.2, ground: 3.9, wall: 'stucco', roof: { type: 'hip', cover: 'slate', pitch: 38, dormers: 2 },
  facade: { window: 'casement', bay: 3.4, skip: 0.2, shutters: false }, front: { window: 'tall', bay: 2.7, balcony: 0.08, doors: ['double'], ground: { window: 'tall', bay: 2.7 }, ...front }, style: { quoins: true }, ...o,
});
const tenement = (w: number, storeys: number, o: Partial<BuildingSpec> = {}, front: Facade = {}): Spec => ({
  size: [w, DEEP], storeys, storey: 3, ground: 3.4, wall: 'brick', roof: { type: 'gable', cover: 'tile_dark', pitch: 36, dormers: 0 },
  facade: { window: 'casement', bay: 3.8, skip: 0.25, shutters: false }, front: { window: 'casement', bay: 2.8, shutters: false, doors: [{ kind: 'door', at: 0.3 }] }, ...o,
});
const gabled = (w: number, d: number, storeys: number, o: Partial<BuildingSpec> = {}): Spec => ({
  size: [w, d], storeys, storey: 2.9, ground: 3.5, wall: 'plaster_worn', roof: { type: 'gable', cover: 'tile', axis: 'z', pitch: 54, dormers: 0 },
  facade: { window: 'none' }, front: { window: 'casement', bay: 2.2, shutters: true, doors: [{ kind: 'door', at: 0.2 }], ground: { window: 'shop', bay: 3, w: 1.9 } }, back: { window: 'small', bay: 3, shutters: false }, ...o,
});
const facade = (w: number, storeys: number, wall: BuildingSpec['wall'], ruin: number): Spec => ({
  size: [w, 4.2], storeys, storey: 3.2, ground: 4, wall, roof: 'none', floors: false, back: false,
  facade: { window: 'none' }, front: { window: 'open', bay: 3, w: 1.15, h: 1.95, sill: 0.6, doors: ['archway'], ground: { window: 'open', bay: 3.8, w: 2.4, h: 2.6, sill: 0.3 } }, ruin, style: { cornice: true, quoins: true, gutters: false },
});
const slab = (o: Partial<BuildingSpec> = {}): Spec => ({
  size: [34, DEEP], storeys: 5, storey: 2.85, wall: 'concrete', upper: 'stucco', roof: { type: 'flat', cover: 'felt', parapet: 0.7 }, floors: 'concrete',
  facade: { window: 'none' }, front: { window: 'casement', bay: 3, w: 1.7, shutters: false, balcony: 0.14, doors: [{ kind: 'double', at: 0.25 }, { kind: 'double', at: 0.75 }] }, back: { window: 'casement', bay: 3, w: 1.4, shutters: false }, ...o,
});

const pipeway = (n: number, step: number): BlockSpec[] => {
  const at = (i: number) => (i - (n - 1) / 2) * step, out: BlockSpec[] = [];
  for (let i = 0; i < n; i++) {
    for (const z of [-1.2, 1.2]) out.push({ look: 'lattice', at: [at(i), 0, z], size: [0.4, 6.2, 0.4], cuts: 2, mat: 'sheet' });
    out.push({ look: 'beam', at: [at(i), 6.2, 0], size: [0.3, 0.3, 3], mat: 'sheet', tint: 0x5a463a });
  }
  for (let i = 0; i < n - 1; i++) for (const [z, d, tint] of [[-0.7, 1, 0x8a5a40], [0.7, 0.7, 0x6f7468]] as const) out.push({ look: 'pipe', at: [at(i + 0.5), 6.5, z], size: [step + 0.3, d, d], mat: 'sheet', tint });
  return out;
};

export const H = {
  grandA: block('grandA', grand(24, 5)),
  grandB: block('grandB', grand(18, 5, { wall: 'ashlar', upper: 'stucco', seed: 11, roof: { type: 'mansard', cover: 'zinc', rise: 3, dormers: 4 } }, { doors: [{ kind: 'portal', at: 0.5 }] })),
  grandR1: block('grandR1', grand(24, 5, { seed: 21, ruin: 0.38 })),
  grandR2: block('grandR2', grand(20, 5, { seed: 22, ruin: 0.55, wall: 'plaster_worn' })),
  grandCut: block('grandCut', grand(20, 5, { rooms: true, front: false, seed: 24, ruin: 0.2, roof: { type: 'mansard', cover: 'slate', rise: 3, dormers: 0 } })),
  grandSide: block('grandSide', grand(16, 5, { rooms: true, left: false, seed: 25, ruin: 0.18, wall: 'plaster_worn', upper: 'stucco' })),
  corner: block('corner', { size: [15, 15], storeys: 5, storey: 3.3, ground: 4.1, wall: 'ashlar', upper: 'stucco', roof: { type: 'mansard', cover: 'slate', rise: 3.2, dormers: 2 }, facade: { window: 'tall', bay: 3, balcony: 0.1, doors: ['double'], ground: shops }, style: { quoins: true } }),
  cornerR: block('cornerR', { size: [15, 15], storeys: 5, storey: 3.3, ground: 4.1, wall: 'ashlar', upper: 'stucco', roof: { type: 'mansard', cover: 'slate', rise: 3.2 }, facade: { window: 'tall', bay: 3, doors: ['double'], ground: shops }, ruin: 0.45, seed: 31, style: { quoins: true } }),

  lodgeA: block('lodgeA', lodging(22, 5)),
  lodgeB: block('lodgeB', lodging(17, 5, { seed: 12, wall: 'plaster_worn', roof: { type: 'gable', cover: 'slate', pitch: 40, dormers: 3 } }, { ground: shops })),
  lodgeC: block('lodgeC', lodging(27, 4, { seed: 13, wall: 'ashlar', upper: 'stucco', roof: { type: 'hip', cover: 'tile_dark', pitch: 36, dormers: 2 } }, { doors: [{ kind: 'passage', at: 0.5 }] })),
  lodgeR1: block('lodgeR1', lodging(22, 5, { seed: 14, ruin: 0.36 })),
  lodgeR2: block('lodgeR2', lodging(18, 5, { seed: 15, ruin: 0.52, wall: 'plaster_worn' })),
  lodgeR3: block('lodgeR3', lodging(25, 4, { seed: 16, ruin: 0.64 })),
  tenA: block('tenA', tenement(22, 4)),
  tenB: block('tenB', tenement(17, 4, { wall: 'brick_dark', seed: 41 }, { doors: [{ kind: 'gate', at: 0.75 }] })),
  tenC: block('tenC', tenement(25, 3, { seed: 42, upper: 'plaster_worn' })),
  tenR1: block('tenR1', tenement(22, 4, { ruin: 0.4, seed: 43 })),
  tenR2: block('tenR2', tenement(18, 4, { ruin: 0.6, seed: 44, wall: 'brick_dark' })),
  tenCut: block('tenCut', tenement(18, 4, { rooms: true, right: false, ruin: 0.2, seed: 45 })),
  frontA: block('frontA', facade(24, 4, 'stucco', 0.24)),
  frontB: block('frontB', facade(18, 5, 'brick', 0.32)),
  frontC: block('frontC', facade(24, 3, 'plaster_worn', 0.3)),
  gabA: block('gabA', gabled(8.5, DEEP, 3)),
  gabB: block('gabB', gabled(10, 12, 3, { wall: 'stone', upper: 'halftimber', seed: 51, roof: { type: 'halfhip', cover: 'tile', axis: 'z', pitch: 52, dormers: 0 } })),
  gabC: block('gabC', gabled(7.5, DEEP, 4, { wall: 'stucco', seed: 52 })),
  gabR1: block('gabR1', gabled(9, DEEP, 3, { ruin: 0.42, seed: 53 })),
  gabR2: block('gabR2', gabled(10, 12, 3, { ruin: 0.6, seed: 54, upper: 'halftimber' })),
  house: block('house', { size: [12, 10], storeys: 2, storey: 3, wall: 'stucco', roof: { type: 'hip', cover: 'tile', pitch: 38 }, facade: { window: 'casement', bay: 3, shutters: true }, front: { window: 'casement', bay: 3, shutters: true, doors: ['door'] } }),
  houseR: block('houseR', { size: [12, 10], storeys: 2, storey: 3, wall: 'plaster_worn', roof: { type: 'hip', cover: 'tile', pitch: 38 }, facade: { window: 'casement', bay: 3 }, front: { doors: ['door'] }, ruin: 0.5, seed: 61 }),
  villa: block('villa', { size: [15, DEEP], storeys: 2, storey: 3.4, wall: 'ashlar', upper: 'stucco', roof: { type: 'mansard', cover: 'slate', rise: 3 }, facade: { window: 'tall', bay: 3 }, front: { window: 'tall', bay: 3, doors: ['portal'], balcony: 0.2 }, style: { quoins: true } }),
  hut: block('hut', { size: [4.2, 3], storeys: 1, storey: 2.3, thick: 0.16, wall: 'planks', roof: { type: 'shed', cover: 'felt', pitch: 9 }, floors: false, facade: { window: 'none' }, front: { window: 'none', doors: ['door'] } }),
  shed: block('shed', { size: [14, 7], storeys: 1, storey: 3.2, wall: 'brick', roof: { type: 'gable', cover: 'sheet_rust' }, floors: false, facade: { window: 'none' }, front: { window: 'small', bay: 4, doors: ['gate'] } }),
  store26: block('store26', { size: [26, DEEP], storeys: 3, storey: 3.8, wall: 'brick', roof: { type: 'gable', cover: 'zinc', pitch: 26 }, facade: { window: 'arch', bay: 4.4, w: 1.6, h: 2.1 }, front: { window: 'arch', bay: 4.4, w: 1.6, h: 2.1, doors: [{ kind: 'gate', at: 0.25 }, { kind: 'gate', at: 0.75 }] } }),
  storeR: block('storeR', { size: [26, DEEP], storeys: 3, storey: 3.8, wall: 'brick_dark', roof: { type: 'gable', cover: 'zinc', pitch: 26 }, facade: { window: 'arch', bay: 4.4, w: 1.6, h: 2.1 }, front: { window: 'arch', bay: 4.4, w: 1.6, h: 2.1, doors: [{ kind: 'gate', at: 0.5 }] }, ruin: 0.45, seed: 71 }),
  hallS: block('hallS', { size: [34, 14], storeys: 1, storey: 6, wall: 'brick', roof: { type: 'gable', cover: 'sheet', pitch: 22 }, floors: false, facade: { window: 'strip', bay: 5.2, w: 3 }, front: { window: 'strip', bay: 5.2, w: 3, doors: [{ kind: 'roller', at: 0.3 }] } }),
  slab: block('slab', slab()),
  slabR: block('slabR', slab({ ruin: 0.42, seed: 81 })),

  bazaar: big('bazaar', { size: [38, 24], storeys: 4, storey: 4, ground: 5, wall: 'concrete', roof: { type: 'flat', cover: 'concrete', parapet: 1.2 }, floors: 'concrete', facade: { window: 'strip', bay: 5.2, w: 4.2, h: 2.2, ground: { window: 'shop', bay: 5.2, w: 4.2, h: 3.4 } }, front: { window: 'strip', bay: 5.2, w: 4.2, h: 2.2, doors: [{ kind: 'archway', at: 0.5, w: 6 }], ground: { window: 'shop', bay: 5.2, w: 4.2, h: 3.4 } }, ruin: 0.3, seed: 91 }),
  hotel: big('hotel', grand(34, 5, { seed: 92, size: [34, 14], ruin: 0.12, blocks: [{ look: 'sign', at: [0, 17.6, 7.3], size: [12, 1.5, 0.2] }] }, { balcony: 0.4, doors: [{ kind: 'portal', at: 0.5 }] })),
  bank: big('bank', { size: [24, 17], storeys: 3, storey: 4, ground: 5, wall: 'ashlar', roof: { type: 'flat', cover: 'concrete', parapet: 1.4 }, facade: { window: 'arch', bay: 3.6, w: 1.5, h: 2.6 }, front: { window: 'arch', bay: 3.6, w: 1.5, h: 2.6, doors: ['portal'] }, ruin: 0.15, seed: 93, style: { quoins: true } }),
  nave: big('nave', { kind: 'church', size: [34, 16], storeys: 1, storey: 12, wall: 'ashlar', thick: 0.9, roof: 'none', floors: false, facade: { window: 'lancet', bay: 5.4, w: 1.7, h: 7, sill: 2.4 }, right: false, ruin: 0.3, seed: 94, style: { quoins: true } }),
  steeple: big('steeple', { kind: 'church', size: [9.5, 9.5], storeys: 5, storey: 6.2, wall: 'ashlar', thick: 0.9, roof: { type: 'pyramid', cover: 'slate', rise: 13 }, floors: 'timber', facade: { window: 'lancet', bay: 8, w: 1.4, h: 3.4, sill: 1.6 }, front: { window: 'lancet', bay: 8, w: 1.4, h: 3.4, sill: 1.6, doors: ['portal'] }, ruin: 0.14, seed: 95, style: { quoins: true } }),

  shedD: big('shedD', { kind: 'hangar', open: true, size: [96, 40], storeys: 1, storey: 9, wall: 'brick', thick: 0.6, floors: false, roof: { type: 'barrel', cover: 'glass', rise: 10 }, left: false, right: false, facade: { window: 'openarch', bay: 8, w: 4.6, h: 6.4 }, back: { window: 'openarch', bay: 8, w: 4.6, h: 6.4, doors: [{ kind: 'archway', at: 0.5, w: 13, h: 7.6 }] }, ruin: 0.02, seed: 101, style: { cornice: true } }),
  headN: big('headN', { size: [34, 15], storeys: 3, storey: 4.2, ground: 5.4, wall: 'ashlar', roof: { type: 'hip', cover: 'zinc', pitch: 24 }, facade: { window: 'arch', bay: 4, w: 1.9, h: 2.8 }, front: { window: 'arch', bay: 4, w: 1.9, h: 2.8, doors: [{ kind: 'portal', at: 0.5 }], ground: { window: 'arch', bay: 4, w: 2.2, h: 3.7, sill: 0.4 } }, ruin: 0.22, seed: 102, style: { quoins: true } }),
  headS: big('headS', { size: [34, 15], storeys: 3, storey: 4.2, ground: 5.4, wall: 'ashlar', roof: { type: 'hip', cover: 'zinc', pitch: 24 }, facade: { window: 'arch', bay: 4, w: 1.9, h: 2.8 }, front: { window: 'arch', bay: 4, w: 1.9, h: 2.8, doors: [{ kind: 'portal', at: 0.5 }], ground: { window: 'arch', bay: 4, w: 2.2, h: 3.7, sill: 0.4 } }, ruin: 0.5, seed: 103, style: { quoins: true } }),
  clock: big('clock', { size: [8.5, 8.5], storeys: 6, storey: 5.4, wall: 'ashlar', thick: 0.75, roof: { type: 'pyramid', cover: 'zinc', rise: 7 }, floors: 'timber', facade: { window: 'arch', bay: 7.6, w: 1.5, h: 2.6 }, front: { window: 'arch', bay: 7.6, w: 1.5, h: 2.6, doors: ['portal'] }, style: { quoins: true } }),

  casting: big('casting', { size: [54, 35], storeys: 1, storey: 7.5, wall: 'brick', floors: false, roof: { type: 'sawtooth', cover: 'zinc', teeth: 4, rise: 3 }, facade: { window: 'strip', bay: 6, w: 4, h: 3.4, sill: 1.6 }, front: { window: 'strip', bay: 6, w: 4, h: 3.4, sill: 1.6, doors: [{ kind: 'hangar', at: 0.3, w: 9, h: 6 }] }, ruin: 0.3, seed: 111 }),
  rolling: big('rolling', { kind: 'hangar', open: true, size: [72, 24], storeys: 1, storey: 8, wall: 'sheet_rust', floors: false, roof: { type: 'gable', cover: 'sheet_rust', pitch: 20 }, left: false, right: false, facade: { window: 'strip', bay: 6, w: 4.4, h: 2, sill: 4.4 }, back: { window: 'strip', bay: 6, w: 4.4, h: 2, sill: 4.4, doors: [{ kind: 'passage', at: 0.5, w: 12, h: 6 }] }, ruin: 0.32, seed: 112 }),
  boiler: big('boiler', { size: [24, 15], storeys: 2, storey: 7, wall: 'brick_dark', floors: false, roof: { type: 'flat', cover: 'concrete', parapet: 0.9 }, facade: { window: 'arch', bay: 5, w: 2.2, h: 4.4 }, front: { window: 'arch', bay: 5, w: 2.2, h: 4.4, doors: ['roller'] }, ruin: 0.2, seed: 113 }),
  chimneyA: big('chimneyA', { kind: 'tower', size: [5.4, 5.4], storeys: 8, storey: 5.6, round: 12, taper: 0.58, thick: 0.6, wall: 'brick', facade: { window: 'none' }, front: { window: 'none' }, floors: false, roof: 'none' }),
  chimneyB: big('chimneyB', { kind: 'tower', size: [5.4, 5.4], storeys: 5, storey: 5.6, round: 12, taper: 0.72, thick: 0.6, wall: 'brick', facade: { window: 'none' }, front: { window: 'none' }, floors: false, roof: 'none', ruin: 0.08, seed: 114 }),
  furnace: big('furnace', {
    kind: 'tower', size: [9, 9], round: 12, taper: 0.7, storeys: 4, storey: 5.5, wall: 'sheet_rust', thick: 0.5, facade: { window: 'none' }, front: { window: 'none' }, floors: false, roof: { type: 'pyramid', cover: 'sheet_rust', rise: 3 },
    wings: [{ at: [0, 13], size: [18, 15], storey: 7, wall: 'brick_dark', floors: false, roof: { type: 'gable', cover: 'sheet_rust', pitch: 24 }, facade: { window: 'strip', bay: 5, w: 3, sill: 3.4, h: 2 }, front: { window: 'none', doors: [{ kind: 'hangar', at: 0.5, w: 7, h: 5.4 }] }, right: { window: 'none', doors: [{ kind: 'roller', at: 0.5 }] } }],
    blocks: [...[-6.4, 0, 6.4].map((x) => ({ look: 'tank' as const, at: [x, 0, -9.6] as const, size: [5, 21, 5] as const, cuts: 4, mat: 'sheet' as const, tint: 0x6f4a38 })), ...[[-9, 1.5], [-9, -1.5]].map(([x, z]) => ({ look: 'lattice' as const, at: [x, 0, z] as const, size: [0.4, 22, 0.4] as const, cuts: 4, mat: 'sheet' as const })), { look: 'beam', at: [-6.6, 22, 0], size: [3.4, 0.4, 5.4], yaw: Math.PI / 2, mat: 'sheet' }],
    ruin: 0.1, seed: 115,
  }),
  pipes: big('pipes', { open: true, at: [30, 0], size: [5, 4.4], storey: 3.2, wall: 'brick_dark', roof: { type: 'flat', cover: 'concrete', parapet: 0.3 }, floors: false, facade: { window: 'none' }, front: { window: 'none', doors: ['door'] }, blocks: pipeway(7, 9), ruin: 0.06, seed: 117 }),
  gasholder: big('gasholder', {
    kind: 'tower', size: [26, 26], round: 16, storey: 5.2, wall: 'sheet_rust', thick: 0.4, facade: { window: 'none' }, front: { window: 'none' }, floors: false, roof: 'none',
    blocks: Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2, b = a + Math.PI / 12, R = 14.6, r = R * Math.cos(Math.PI / 12), chord = 2 * R * Math.sin(Math.PI / 12) + 0.3;
      return [
        { look: 'lattice' as const, at: [Math.sin(a) * R, 0, Math.cos(a) * R] as const, size: [1, 24, 1] as const, yaw: a, cuts: 3, mat: 'sheet' as const },
        ...[8, 16, 24].map((y) => ({ look: 'beam' as const, at: [Math.sin(b) * r, y, Math.cos(b) * r] as const, size: [0.24, 0.42, chord] as const, yaw: b + Math.PI / 2, mat: 'sheet' as const, tint: 0x5a463a })),
      ];
    }).flat(), ruin: 0.16, seed: 116,
  }),
  watertower: big('watertower', { kind: 'tower', at: [0, 0], base: 14, size: [9, 9], round: 12, storey: 6, wall: 'sheet_rust', facade: { window: 'none' }, front: { window: 'none' }, floors: false, roof: { type: 'pyramid', cover: 'zinc', rise: 2.6 }, blocks: legs(5.6, 5.6, 14, 'sheet') }),
} as const;
export type HouseId = keyof typeof H;

export interface Tints { wall: readonly number[]; roof: readonly number[]; trim: readonly number[]; paint: readonly number[]; }
const SLATE = [0x6d7078, 0x5a5d66, 0x7b776f], TILE = [0x9a5a44, 0x7f4a3a, 0x8d6250], STONE = [0xb9ad97, 0xa89c88, 0xc3baa6];
export const TINTS = {
  grand: { wall: [0xcfb98c, 0xb9a37a, 0xc7a98a, 0xa9ab94, 0xd3c6a4, 0xb58f78], roof: SLATE, trim: STONE, paint: [0x4d5a50, 0x5d4a3a, 0x3d4a58] },
  bahn: { wall: [0xbdb29c, 0xa79f90, 0xc4ab86, 0x9fa39a], roof: SLATE, trim: STONE, paint: [0x3c4148, 0x54453a] },
  brick: { wall: [0xffffff, 0xd9cfc6, 0xbfb3aa, 0xe8d6c6], roof: [0x6a5a55, 0x7a6257, 0x5b5a5e], trim: [0x9c9284, 0x8c857a], paint: [0x46564a, 0x5e3f34, 0x44505c] },
  old: { wall: [0xd8c08a, 0xc48f73, 0xb9b8a4, 0xd9cdb4, 0xa9b2b0, 0xc9a76a], roof: TILE, trim: [0xb3a68e, 0x8f8371], paint: [0x4a6350, 0x7a3f34, 0x3f5a6b, 0x6b5a3c] },
  quay: { wall: [0xb87f68, 0xcdb27c, 0x9aa8a4, 0xc9c0ac, 0xa8785a], roof: TILE, trim: STONE, paint: [0x3f5a4a, 0x6b3a30, 0x34485a] },
  villa: { wall: [0xd6c9a6, 0xc3a689, 0xb7bba8, 0xcfc4b4], roof: [...SLATE, ...TILE], trim: STONE, paint: [0x4b6656, 0x4a5a6a, 0x6b4a3a] },
  slab: { wall: [0xb9b2a2, 0xa9a698, 0xbfae92], roof: [0x55524e, 0x4a4a4c], trim: [0x96907f], paint: [0x5b6660, 0x6a5a48] },
} satisfies Record<string, Tints>;
export const skinFrom = (t: Tints, k: number): Skin => ({ wall: t.wall[k % t.wall.length], roof: t.roof[(k * 7 + 1) % t.roof.length], trim: t.trim[(k * 5) % t.trim.length], paint: t.paint[(k * 3 + 1) % t.paint.length] } satisfies Pick<StyleSpec, 'wall' | 'roof' | 'trim' | 'paint'>);
