import { classic, defineBuilding, legs, type BlockSpec, type BuildingShape, type BuildingSpec, type Skin } from '../../structures/index.ts';

const LIME = 0xf4f0e6, STONE = 0xd8ccb2, SEA_BLUE = 0x2f6b8f;
const lime = { wall: LIME, trim: 0xe9e2d2, paint: SEA_BLUE, plinth: 0.5, gutters: false, lived: true } as const;
const terraceRoof = { type: 'flat', cover: 'plaster', parapet: 0.8 } as const, tiled = { type: 'gable', cover: 'tile', pitch: 19, over: 0.35, chimneys: 1 } as const;
const small = { window: 'casement', bay: 3.2, w: 0.95, h: 1.35, skip: 0.18, shutters: true } as const, blind = { window: 'casement', bay: 3.4, w: 0.85, h: 1.2, skip: 0.74, shutters: true } as const;
const base = { wall: 'limewash', grain: 'coarse', rooms: false, floors: 'concrete' } as const;

const HOUSES: Record<string, BuildingSpec> = {
  casa: { ...base, grain: 'bulk', name: 'casa', size: [9, 8.6], storeys: 2, storey: 2.9, roof: terraceRoof, facade: blind, front: { ...small, doors: [{ kind: 'door', at: 0.3 }], balcony: 0.4 }, style: lime },
  casa3: { ...base, grain: 'bulk', name: 'casa3', size: [9.6, 8.6], storeys: 3, storey: 2.8, roof: terraceRoof, facade: blind, front: { ...small, balcony: 0.6, doors: [{ kind: 'double', at: 0.7 }] }, style: lime },
  tetto: { ...base, grain: 'bulk', name: 'tetto', size: [10, 8.6], storeys: 2, storey: 2.9, roof: tiled, facade: blind, front: { ...small, doors: ['door'] }, style: lime },
  arco: { ...base, name: 'arco', size: [10.5, 8.8], storeys: 2, storey: 2.9, ground: 3.2, roof: terraceRoof, facade: blind, front: { ...small, window: 'arch', bay: 3.4, shutters: false, ground: { window: 'openarch', bay: 3.4, w: 2.3 } }, style: lime },
  duo: {
    ...base, name: 'duo', size: [9, 8.6], at: [-4.4, 0], storeys: 2, storey: 2.9, roof: terraceRoof, facade: blind, front: { ...small, doors: [{ kind: 'door', at: 0.35 }], balcony: 0.4 }, left: { window: 'none' }, style: lime,
    wings: [{ at: [4.6, 0.5], size: [9, 9.2], storeys: 3, storey: 2.8, wall: 'limewash', roof: tiled, facade: blind, front: { ...small, balcony: 0.5, doors: [{ kind: 'double', at: 0.6 }] }, right: { window: 'none' }, floors: 'concrete', rooms: false }],
  },
  trio: {
    ...base, name: 'trio', size: [8.4, 8.8], at: [0, 0.4], storeys: 3, storey: 2.8, roof: terraceRoof, facade: { window: 'none' }, front: { ...small, balcony: 0.5, doors: ['door'] }, style: lime,
    wings: [
      { at: [-8.6, 0], size: [8.8, 8.2], storeys: 2, storey: 2.9, wall: 'limewash', roof: tiled, facade: blind, left: { window: 'none' }, front: { ...small, doors: [{ kind: 'door', at: 0.7 }] }, floors: 'concrete', rooms: false },
      { at: [8.4, -0.4], size: [8.4, 7.6], storeys: 2, storey: 2.7, wall: 'limewash', roof: { type: 'dome', cover: 'plaster', rise: 2.4 }, facade: blind, right: { window: 'none' }, front: { ...small, doors: [{ kind: 'door', at: 0.3 }] }, floors: 'concrete', rooms: false },
    ],
  },
  scala: {
    ...base, name: 'scala', size: [11, 8.4], storeys: 1, storey: 3, at: [0, 0], roof: { type: 'flat', cover: 'plaster', parapet: 0.9 }, facade: blind, front: { ...small, doors: [{ kind: 'gate', at: 0.25, w: 2.6, h: 2.5 }] }, style: lime,
    wings: [{ at: [1.6, -1.2], base: 3, size: [7.6, 6], storeys: 1, storey: 2.8, wall: 'limewash', roof: tiled, facade: blind, front: { ...small, doors: ['door'] }, floors: false, rooms: false }],
    blocks: [0, 1, 2, 3].map((k) => ({ at: [6.1, 0, 3.6 - k * 1.1], size: [1.2, 0.7 + k * 0.75, 1.1], look: 'box', mat: 'plaster', tint: LIME }) satisfies BlockSpec),
  },
  loggia: {
    ...base, name: 'loggia', size: [13, 9.4], storeys: 2, storey: 3, ground: 3.4, roof: { type: 'hip', cover: 'tile', pitch: 20, over: 0.5, chimneys: 1 }, facade: { ...small, window: 'tall', bay: 3.6 }, front: { window: 'openarch', bay: 3.1, w: 2.1, h: 2.4, ground: { window: 'tall', bay: 3.4 }, doors: ['double'] }, style: { ...lime, wall: 0xf2dfb8, cornice: true },
  },
  palazzo: { ...base, name: 'palazzo', size: [18, 11], storeys: 3, storey: 3.2, ground: 4, roof: { type: 'hip', cover: 'tile', pitch: 20, over: 0.6, chimneys: 2 }, facade: { window: 'tall', bay: 3.4, shutters: true, skip: 0.1 }, front: { window: 'tall', bay: 3.4, shutters: true, balcony: 0.35, doors: ['portal'], ground: { window: 'shop', bay: 4.2 } }, style: { ...lime, wall: 0xf3e2bf, quoins: true, cornice: true, paint: 0x4d6b52 } },
  portico: { ...base, name: 'portico', size: [20, 10], storeys: 3, storey: 3, ground: 4.2, roof: { type: 'gable', cover: 'tile', pitch: 18, over: 0.5 }, facade: { window: 'tall', bay: 3.6, shutters: true, skip: 0.2 }, front: { window: 'tall', bay: 3.2, shutters: true, balcony: 0.2, ground: { window: 'openarch', bay: 3.2, w: 2.3, h: 3.2 } }, style: { ...lime, cornice: true, paint: 0x3f6a58 } },
  albergo: {
    ...base, name: 'albergo', size: [26, 11], storeys: 4, storey: 3, ground: 3.8, roof: terraceRoof, facade: { window: 'tall', bay: 4, skip: 0.2 }, front: { window: 'tall', bay: 3.2, balcony: 0.7, doors: ['portal'], ground: { window: 'shop', bay: 4.2 } }, style: { ...lime, wall: 0xf6ead2, cornice: true, paint: 0x2f6b8f },
    blocks: [-1, 0, 1].map((k) => ({ at: [k * 8.4, 2.7, 6.2], size: [7, 0.7, 1.4], look: 'awning', mat: 'timber', tint: 0x2f6b8f }) satisfies BlockSpec),
  },
  bottega: { ...base, name: 'bottega', size: [12, 9], storeys: 2, storey: 2.9, ground: 3.5, roof: tiled, facade: blind, front: { ...small, ground: { window: 'shop', bay: 3.8 }, doors: [{ kind: 'double', at: 0.5 }] }, style: { ...lime, paint: 0x7c3a2c }, blocks: [{ at: [-3.4, 2.6, 5.1], size: [3.6, 0.7, 1.3], look: 'awning', mat: 'timber', tint: 0xb5452f }, { at: [3.4, 2.6, 5.1], size: [3.6, 0.7, 1.3], look: 'awning', mat: 'timber', tint: 0xe0d6bc }] },
  torre: { ...base, grain: 'bulk', name: 'torre', size: [6.8, 8.8], storeys: 4, storey: 2.8, wall: 'stucco', roof: tiled, facade: blind, front: { ...small, bay: 2.6, skip: 0, balcony: 0.3, doors: [{ kind: 'door', at: 0.25 }] }, style: { ...lime, cornice: true } },
  altana: {
    ...base, grain: 'bulk', name: 'altana', size: [9.4, 8.8], storeys: 3, storey: 2.8, ground: 3.2, roof: terraceRoof, facade: blind, front: { ...small, window: 'tall', bay: 2.9, skip: 0.08, balcony: 0.45, doors: [{ kind: 'double', at: 0.5 }] }, style: { ...lime, cornice: true },
    wings: [{ at: [1.4, -1.2], base: 8.8, size: [5.4, 5], storeys: 1, storey: 2.7, wall: 'limewash', roof: { type: 'pyramid', cover: 'tile', rise: 1.3 }, facade: { window: 'openarch', bay: 2.5, w: 1.5, h: 2 }, floors: false, rooms: false }],
  },
  vicolo: { ...base, grain: 'bulk', name: 'vicolo', size: [7.6, 9], storeys: 3, storey: 2.9, ground: 3.4, wall: 'plaster_worn', roof: { type: 'gable', cover: 'tile', axis: 'z', pitch: 21, over: 0.4 }, facade: blind, front: { ...small, bay: 2.7, skip: 0, balcony: 0.5, doors: [{ kind: 'door', at: 0.8 }], ground: { window: 'shop', bay: 4, w: 2.3 } }, style: lime, blocks: [{ at: [-1.2, 2.75, 5.15], size: [3.2, 0.7, 1.4], look: 'awning', mat: 'timber', tint: 0xc8a24a }] },
  corallo: { ...base, grain: 'bulk', name: 'corallo', size: [12.5, 9.2], storeys: 4, storey: 2.9, ground: 3.6, wall: 'stucco', roof: { type: 'hip', cover: 'tile', pitch: 20, over: 0.5, chimneys: 2 }, facade: { ...small, skip: 0.5 }, front: { ...small, window: 'tall', bay: 2.9, skip: 0.05, balcony: 0.55, doors: [{ kind: 'double', at: 0.35 }], ground: { window: 'arch', bay: 3.6, w: 1.7 } }, style: { ...lime, cornice: true, quoins: true } },
  nonna: {
    ...base, grain: 'bulk', name: 'nonna', size: [10.4, 8.4], storeys: 2, storey: 2.8, wall: 'fieldstone', upper: 'plaster_worn', roof: { ...tiled, pitch: 22 }, facade: blind, front: { ...small, bay: 2.8, skip: 0.1, doors: [{ kind: 'gate', at: 0.75, w: 2.3, h: 2.3 }] }, style: { ...lime, trim: STONE },
    wings: [{ at: [6.9, 0.8], size: [3.6, 6.2], storeys: 3, storey: 2.7, wall: 'plaster', roof: { type: 'shed', cover: 'tile', pitch: 14, over: 0.3 }, facade: blind, left: { window: 'none' }, front: { ...small, bay: 2.6, skip: 0 }, floors: 'concrete', rooms: false }],
  },
  terrazza: {
    ...base, grain: 'bulk', name: 'terrazza', size: [11.4, 9], storeys: 2, storey: 2.9, ground: 3.4, wall: 'plaster', roof: terraceRoof, facade: blind, front: { ...small, bay: 2.8, balcony: 0.3, doors: [{ kind: 'double', at: 0.3 }], ground: { window: 'openarch', bay: 3.6, w: 2.4 } }, style: lime,
    blocks: [...[-4.6, 0, 4.6].flatMap((x) => [-0.4, 3.6].map((z) => ({ at: [x, 6.5, z], size: [0.16, 2.3, 0.16], look: 'column', mat: 'timber' }) satisfies BlockSpec)), ...[-4.6, -2.3, 0, 2.3, 4.6].map((x) => ({ at: [x, 8.8, 1.6], size: [0.14, 0.14, 5.2], look: 'beam', mat: 'timber' }) satisfies BlockSpec)],
  },
  rovina: { ...base, name: 'rovina', size: [11, 9], storeys: 3, storey: 2.9, roof: tiled, facade: blind, front: { ...small, doors: ['door'], balcony: 0.4 }, style: { ...lime, wall: 0xe6dcc8 }, ruin: 0.55 },
  rovina2: { ...base, name: 'rovina2', size: [15, 9], storeys: 2, storey: 3, roof: terraceRoof, facade: blind, front: { ...small, doors: ['double'] }, style: { ...lime, wall: 0xe9dfd0 }, ruin: 0.6 },
};

