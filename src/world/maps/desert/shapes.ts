import { defineBuilding, type BuildingShape, type BuildingSpec, type Skin } from '../../structures/index.ts';

const make = (name: string, spec: Omit<BuildingSpec, 'name'>) => defineBuilding({ name: `q_${name}`, grain: 'coarse', rooms: false, ...spec });
const MUD = 0xf0f2fa, small = { window: 'small', bay: 2.9, skip: 0.2 } as const, blind = { window: 'none' } as const;
const side = { ...small, skip: 0.35, ground: { window: 'small', bay: 3.9, sill: 1.5, skip: 0.2 } } as const;
type Extra = Partial<Omit<BuildingSpec, 'name' | 'size'>>;
type Blocks = NonNullable<BuildingSpec['blocks']>;
const poles = (w: number, d: number, top: number, n: number): Blocks => Array.from({ length: n }, (_, i) => ({ look: 'beam', at: [((i + 0.5) / n - 0.5) * (w - 1), top, d / 2 + 0.18], size: [0.17, 0.17, 1.1] }));
const cloth = (x: number, d: number, tint: number, w = 2.8): Blocks[number] => ({ look: 'awning', at: [x, 2.6, d / 2 + 0.75], size: [w, 1, 1.5], tint });

const house = (name: string, w: number, d: number, storeys: number, door: number, o: Extra = {}) => make(name, {
  size: [w, d], storeys, storey: 3, ground: 3.3, wall: 'adobe', floors: storeys > 1 ? 'timber' : false, roof: { type: 'flat', cover: 'adobe', parapet: 0.8 },
  front: { ...small, doors: [{ kind: 'door', at: door }], ground: { window: 'slit', bay: 4.2 } }, back: { ...small, ground: blind }, left: side, right: { ...small, skip: 0.35, ground: blind },
  style: { wall: MUD, trim: 0xfff2dc, paint: 0x4d8088, plinth: 0, gutters: false, cornice: false, lived: true }, ...o,
});
const plaster = { grain: 'bulk', wall: 'limewash', style: { wall: 0xfff8ea, trim: 0xf4ead2, paint: 0x35606e, plinth: 0.5, cornice: false, gutters: false, lived: true } } as const satisfies Extra;
const roomOnTop = (w: number, d: number, x: number, z: number, base: number, wall: 'adobe' | 'limewash' = 'adobe'): NonNullable<BuildingSpec['wings']>[number] => ({ at: [x, z], base, size: [w, d], storey: 2.5, wall, floors: false, rooms: false, facade: { window: 'small', bay: 3 }, front: { window: 'arch', bay: 2.6, h: 1.5, sill: 0.6 }, roof: { type: 'flat', cover: 'adobe', parapet: 0.45 } });

