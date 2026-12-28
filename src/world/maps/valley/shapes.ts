import { defineBuilding, legs, type BuildingShape, type BuildingSpec } from '../../structures/index.ts';

type House = Omit<BuildingSpec, 'name'>;
const cache = new Map<string, BuildingShape>();
const make = (name: string, spec: House) => () => {
  let s = cache.get(name);
  if (!s) cache.set(name, (s = defineBuilding({ rooms: false, ...spec, name })));
  return s;
};
const SIDE = { bay: 3.8, skip: 0.45 } as const;
const T = (spec: House): House => ({ facade: { bay: 3 }, left: SIDE, right: SIDE, back: { bay: 3.2, doors: [{ kind: 'door', at: 0.7 }] }, kind: 'house', ...spec, style: { lived: true, ...spec.style } });
const FRONT: House = { size: [9, 9], grain: 'coarse', left: { bay: 4.2, skip: 0.5 }, right: { bay: 4.2, skip: 0.5 }, back: { bay: 4, doors: [{ kind: 'door', at: 0.7 }] } };
const awning = (x: number, w: number, d: number, tint: number): NonNullable<House['blocks']>[number] => ({ at: [x, 2.7, d / 2 + 0.65], size: [w, 0.7, 1.4], look: 'awning', mat: 'timber', tint });