const CHURCH: BuildingSpec = {
  name: 'duomo', kind: 'church', size: [13, 20], at: [0, 2], storey: 9.5, wall: 'limewash', grain: 'coarse', rooms: false, floors: false, thick: 0.6, roof: { type: 'gable', cover: 'tile', pitch: 24, axis: 'z', chimneys: 0 }, facade: { window: 'arch', bay: 5, w: 1.3, h: 2.6, sill: 5 }, front: { window: 'arch', bay: 3.7, w: 1.3, h: 2.4, sill: 5.6, doors: [{ kind: 'portal', at: 0.5 }] }, style: { ...lime, cornice: true, quoins: true, trim: 0xd9cba6, paint: 0x5a3d2a },
  blocks: [
    { at: [0, 0, 13.6], size: [9, 0.5, 3.2], look: 'box', mat: 'stone', tint: STONE }, { at: [0, 0.5, 13], size: [6.4, 0.4, 2], look: 'box', mat: 'stone', tint: STONE },
    ...[-6.1, -3.4, 3.4, 6.1].map((x) => ({ at: [x, 0, 12.25] as const, size: [0.8, 9.3, 0.5] as const, look: 'box' as const, mat: 'stone' as const, tint: 0xe6d9bb })),
    { at: [0, 5, 12.3], size: [13.2, 0.45, 0.7], look: 'box', mat: 'stone', tint: 0xe6d9bb }, { at: [0, 9.3, 12.3], size: [13.6, 0.5, 0.8], look: 'box', mat: 'stone', tint: 0xe6d9bb },
    { at: [0, 12.6, 11.8], size: [0.22, 2, 0.22], look: 'box', mat: 'stone', tint: STONE }, { at: [0, 13.6, 11.8], size: [1.1, 0.22, 0.22], look: 'box', mat: 'stone', tint: STONE },
  ],
  wings: [
    { at: [0, -13], size: [12, 11], storey: 11, wall: 'limewash', facade: { window: 'arch', bay: 5, w: 1.3, h: 2.6, sill: 6 }, front: false, rooms: false, floors: false, roof: { type: 'flat', cover: 'plaster', parapet: 0.5 }, thick: 0.6 },
    { at: [0, -13], base: 11, size: [9.4, 9.4], round: 12, storey: 3.6, wall: 'limewash', facade: { window: 'arch', bay: 2, w: 0.9, h: 1.8, sill: 1 }, rooms: false, floors: false, roof: { type: 'dome', cover: 'tile', rise: 5 } },
    { at: [-9.4, 8.6], size: [5.6, 5.6], storeys: 5, storey: 4.4, ground: 6, wall: 'limewash', facade: { window: 'openarch', bay: 4, w: 1.7, h: 2.7, sill: 0.8, ground: { window: 'slit', bay: 4 } }, front: { window: 'openarch', bay: 4, w: 1.7, h: 2.7, sill: 0.8, ground: { window: 'slit', bay: 4 }, doors: ['door'] }, rooms: false, floors: 'concrete', roof: { type: 'dome', cover: 'tile', rise: 3.2 }, thick: 0.6 },
  ],
};
const ABBEY: BuildingSpec = {
  name: 'abbey', kind: 'church', size: [10, 22], storey: 8.6, wall: 'fieldstone', grain: 'coarse', rooms: false, floors: false, thick: 0.75, roof: { type: 'gable', cover: 'tile', pitch: 26, axis: 'z', chimneys: 0 }, facade: { window: 'lancet', bay: 5.4, h: 3 }, front: { window: 'none', doors: ['portal'] }, style: { quoins: true, trim: STONE, paint: 0x5a3d2a, gutters: false },
  wings: [{ at: [7.2, 7.4], size: [5, 5], storeys: 4, storey: 4.6, wall: 'fieldstone', facade: { window: 'openarch', bay: 3.4, w: 1.5, h: 2.6, sill: 1, ground: { window: 'slit', bay: 3.4 } }, rooms: false, floors: 'timber', roof: { type: 'pyramid', cover: 'tile', rise: 2.2 }, thick: 0.7 }],
};
const cloister = (name: string, w: number): BuildingSpec => ({ name, kind: 'church', size: [w, 8.4], storeys: 2, storey: 3.1, ground: 3.7, wall: 'fieldstone', upper: 'limewash', grain: 'coarse', rooms: false, floors: 'timber', roof: { type: 'gable', cover: 'tile', pitch: 20, over: 0.5, chimneys: 1 }, facade: { window: 'small', bay: 4 }, front: { window: 'small', bay: 3.6, ground: { window: 'openarch', bay: 3.6, w: 2.5, h: 3 } }, back: { window: 'small', bay: 3.8, sill: 1.5, doors: [{ kind: 'door', at: 0.3 }] }, style: { wall: 0xf0e6cf, trim: STONE, paint: 0x5a3d2a, gutters: false } });
const curtain = (name: string, w: number, h: number): BuildingSpec => ({ name, kind: 'ruin', size: [w, 2.4], storey: h, wall: 'ashlar', grain: 'coarse', rooms: false, floors: false, thick: 1, facade: { window: 'none' }, roof: { type: 'flat', cover: 'concrete', parapet: 1.1, battlements: true }, style: { trim: STONE, plinth: 0, cornice: false, gutters: false } });