export const HOUSES: readonly BuildingShape[] = [
  house('h0', 8, 8, 1, 0.3, { blocks: poles(8, 8, 3.3, 3) }),
  house('h1', 8, 10, 2, 0.5, { blocks: [...poles(8, 10, 6.3, 3), cloth(0, 10, 0x5b7a94)] }),
  house('h2', 10, 8, 2, 0.3, { wings: [roomOnTop(5, 4.5, 2.2, -1.4, 6.3)], blocks: poles(10, 8, 6.3, 4) }),
  house('h3', 10, 10, 2, 0.7, { wall: 'mud_worn', style: { wall: 0xffe6c0, trim: 0xfff2dc, paint: 0x4f7f8a, plinth: 0, cornice: false, gutters: false, lived: true }, blocks: [cloth(-2, 10, 0xa8552f, 3.4)] }),
  house('h4', 12, 8, 1, 0.5, { wings: [roomOnTop(6, 6, -2.6, -0.6, 3.3)] }),
  house('h5', 12, 10, 2, 0.35, { front: { window: 'arch', bay: 3, h: 1.6, doors: [{ kind: 'double', at: 0.5 }], ground: blind }, blocks: poles(12, 10, 6.3, 4) }),
  house('h6', 14, 10, 2, 0.6, { wings: [roomOnTop(5, 5, 4.2, 2, 6.3)], blocks: [cloth(-1.4, 10, 0xb98a3c, 4)] }),
  house('h7', 10, 12, 3, 0.4, { storey: 2.8 }),
  house('h8', 8, 12, 2, 0.6, { ...plaster, blocks: poles(8, 12, 6.3, 3) }),
  house('h9', 10, 10, 2, 0.5, { ...plaster, front: { window: 'arch', bay: 2.4, w: 1.1, h: 1.7, balcony: 0.5, doors: [{ kind: 'double', at: 0.5 }], ground: { window: 'small', bay: 3, sill: 1.4 } }, wings: [roomOnTop(4, 4, -2.6, -2.4, 6.3, 'limewash')] }),
  house('h10', 12, 10, 2, 0.4, { ...plaster, front: { window: 'openarch', bay: 2.9, w: 1.9, h: 2.1, sill: 0.4, doors: [{ kind: 'double', at: 0.5 }], ground: { window: 'small', bay: 3.4, sill: 1.4 } }, blocks: [cloth(3.6, 10, 0x4f7f6a, 3)] }),
  house('h11', 8, 10, 3, 0.5, { ...plaster, storey: 2.8, front: { window: 'screen', bay: 2.4, w: 1.2, h: 1.5, sill: 0.8, doors: [{ kind: 'door', at: 0.5 }], ground: { window: 'slit', bay: 3 } } }),
  house('h12', 10, 8, 1, 0.3, { ...plaster, front: { window: 'arch', bay: 2.8, h: 1.5, doors: [{ kind: 'door', at: 0.3 }] }, blocks: [cloth(2.2, 8, 0xa8552f, 3.2)] }),
  house('h13', 12, 12, 2, 0.6, { ...plaster, front: { window: 'screen', bay: 3, w: 1.3, h: 1.6, sill: 0.8, balcony: 0.3, doors: [{ kind: 'double', at: 0.5 }], ground: { window: 'small', bay: 3.6, sill: 1.5 } }, wings: [{ at: [-3.8, -3.8], base: 6.3, size: [4.2, 4.2], storeys: 1, storey: 3.4, wall: 'limewash', floors: false, rooms: false, facade: { window: 'arch', bay: 2.4, h: 1.6 }, roof: { type: 'dome', cover: 'plaster', rise: 1.7 } }] }),
  house('h14', 14, 12, 2, 0.5, { ...plaster, front: { window: 'arch', bay: 2.6, h: 1.8, balcony: 0.3, doors: [{ kind: 'portal', at: 0.5 }], ground: { window: 'openarch', bay: 4.4, w: 2.2, h: 2.6 } }, roof: { type: 'flat', cover: 'plaster', parapet: 0.9, battlements: true } }),
];
export const RUINS: readonly BuildingShape[] = [house('r0', 10, 8, 2, 0.4, { ruin: 0.5 }), house('r1', 12, 10, 1, 0.5, { ruin: 0.55 }), house('r2', 8, 10, 2, 0.5, { ruin: 0.62 })];
export const SHOPS: readonly BuildingShape[] = [0, 1, 2].map((k) => make(`s${k}`, {
  size: [12, 8], storeys: 2, storey: 3, ground: 3.9, wall: 'mud', floors: 'timber', roof: { type: 'flat', cover: 'adobe', parapet: 0.9 },
  front: { window: k === 1 ? 'casement' : 'arch', bay: 3, h: 1.6, shutters: k === 1, ground: { window: 'openarch', bay: 4, w: 2.8, h: 3.1 } }, back: { ...small, doors: ['door'], ground: blind }, left: blind, right: blind,
  style: { wall: [0xe8d2a8, 0xe2c094, 0xeadfc6][k], paint: [0x4d8088, 0x6b8f86, 0x7a4a32][k], trim: 0xd9c9a4, plinth: 0.4, gutters: false },
}));