export const TOWN = [
  make('narrow', T({ size: [8, 9], storeys: 2, ground: 3.1, wall: 'plaster', roof: { type: 'gable', cover: 'tile', pitch: 46, axis: 'z' }, front: { bay: 2.8, doors: [{ kind: 'door', at: 0.3 }] } })),
  make('timbered', T({ size: [9.5, 9], storeys: 2, wall: 'stone', upper: 'halftimber', roof: { type: 'gable', cover: 'tile_dark', pitch: 50, dormers: 1 }, front: { bay: 2.6, doors: [{ kind: 'door', at: 0.5 }] } })),
  make('shop', T({ size: [10, 9], storeys: 2, ground: 3.4, wall: 'stucco', roof: { type: 'gable', cover: 'tile', pitch: 40 }, front: { bay: 2.8, doors: [{ kind: 'door', at: 0.5 }], ground: { window: 'shop', bay: 3.3 } }, style: { cornice: true } })),
  make('stonehouse', T({ size: [11, 8.5], storeys: 2, wall: 'fieldstone', roof: { type: 'gable', cover: 'slate', pitch: 44 }, front: { bay: 3, shutters: true, doors: [{ kind: 'door', at: 0.5 }] } })),
  make('gated', T({ size: [12, 9], storeys: 2, ground: 3.6, wall: 'plaster_worn', roof: { type: 'halfhip', cover: 'tile', pitch: 44 }, front: { bay: 3, doors: [{ kind: 'gate', at: 0.72 }, { kind: 'door', at: 0.25 }] } })),
  make('tall', T({ size: [12, 10], storeys: 3, ground: 3.4, storey: 2.8, wall: 'stucco', roof: { type: 'mansard', cover: 'slate' }, front: { bay: 2.9, balcony: 0.2, doors: [{ kind: 'double', at: 0.5 }] }, style: { quoins: true, cornice: true } })),
  make('cafe', T({ ...FRONT, size: [11, 9.5], storeys: 2, ground: 3.5, storey: 2.9, wall: 'limewash', roof: { type: 'mansard', cover: 'slate' }, front: { window: 'tall', bay: 2.6, shutters: true, balcony: 0.4, doors: [{ kind: 'double', at: 0.5 }], ground: { window: 'shop', bay: 3.4 } }, style: { wall: 0xf2dfb4, paint: 0x2f5a4a, cornice: true }, blocks: [awning(0, 8.6, 9.5, 0xa8423a)] })),
  make('baker', T({ ...FRONT, size: [8.4, 9], storeys: 3, ground: 3.3, storey: 2.7, wall: 'plaster', roof: { type: 'gable', cover: 'tile_dark', pitch: 48, axis: 'z' }, front: { bay: 2.5, shutters: true, doors: [{ kind: 'door', at: 0.2 }], ground: { window: 'shop', bay: 3.4 } }, style: { wall: 0xe8c39c, paint: 0x35606e }, blocks: [awning(1.2, 4.6, 9, 0xc8a24a)] })),
  make('brickhouse', T({ ...FRONT, size: [11.5, 9], storeys: 2, ground: 3.2, wall: 'brick', roof: { type: 'hip', cover: 'slate', pitch: 42, dormers: 2, chimneys: 2 }, front: { window: 'tall', bay: 2.7, shutters: true, doors: [{ kind: 'double', at: 0.5 }] }, style: { quoins: true, cornice: true, paint: 0xe6e0cf } })),
  make('colombage', T({ ...FRONT, size: [13, 9], storeys: 3, ground: 3, storey: 2.6, wall: 'fieldstone', upper: 'halftimber', roof: { type: 'gable', cover: 'tile', pitch: 50, dormers: 2, over: 0.6 }, front: { bay: 2.6, doors: [{ kind: 'door', at: 0.25 }, { kind: 'gate', at: 0.75, w: 2.4, h: 2.3 }] }, style: { paint: 0x6b2f2a } })),
  make('gablefront', T({ ...FRONT, size: [9, 10], storeys: 2, ground: 3.1, wall: 'brick', upper: 'halftimber', roof: { type: 'halfhip', cover: 'tile_dark', pitch: 52, axis: 'z', over: 0.5 }, front: { bay: 2.4, doors: [{ kind: 'door', at: 0.75 }] }, style: { paint: 0x4d6b52 } })),
  make('bourgeois', T({ ...FRONT, size: [12.5, 10], storeys: 2, ground: 3.6, storey: 3.2, wall: 'limewash', roof: { type: 'mansard', cover: 'slate' }, front: { window: 'tall', bay: 2.7, shutters: true, balcony: 0.2, doors: [{ kind: 'portal', at: 0.5 }] }, style: { wall: 0xf4ead6, paint: 0x4f7488, quoins: true, cornice: true } })),
  make('corner', T({ ...FRONT, size: [9.5, 9], storeys: 2, ground: 3.1, wall: 'plaster_worn', roof: { type: 'gable', cover: 'tile', pitch: 45, chimneys: 2 }, front: { bay: 2.6, shutters: true, doors: [{ kind: 'door', at: 0.5 }] }, style: { paint: 0x7a4a32 }, wings: [{ at: [6.6, 0.6], size: [4, 7], storeys: 1, storey: 2.9, wall: 'fieldstone', left: { window: 'none' }, facade: { bay: 3.4 }, front: { window: 'none', doors: [{ kind: 'gate', at: 0.5, w: 2.3, h: 2.2 }] }, floors: false, rooms: false, roof: { type: 'gable', cover: 'tile', pitch: 40, chimneys: 0 } }] })),
] as const;
export const RUINS = [
  make('ruinA', T({ size: [10, 9], storeys: 2, wall: 'brick', roof: { type: 'gable', cover: 'tile' }, front: { bay: 3, doors: ['door'] }, ruin: 0.5 })),
  make('ruinB', T({ size: [12, 9], storeys: 2, wall: 'stone', roof: { type: 'gable', cover: 'slate' }, front: { bay: 3, doors: ['door'] }, ruin: 0.62 })),
  make('ruinC', T({ size: [9, 8.5], storeys: 2, wall: 'plaster_worn', roof: { type: 'gable', cover: 'tile_dark' }, front: { bay: 3, doors: ['door'] }, ruin: 0.7 })),
] as const;
export const SQUARE = {
  hall: make('hall', { size: [17, 11], storeys: 2, storey: 3.2, ground: 3.6, wall: 'ashlar', roof: { type: 'hip', cover: 'slate', pitch: 40, dormers: 2 }, facade: { window: 'tall', bay: 3.2 }, front: { window: 'tall', bay: 2.9, doors: [{ kind: 'portal', at: 0.5 }], balcony: 0.15 }, left: SIDE, right: SIDE, style: { quoins: true, cornice: true }, wings: [{ at: [0, 0], base: 9.9, size: [3.2, 3.2], storey: 4.4, wall: 'planks', facade: { window: 'louvre', bay: 3 }, floors: false, rooms: false, roof: { type: 'pyramid', cover: 'slate', rise: 2.6 } }], kind: 'house' }),
  inn: make('inn', { size: [15, 10], storeys: 2, ground: 3.1, wall: 'stone', upper: 'halftimber', roof: { type: 'halfhip', cover: 'tile', pitch: 48, dormers: 2 }, facade: { bay: 3.4 }, front: { bay: 2.8, doors: [{ kind: 'double', at: 0.35 }] }, left: SIDE, right: SIDE, kind: 'house' }),
  school: make('school', { size: [19, 9], storeys: 1, storey: 3.8, wall: 'brick', roof: { type: 'gable', cover: 'tile_dark', pitch: 40 }, facade: { window: 'tall', bay: 3 }, front: { window: 'tall', bay: 3, doors: [{ kind: 'double', at: 0.5 }] }, left: SIDE, right: SIDE, kind: 'house' }),
};
export const FARM = {
  long: make('longhouse', { size: [19, 8], storeys: 1, storey: 3.3, wall: 'fieldstone', roof: { type: 'gable', cover: 'tile', pitch: 45, dormers: 2 }, facade: { window: 'small', bay: 3.4 }, front: { bay: 3.4, doors: [{ kind: 'door', at: 0.3 }, { kind: 'double', at: 0.75 }] }, left: SIDE, right: SIDE, style: { lived: true }, kind: 'house' }),
  cottage: make('cottage', { size: [11, 8], storeys: 1, storey: 3, wall: 'plaster_moss', roof: { type: 'gable', cover: 'thatch', pitch: 50 }, facade: { window: 'small', bay: 3.2 }, front: { bay: 3, doors: [{ kind: 'door', at: 0.5 }] }, left: SIDE, right: SIDE, style: { lived: true }, kind: 'house' }),
  barn: make('stonebarn', { size: [17, 10], storey: 4.6, wall: 'fieldstone', roof: { type: 'gable', cover: 'tile_dark', pitch: 42, chimneys: 0 }, floors: false, facade: { window: 'slit', bay: 4.2 }, front: { window: 'slit', bay: 4.2, doors: [{ kind: 'gate', at: 0.5 }] }, grain: 'coarse', kind: 'barn' }),
  timber: make('timberbarn', { size: [14, 9], storey: 4.2, wall: 'planks', roof: { type: 'gable', cover: 'shingle', pitch: 42, chimneys: 0 }, floors: false, facade: { window: 'none' }, front: { window: 'none', doors: [{ kind: 'gate', at: 0.5 }] }, grain: 'coarse', style: { plinth: 0.5 }, kind: 'barn' }),
  open: make('openshed', { size: [13, 6], storey: 3.4, wall: 'planks', roof: { type: 'shed', cover: 'sheet_rust', rise: 1.2, chimneys: 0 }, floors: false, facade: { window: 'none' }, front: false, grain: 'coarse', kind: 'barn' }),
  sty: make('sty', { size: [8, 4.4], storey: 2.2, wall: 'fieldstone', roof: { type: 'gable', cover: 'tile', pitch: 34, chimneys: 0 }, floors: false, facade: { window: 'none' }, front: { window: 'small', bay: 3, doors: [{ kind: 'door', at: 0.3 }] }, grain: 'coarse', kind: 'barn' }),
  dovecote: make('dovecote', { size: [4.4, 4.4], round: 12, storeys: 2, storey: 3, wall: 'fieldstone', facade: { window: 'none' }, front: { window: 'none', doors: ['door'] }, floors: false, roof: { type: 'pyramid', cover: 'tile', rise: 2.6 }, kind: 'tower' }),
  ruin: make('ruinbarn', { size: [15, 9], storey: 4.2, wall: 'fieldstone', roof: { type: 'gable', cover: 'tile', pitch: 42, chimneys: 0 }, floors: false, facade: { window: 'slit', bay: 4 }, front: { window: 'none', doors: [{ kind: 'gate', at: 0.5 }] }, ruin: 0.55, grain: 'coarse', kind: 'ruin' }),
};
const ARM = { look: 'sail', mat: 'timber', on: 'hub', hp: 0.35, crushT: 3 } as const, CANVAS = 0xb9ae93;
const SAILS: House['blocks'] = [
  { name: 'axle', look: 'beam', mat: 'timber', at: [0, 10.2, 3], size: [0.42, 0.5, 2.7] },
  { name: 'hub', look: 'box', mat: 'timber', at: [0, 9.95, 4.3], size: [0.9, 1, 0.34], on: 'axle' },
  { ...ARM, at: [0, 10.9, 4.35], size: [1.7, 7.6, 0.2], tint: CANVAS },
  { ...ARM, at: [0, 2.4, 4.35], size: [1.7, 7.6, 0.2] },
  { ...ARM, at: [-4.2, 9.6, 4.35], size: [7.6, 1.7, 0.2], tint: CANVAS },
  { ...ARM, at: [4.2, 9.6, 4.35], size: [7.6, 1.7, 0.2] },
];
export const LONE = {
  chapel: make('chapel', { size: [6.4, 10], storey: 4, wall: 'fieldstone', roof: { type: 'gable', cover: 'slate', pitch: 52, axis: 'z', chimneys: 0 }, floors: false, facade: { window: 'lancet', bay: 3.2, w: 0.8, h: 1.9, sill: 1.2 }, front: { window: 'none', doors: [{ kind: 'portal', at: 0.5 }] }, back: { window: 'none' }, kind: 'church' }),
  windmill: make('windmill', { size: [7.4, 7.4], round: 14, taper: 0.72, storeys: 3, storey: 3.4, wall: 'ashlar', facade: { window: 'slit', bay: 6 }, front: { window: 'small', bay: 6, doors: ['door'] }, floors: 'timber', roof: { type: 'pyramid', cover: 'shingle', rise: 3 }, kind: 'tower', blocks: SAILS }),
  station: make('substation', { size: [4, 4], storeys: 2, storey: 3.2, wall: 'brick', facade: { window: 'none' }, front: { window: 'none', doors: ['door'] }, floors: false, roof: { type: 'hip', cover: 'tile_dark', pitch: 40, chimneys: 0 }, kind: 'tower' }),
  hut: make('hut', { size: [5, 3.8], storey: 2.3, wall: 'planks', roof: { type: 'shed', cover: 'felt', rise: 0.7, chimneys: 0 }, floors: false, facade: { window: 'none' }, front: { window: 'small', bay: 2.6, doors: [{ kind: 'door', at: 0.3 }] }, grain: 'coarse', kind: 'barn' }),
};
export const PIT = {
  crusher: make('crusher', { size: [9, 8], storeys: 3, storey: 4, wall: 'concrete', roof: { type: 'shed', cover: 'sheet_rust', rise: 1.6, chimneys: 0 }, facade: { window: 'strip', bay: 5, w: 2.4, h: 1.2 }, front: { window: 'strip', bay: 5, w: 2.4, h: 1.2, doors: [{ kind: 'roller', at: 0.5 }] }, floors: 'concrete', grain: 'coarse', kind: 'tower' }),
  bunker: make('hopper', { base: 4.2, size: [7, 5], storey: 3.4, wall: 'sheet_rust', facade: { window: 'none' }, floors: false, roof: 'none', blocks: legs(6, 4, 4.2, 'concrete'), style: { plinth: 0 }, kind: 'silo' }),
  shed: make('pitshed', { size: [24, 13], storey: 4.6, wall: 'sheet', roof: { type: 'gable', cover: 'sheet_rust', pitch: 20, chimneys: 0 }, floors: false, facade: { window: 'strip', bay: 6, sill: 2.4, h: 1.1 }, front: { window: 'strip', bay: 6, sill: 2.4, h: 1.1, doors: [{ kind: 'hangar', at: 0.5, w: 8, h: 4.2 }] }, grain: 'coarse', kind: 'hangar' }),
  office: make('office', { size: [12, 7], storeys: 1, storey: 3, wall: 'brick', roof: { type: 'gable', cover: 'tile_dark', pitch: 32 }, facade: { bay: 3.4 }, front: { bay: 3, doors: [{ kind: 'door', at: 0.35 }] }, kind: 'house' }),
};