const WORKS: Record<string, BuildingSpec> = {
  magazzino: { name: 'magazzino', kind: 'barn', size: [38, 15], storey: 6.4, wall: 'limewash', grain: 'coarse', rooms: false, floors: false, roof: { type: 'gable', cover: 'tile', pitch: 20, over: 0.4, chimneys: 0 }, facade: { window: 'arch', bay: 6, w: 1.8, h: 2, sill: 3.4 }, front: { window: 'arch', bay: 6, w: 1.8, h: 2, sill: 3.4, doors: [{ kind: 'gate', at: 0.2 }, { kind: 'gate', at: 0.5 }, { kind: 'gate', at: 0.8 }] }, back: { window: 'arch', bay: 6, w: 1.8, h: 2, sill: 3.4, doors: [{ kind: 'gate', at: 0.35 }] }, style: { wall: 0xe7c9a0, trim: 0xe4dac4, quoins: true, paint: 0x3c5a50 } },
  shed: { name: 'shed', kind: 'hangar', size: [32, 17], storey: 6.2, wall: 'sheet', grain: 'coarse', rooms: false, floors: false, roof: { type: 'gable', cover: 'sheet', pitch: 12, chimneys: 0 }, facade: { window: 'strip', bay: 6, sill: 4, h: 1.1 }, front: { window: 'strip', bay: 6, sill: 4, h: 1.1, doors: [{ kind: 'roller', at: 0.25, w: 4.8, h: 4.6 }, { kind: 'roller', at: 0.72, w: 4.8, h: 4.6 }] }, back: { window: 'strip', bay: 6, sill: 4, h: 1.1, doors: [{ kind: 'roller', w: 4.8, h: 4.6 }] }, style: { wall: 0x8fa9ad, plinth: 0.9 } },
  dogana: {
    name: 'dogana', size: [20, 11], storeys: 2, storey: 3.4, ground: 4.2, wall: 'limewash', grain: 'coarse', rooms: false, floors: 'concrete', roof: { type: 'hip', cover: 'tile', pitch: 20, over: 0.6, chimneys: 1 }, facade: { window: 'tall', bay: 3.6, shutters: true }, front: { window: 'tall', bay: 3.6, doors: ['portal'], ground: { window: 'arch', bay: 3.6 } }, style: { wall: 0xe9b98e, trim: 0xf0e8d6, quoins: true, cornice: true, paint: 0x3c5a50 },
    wings: [{ at: [0, 0], base: 7.6, size: [5, 5], storeys: 2, storey: 3.6, wall: 'limewash', facade: { window: 'arch', bay: 3.4 }, rooms: false, floors: 'concrete', roof: { type: 'pyramid', cover: 'tile', rise: 1.8 } }],
  },
  pescheria: { name: 'pescheria', kind: 'barn', size: [26, 13], storey: 4.8, wall: 'brick', grain: 'coarse', rooms: false, floors: false, roof: { type: 'gable', cover: 'tile', pitch: 20, over: 0.8, chimneys: 0 }, facade: { window: 'openarch', bay: 4.2, w: 3, h: 3.6 }, style: { trim: STONE, plinth: 0 } },
  squero: { name: 'squero', kind: 'barn', size: [17, 10], storey: 5, wall: 'planks', grain: 'coarse', rooms: false, floors: false, roof: { type: 'gable', cover: 'sheet_rust', pitch: 24, chimneys: 0 }, facade: { window: 'small', bay: 4.2, sill: 2 }, left: { window: 'none', doors: [{ kind: 'passage', w: 6, h: 4.4 }] }, style: { wall: 0x9db4b4, plinth: 0 } },
  capitaneria: {
    name: 'capitaneria', size: [12, 8], storeys: 2, storey: 3, wall: 'limewash', grain: 'coarse', rooms: false, floors: 'concrete', roof: terraceRoof, facade: { window: 'strip', bay: 3.8, w: 2.4, h: 1.3 }, front: { window: 'strip', bay: 3.8, w: 2.4, h: 1.3, doors: ['door'] }, style: lime,
    wings: [{ at: [-3.4, 0], base: 6, size: [5, 6], storeys: 2, storey: 2.9, wall: 'limewash', facade: { window: 'strip', bay: 2.6, w: 2.1, h: 1.6, sill: 0.8 }, rooms: false, floors: 'concrete', roof: { type: 'flat', cover: 'concrete', parapet: 0.4, over: 0.5 } }],
    blocks: [{ at: [-3.4, 11.8, 0], size: [0.3, 6, 0.3], look: 'lattice', mat: 'sheet', cuts: 2 }],
  },
  silos: {
    name: 'silos', kind: 'tower', size: [9, 33], storeys: 3, storey: 8, wall: 'concrete', grain: 'coarse', rooms: false, floors: false, thick: 0.5, facade: { window: 'none' }, front: { window: 'none', doors: [{ kind: 'gate', w: 3.6, h: 4.2 }] }, roof: { type: 'flat', cover: 'concrete' }, style: { plinth: 0, trim: 0xcfc8b8 },
    wings: [{ at: [0, 0], base: 24, size: [6.4, 31], storey: 4.4, wall: 'concrete', facade: { window: 'strip', bay: 3.4, h: 1.4 }, rooms: false, floors: false, roof: { type: 'gable', cover: 'sheet', pitch: 12, chimneys: 0 } }, { at: [0, 13], base: 28.4, size: [6, 6], storey: 5, wall: 'concrete', facade: { window: 'small', bay: 3 }, rooms: false, floors: false, roof: { type: 'flat', cover: 'concrete', parapet: 0.5 } }],
    blocks: [-1, 1].flatMap((s) => [-2, -1, 0, 1, 2].map((k) => ({ at: [s * 5, 0, k * 6.5], size: [6.3, 24.6, 6.3], look: 'tank', mat: 'concrete', tint: 0xd8d0bf, cuts: 8, hp: 1.6 }) satisfies BlockSpec)),
  },
  cantina: { name: 'cantina', kind: 'barn', size: [19, 10], storey: 4.6, wall: 'fieldstone', grain: 'coarse', rooms: false, floors: false, roof: { type: 'gable', cover: 'tile', pitch: 22, chimneys: 1 }, facade: { window: 'small', bay: 4.4, sill: 2 }, front: { window: 'small', bay: 4.4, sill: 2, doors: ['gate'] }, style: { trim: STONE, paint: 0x5a3d2a, quoins: true } },
  masseria: {
    name: 'masseria', size: [14, 9], storeys: 2, storey: 2.9, wall: 'fieldstone', upper: 'limewash', grain: 'bulk', rooms: false, floors: 'timber', roof: tiled, facade: { window: 'small', bay: 3.6, skip: 0.2 }, front: { ...small, doors: [{ kind: 'double', at: 0.4 }] }, style: { wall: 0xf0e4cc, trim: STONE, paint: 0x5b6b4a },
    wings: [{ at: [10.4, -0.8], size: [7, 7.4], storey: 3, wall: 'fieldstone', roof: tiled, facade: { window: 'small', bay: 3.8 }, right: false, front: { window: 'none', doors: [{ kind: 'gate', w: 2.8, h: 2.5 }] }, floors: false, rooms: false }],
  },
  pagliara: { name: 'pagliara', kind: 'barn', size: [6.4, 5.2], storey: 2.6, wall: 'fieldstone', grain: 'coarse', rooms: false, floors: false, roof: { type: 'gable', cover: 'tile', pitch: 22, chimneys: 0 }, facade: { window: 'none' }, front: { window: 'none', doors: ['door'] }, style: { trim: STONE } },
  cappella: { name: 'cappella', kind: 'church', size: [6, 9], storey: 4.4, wall: 'limewash', grain: 'coarse', rooms: false, floors: false, roof: { type: 'barrel', cover: 'plaster', axis: 'z', rise: 1.7 }, facade: { window: 'lancet', bay: 5, w: 0.8, h: 1.3, sill: 2 }, front: { window: 'none', doors: [{ kind: 'portal', w: 1.6, h: 2.7 }] }, style: { ...lime, paint: 0x6b4a32 }, blocks: [{ at: [-0.9, 6.1, 4.2], size: [0.4, 1.9, 0.6], look: 'box', mat: 'plaster', tint: LIME }, { at: [0.9, 6.1, 4.2], size: [0.4, 1.9, 0.6], look: 'box', mat: 'plaster', tint: LIME }, { at: [0, 8, 4.2], size: [2.5, 0.5, 0.7], look: 'box', mat: 'plaster', tint: LIME }] },
  lido: { name: 'lido', kind: 'barn', size: [22, 7], storey: 3.4, wall: 'planks', grain: 'coarse', rooms: false, floors: false, roof: { type: 'flat', cover: 'felt', parapet: 0.3, over: 0.9 }, facade: { window: 'shop', bay: 3.8 }, back: { window: 'small', bay: 4, doors: ['door'] }, style: { wall: 0xe8eef0, paint: SEA_BLUE, plinth: 0 } },
};