export const MOSQUE = make('mosque', {
  size: [24, 16], storey: 5.6, wall: 'mud', thick: 0.7, floors: false, roof: { type: 'flat', cover: 'plaster', parapet: 1, battlements: true },
  front: { window: 'openarch', bay: 4.7, w: 2.9, h: 4.1 }, back: { window: 'arch', bay: 4.6, h: 1.7, sill: 2.6 }, left: { window: 'arch', bay: 5, h: 1.7, sill: 2.6 }, right: { window: 'arch', bay: 5, h: 1.7, sill: 2.6, doors: ['portal'] },
  style: { wall: 0xf0e4c8, trim: 0xd8c39a, paint: 0x3f7a70, plinth: 0.6, cornice: true, gutters: false }, kind: 'church',
  wings: [{ at: [0, -1.6], base: 5.6, size: [9.4, 9.4], round: 14, storey: 1.9, wall: 'mud', floors: false, rooms: false, facade: { window: 'screen', bay: 2.4, w: 0.75, h: 0.9, sill: 0.5 }, roof: { type: 'dome', cover: 'plaster', rise: 4.6 } }, ...[-8.3, 8.3].map((x) => ({ at: [x, -1.6] as const, base: 5.6, size: [5, 5] as const, round: 10, storey: 0.8, wall: 'mud' as const, floors: false as const, rooms: false, facade: blind, roof: { type: 'dome' as const, cover: 'plaster' as const, rise: 2.4 } }))],
});
export const MINARET = make('minaret', {
  size: [6.2, 6.2], storeys: 5, storey: 4.6, ground: 5.2, wall: 'mud', upper: 'mud', thick: 0.8, floors: false, roof: { type: 'flat', cover: 'plaster', parapet: 1.3, battlements: true }, facade: { window: 'slit', bay: 5, h: 1.3 }, front: { window: 'arch', bay: 5, w: 0.9, h: 2, doors: ['door'] },
  style: { wall: 0xecdcb8, trim: 0x5f9a8e, quoins: true, cornice: true, plinth: 0.8, gutters: false }, kind: 'church',
  wings: [{ base: 23.6, size: [3.2, 3.2], storey: 3.6, wall: 'mud', floors: false, rooms: false, facade: { window: 'arch', bay: 2.6, h: 2 }, roof: { type: 'dome', cover: 'plaster', rise: 1.9 } }],
});
export const TOMB = make('tomb', { kind: 'church', size: [7.4, 7.4], storey: 3.8, wall: 'mud', floors: false, roof: { type: 'flat', cover: 'plaster', parapet: 0.6 }, facade: { window: 'screen', bay: 5 }, front: { window: 'none', doors: ['portal'] }, style: { wall: 0xf4efe2, trim: 0xe2d8c0, paint: 0x3d6f63, plinth: 0.3, gutters: false, cornice: false }, wings: [{ base: 3.8, size: [5.6, 5.6], round: 12, storey: 0.8, wall: 'mud', floors: false, rooms: false, facade: blind, roof: { type: 'dome', cover: 'plaster', rise: 2.7 } }] });
export const WALL = make('wall', { size: [14, 2.8], storey: 5.4, wall: 'adobe', thick: 0.8, floors: false, facade: blind, roof: { type: 'flat', cover: 'adobe', parapet: 1.1, battlements: true }, style: { wall: 0xf0ebe2, plinth: 0, gutters: false, cornice: false }, kind: 'wall' });
export const WALL_LOW = make('wall_low', { size: [12, 2.4], storey: 4, wall: 'adobe', thick: 0.75, floors: false, facade: blind, roof: { type: 'none' }, ruin: 0.45, style: { wall: 0xe8dfd0, plinth: 0, gutters: false, cornice: false }, kind: 'wall' });
export const TOWER = make('tower', { size: [8, 8], storeys: 2, storey: 4.4, wall: 'adobe', thick: 0.9, floors: 'timber', roof: { type: 'flat', cover: 'adobe', parapet: 1.5, battlements: true }, facade: { window: 'slit', bay: 6, ground: blind }, front: { window: 'slit', bay: 6, doors: ['door'], ground: blind }, style: { wall: 0xe6ddce, plinth: 0, gutters: false }, kind: 'tower' });
export const GATE_TOWER = make('gate_tower', { size: [6, 7], storeys: 2, storey: 4.5, wall: 'adobe', thick: 0.9, floors: 'timber', roof: { type: 'flat', cover: 'adobe', parapet: 1.3, battlements: true }, facade: { window: 'slit', bay: 5, ground: blind }, style: { wall: 0xf2ede2, trim: 0xe6d2a6, quoins: true, plinth: 1.2, gutters: false }, kind: 'tower' });
export const CITADEL = make('citadel', {
  size: [26, 20], storeys: 2, storey: 4.2, ground: 5, wall: 'fieldstone', upper: 'adobe', thick: 1, floors: 'timber', roof: { type: 'flat', cover: 'adobe', parapet: 1.3, battlements: true }, facade: { window: 'slit', bay: 4, ground: blind }, front: { window: 'arch', bay: 4, h: 1.5, doors: [{ kind: 'gate', at: 0.5 }], ground: blind }, style: { wall: 0xf0e8d8, plinth: 1.4, gutters: false }, kind: 'tower',
  wings: [{ at: [-10, -7], base: 9.2, size: [8, 8], storeys: 2, storey: 3.6, wall: 'adobe', thick: 0.8, floors: false, rooms: false, facade: { window: 'slit', bay: 3 }, roof: { type: 'flat', cover: 'adobe', parapet: 1.4, battlements: true } }],
});
export const RANGE = make('range', { size: [22, 6], storey: 4.2, wall: 'fieldstone', floors: false, roof: { type: 'flat', cover: 'adobe', parapet: 0.8 }, front: { window: 'openarch', bay: 4.2, w: 2.8, h: 3.2 }, back: { window: 'slit', bay: 5 }, left: blind, right: blind, style: { wall: 0xffecd0, plinth: 0.6, gutters: false } });
export const RANGE_RUIN = make('range_ruin', { size: [18, 6], storey: 4, wall: 'fieldstone', floors: false, ruin: 0.55, roof: { type: 'flat', cover: 'adobe', parapet: 0.6 }, front: { window: 'openarch', bay: 4.2, w: 2.8, h: 3.1 }, back: { window: 'slit', bay: 5 }, left: blind, right: blind, style: { wall: 0xffecd0, plinth: 0.6, gutters: false } });