const LIGHT: BuildingSpec = {
  name: 'faro', kind: 'tower', size: [7, 7], round: 14, taper: 0.66, storeys: 6, storey: 4, wall: 'limewash', thick: 0.7, grain: 'coarse', rooms: false, floors: 'concrete', facade: { window: 'slit', bay: 2 }, front: { window: 'slit', bay: 2, doors: ['door'] }, roof: { type: 'flat', cover: 'concrete', parapet: 0.9, over: 0.8 }, style: { ...lime, plinth: 0.8, cornice: true },
  wings: [
    { at: [0, 0], base: 24.2, size: [2.9, 2.9], round: 10, storey: 2.7, wall: 'sheet', facade: { window: 'strip', bay: 0.8, w: 0.7, h: 1.9, sill: 0.4 }, rooms: false, floors: false, roof: { type: 'dome', cover: 'zinc', rise: 1.2 } },
    { at: [8.6, 0], size: [10.4, 7.6], storey: 3.4, wall: 'limewash', facade: small, front: { ...small, doors: ['door'] }, rooms: false, roof: tiled },
  ],
};
const HARBOUR_LIGHT: BuildingSpec = { name: 'fanale', kind: 'tower', size: [3, 3], round: 10, taper: 0.8, storeys: 2, storey: 3.4, wall: 'limewash', grain: 'coarse', rooms: false, floors: false, facade: { window: 'none' }, front: { window: 'none', doors: ['door'] }, roof: { type: 'dome', cover: 'zinc', rise: 1.1 }, style: { ...lime, wall: 0xb8352c } };
const KEEP: BuildingSpec = { name: 'torrione', kind: 'tower', size: [15, 15], round: 14, taper: 0.9, storeys: 3, storey: 4.2, wall: 'ashlar', thick: 1.2, grain: 'coarse', rooms: false, floors: 'concrete', facade: { window: 'slit', bay: 3 }, front: { window: 'slit', bay: 3, doors: [{ kind: 'archway', w: 2.6, h: 3.2 }] }, roof: { type: 'flat', cover: 'concrete', parapet: 1.5, battlements: true }, style: { trim: STONE, cornice: true, plinth: 1 } };

const steel = 0x86a9b8, wide = 11, deep = 9.6;
const CRANE: BuildingSpec = {
  name: 'gru', kind: 'tower', at: [0, 0], base: 11, size: [6.4, 5.2], storey: 3.4, wall: 'sheet', grain: 'coarse', facade: { window: 'strip', bay: 3, h: 1.1 }, rooms: false, floors: 'concrete', roof: { type: 'shed', cover: 'sheet', pitch: 8, chimneys: 0 }, style: { wall: steel, plinth: 0, gutters: false },
  blocks: [
    ...legs(wide, deep, 9.8, 'sheet').map((b) => ({ ...b, size: [0.9, 9.8, 0.9] as const, tint: steel, crushT: 90, hp: 3 })),
    ...[-1, 1].map((s) => ({ at: [0, 9.8, (s * deep) / 2] as const, size: [wide + 1.4, 1.2, 1] as const, look: 'beam' as const, mat: 'sheet' as const, tint: steel, hp: 3 })),
    ...[-1, 0, 1].map((s) => ({ at: [s * 2.6, 10.6, 0] as const, size: [0.8, 0.8, deep + 1] as const, look: 'beam' as const, mat: 'sheet' as const, tint: steel, hp: 2 })),
    ...[0, 1, 2, 3].map((k) => ({ at: [-4.6 - k * 4.4, 13.2 + k * 3.4, 0] as const, size: [1.3, 1.3, 5.9] as const, yaw: -Math.PI / 2, slope: 3.4 / 4.4, look: 'lattice' as const, mat: 'sheet' as const, tint: 0xc8a032, hp: 1.4 })),
    { at: [1.8, 14.6, 0], size: [0.7, 8.5, 0.7], look: 'lattice', mat: 'sheet', tint: steel, cuts: 2 },
    { at: [3.9, 11.2, 0], size: [2, 2.6, 3.6], look: 'box', mat: 'concrete', tint: 0x8a8a84 },
  ],
};