const plate = { floors: false, rooms: false, style: { plinth: 0, gutters: false, cornice: false } } as const;
export const TANK = make('tank', { ...plate, size: [21, 21], round: 18, storeys: 3, storey: 3.2, wall: 'sheet', facade: blind, roof: { type: 'pyramid', cover: 'zinc', rise: 1.5, over: 0.1 }, kind: 'silo' });
export const TANK_RUST = make('tank_rust', { ...plate, size: [15, 15], round: 12, storeys: 2, storey: 3.6, wall: 'sheet_rust', facade: blind, roof: { type: 'pyramid', cover: 'sheet_rust', rise: 1.1, over: 0.1 }, kind: 'silo' });
export const TANK_BURNT = make('tank_burnt', { ...plate, size: [15, 15], round: 16, storeys: 2, storey: 3.4, wall: 'sheet_rust', facade: blind, roof: { type: 'none' }, ruin: 0.42, kind: 'silo' });
export const SHED = make('shed', { ...plate, size: [30, 16], storey: 6.4, wall: 'sheet', facade: { window: 'strip', bay: 6, sill: 3.6, h: 1.1 }, front: { window: 'strip', bay: 6, sill: 3.8, h: 1, doors: [{ kind: 'roller', at: 0.25, w: 4.8, h: 4.8 }, { kind: 'roller', at: 0.75, w: 4.8, h: 4.8 }] }, roof: { type: 'gable', cover: 'sheet_rust', pitch: 12, chimneys: 0 }, kind: 'hangar' });
export const WORKSHOP = make('workshop', { ...plate, size: [18, 11], storey: 4.6, wall: 'brick', facade: { window: 'strip', bay: 8, sill: 1.5, h: 1.6 }, front: { window: 'strip', bay: 6, sill: 1.5, h: 1.6, doors: [{ kind: 'roller', at: 0.5, h: 3.8 }] }, roof: { type: 'sawtooth', cover: 'zinc', teeth: 3 }, style: { wall: 0xe2c49a, plinth: 0.3 } });
export const CONTROL = make('control', { size: [16, 9], storeys: 2, storey: 3.1, wall: 'concrete', floors: 'concrete', facade: { window: 'strip', bay: 3.6, w: 2.4, h: 1.3 }, front: { window: 'strip', bay: 3.6, w: 2.4, h: 1.3, doors: [{ kind: 'double', at: 0.3 }] }, roof: { type: 'flat', cover: 'concrete', parapet: 0.5 }, style: { wall: 0xe8dcc0, plinth: 0.3, gutters: false } });
export const BARRACK = make('barrack', { ...plate, size: [16, 6], storey: 2.9, wall: 'planks', facade: { window: 'casement', bay: 5.3 }, front: { window: 'casement', bay: 5.3, doors: [{ kind: 'door', at: 0.2 }, { kind: 'door', at: 0.8 }] }, roof: { type: 'gable', cover: 'sheet', pitch: 16, chimneys: 0 }, style: { wall: 0xdccfae, paint: 0x51707a, plinth: 0.35 } });
export const POST = make('post', { size: [6, 5], storey: 3, wall: 'mud', floors: false, facade: { window: 'casement', bay: 2.6 }, front: { window: 'casement', bay: 2.8, doors: [{ kind: 'door', at: 0.7 }] }, roof: { type: 'flat', cover: 'concrete', parapet: 0.5 }, style: { wall: 0xf0e6cc, paint: 0x2f5f73, plinth: 0.4, gutters: false } });
export const BUNKER = make('bunker', { size: [8, 6.4], storey: 2.5, thick: 0.95, wall: 'concrete', facade: blind, front: { window: 'strip', bay: 3.4, w: 2.1, h: 0.45, sill: 1.35 }, back: { window: 'none', doors: [{ kind: 'passage', w: 1.3, h: 2 }] }, floors: false, roof: { type: 'flat', cover: 'concrete', parapet: 0 }, style: { wall: 0xe6d0a6, plinth: 0, cornice: false, gutters: false }, kind: 'bunker' });
export const WATCH = make('watch', { size: [6.4, 6.4], round: 10, taper: 0.84, storeys: 3, storey: 3.4, wall: 'fieldstone', floors: 'timber', facade: { window: 'slit', bay: 3 }, front: { window: 'slit', bay: 3, doors: ['door'] }, roof: { type: 'flat', cover: 'adobe', parapet: 1, battlements: true }, ruin: 0.25, style: { wall: 0xffdfba, plinth: 0.5, gutters: false }, kind: 'tower' });
export const HANGAR = make('hangar', { ...plate, size: [32, 26], storey: 5.6, wall: 'sheet', roof: { type: 'barrel', cover: 'sheet', axis: 'z', rise: 6 }, facade: { window: 'strip', bay: 13, sill: 2.8, h: 1.1 }, front: { window: 'none', doors: [{ kind: 'hangar', w: 20, h: 5.2 }] }, kind: 'hangar' });