const shape = new Map<string, BuildingShape>();
const make = (s: BuildingSpec) => { let b = shape.get(s.name); if (!b) shape.set(s.name, (b = defineBuilding(s))); return b; };
export const house = (name: keyof typeof HOUSES): BuildingShape => make(HOUSES[name]!);
export const works = (name: keyof typeof WORKS): BuildingShape => make(WORKS[name]!);
export const landmark = { church: () => make(CHURCH), abbey: () => make(ABBEY), light: () => make(LIGHT), pierLight: () => make(HARBOUR_LIGHT), keep: () => make(KEEP), crane: () => make(CRANE), cloister: (w: number) => make(cloister(`chiostro${w}`, w)), curtain: (w: number, h: number) => make(curtain(`cinta${w}x${h}`, w, h)) };
export const bunker = (): BuildingShape => classic('bunker', 0, [4.6, 1.4, 3.6]);
export const airfield = { hangar: (v: number) => classic('hangar', v, [17, 6.5, 14]), tower: () => classic('tower', 0, [4, 9, 4]), hut: () => classic('barn', 2, [12, 3.2, 5]), tank: () => classic('silo', 2, [3.4, 3.6, 3.4]) };

const WALLS = [0xf3ede0, 0xf1e9d8, 0xf6f0e4, 0xe9c380, 0xe4aa85, 0xebb9a1, 0xefd5a2, 0xd5947e, 0xefcfb8, 0xf0deac, 0xc7cfc7, 0xe0b882, 0xe7b194, 0xcaceaf, 0xedca96] as const, ROOFS = [0xffffff, 0xf0dccb, 0xe0cbbb, 0xf6e6d6] as const, PAINTS = [0x2f6b8f, 0x3f6a58, 0x2f5f46, 0x6b4a35, 0x4d7a5c, 0x7c3a2c, 0x5a7f8c] as const;
export function skin(seed: number): Skin {
  const k = (Math.imul(seed + 7, 2654435761) >>> 0) % 100003;
  return { wall: WALLS[(seed * 4 + Math.floor(seed / 15)) % WALLS.length], roof: ROOFS[(k >> 4) % 4], paint: PAINTS[(k >> 6) % 7] };
}