const WALLS = [0xffffff, 0xf0ebe0, 0xe0dad0, 0xfff8ec, 0xd6ccbc, 0xf8e2ca, 0xe8e2d6] as const, PAINT = [0x4d8088, 0x6b8f86, 0x7a4a32, 0x5d6f4e, 0x8a6a42, 0x35606e] as const;
const PLASTERED: ReadonlySet<BuildingShape> = new Set([HOUSES[3], ...HOUSES.slice(8), ...SHOPS]), LIME = [0xf6f1e6, 0xf3e8d2, 0xe9bfa0, 0xecca8a, 0xa9c6dc, 0xf6f1e6, 0xd9967a, 0xf0dcb4, 0xbcd0c0] as const;
export const mudSkin = (seed: number, shape: BuildingShape, mud = MUD): Skin => {
  const k = (Math.imul(seed + 3, 2654435761) >>> 0) % 100003, w = WALLS[k % 7], base = PLASTERED.has(shape) ? LIME[(k >> 3) % LIME.length] : mud, f = (sh: number) => Math.round((((base >> sh) & 255) * ((w >> sh) & 255)) / 255);
  return { wall: (f(16) << 16) | (f(8) << 8) | f(0), roof: 0xfff2dc, paint: PAINT[(k >> 4) % 6] };
};
