import type { CoverId, WallId } from '../../../world/structures/types.ts';
import type { Way } from '../../gpu/quilt.ts';

const LAYERS = {
  plaster: [4.76, 0, 'shift'], plaster_worn: [5.5, 0, 'shift'], plaster_moss: [3.4, 0, 'shift'], stucco: [4.76, 0, 'shift'], brick: [2, 0, 'keep'], brick_dark: [2.2, 0, 'keep'], ashlar: [2.5, 0, 'keep'], fieldstone: [2.5, 0, 'keep'], stone: [2.4, 0, 'keep'], trim: [1.25, 0, 'shift'], inside: [5, 0, 'shift'], wallpaper: [3.4, 0, 'keep'], adobe: [2, 0, 'shift'], mudbrick: [3.1, 0, 'keep'],
  concrete: [6, 0, 'across'], tile: [3.6, 0, 'keep'], tile_dark: [3.6, 0, 'keep'], slate: [2.5, 0, 'keep'], thatch: [1.45, 0, 'shift'], boards: [1.6, 0, 'up'], timber: [1.25, 0, 'keep'], paint: [1.1, 0, 'keep'], corrugated: [2.2, 0.55, 'up'], corrugated_rust: [2.2, 0.25, 'up'], zinc: [1.45, 0.6, 'shift'], rubble: [2, 0, 'shift'], floor: [2.5, 0, 'shift'],
  kit_a: [1, 0, 'keep'], kit_b: [1, 0, 'keep'], kit_c: [1, 0, 'keep'], kit_t: [1, 0, 'keep'], orna: [1, 0, 'keep'], ornb: [1, 0, 'keep'],
} as const satisfies Record<string, readonly [size: number, metal: number, way: Way]>;
export type Layer = keyof typeof LAYERS;
export const LAYER_NAMES = Object.keys(LAYERS) as Layer[];
export const LAYER_WAYS = LAYER_NAMES.map((n) => LAYERS[n][2]);
export const LAYER_SIZES = LAYER_NAMES.map((n) => LAYERS[n][0]);
export const SKINS: ReadonlySet<Layer> = new Set<Layer>(['plaster', 'plaster_moss', 'tile_dark', 'slate', 'mudbrick', 'orna', 'ornb']);
const LAYER_AT = Object.fromEntries(LAYER_NAMES.map((n, i) => [n, i])) as Record<Layer, number>;
export const layerOf = (n: Layer): number => LAYER_AT[n];
export const metalOf = (n: Layer): number => LAYERS[n][1];

export type Slot = 'none' | 'wall' | 'roof' | 'trim' | 'paint' | 'room' | 'number';
export const SLOTS: readonly Slot[] = ['none', 'wall', 'roof', 'trim', 'paint', 'room', 'number'];
export interface Surf { layer: Layer; slot: Slot; c: readonly [number, number, number]; tri: boolean; core: Layer; glass: boolean; kit: 'on' | 'cut' | null; }
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const linear = (hex: number): [number, number, number] => [lin(((hex >> 16) & 255) / 255), lin(((hex >> 8) & 255) / 255), lin((hex & 255) / 255)];
export const surf = (layer: Layer, o: { slot?: Slot; hex?: number; k?: number; tri?: boolean; core?: Layer; glass?: boolean; kit?: 'on' | 'cut' } = {}): Surf => {
  const [r, g, b] = linear(o.hex ?? 0xffffff), k = o.k ?? 1;
  return { layer, slot: o.slot ?? 'none', c: [r * k, g * k, b * k], tri: o.tri ?? false, core: o.core ?? layer, glass: o.glass ?? false, kit: o.kit ?? null };
};

export type Tear = 'block' | 'crack' | 'splinter' | 'none';
export interface WallLook { out: Surf; core: Surf; inside: Surf; tear: Tear; tooth: readonly [number, number]; trim: Surf; }
/** Takes the yellow out of the pictures, so that a wall gets the colour of its house. */
const PALE: Partial<Record<Layer, Surf['c']>> = { plaster: [1.12, 1.18, 1.38], stucco: [1.14, 1.2, 1.38], plaster_moss: [1.1, 1.06, 1.06] };
const plastered = (l: Layer, core: Layer): WallLook => ({ out: { ...surf(l, { slot: 'wall', core }), c: PALE[l] ?? [1, 1, 1] }, core: surf(core, { tri: true, k: 0.72 }), inside: surf('wallpaper', { slot: 'room', core }), tear: 'block', tooth: [0.3, 0.13], trim: surf('trim', { slot: 'trim' }) });
const bare = (l: Layer, core: Layer, tooth: readonly [number, number]): WallLook => ({ out: surf(l, { slot: 'wall' }), core: surf(core, { tri: true, k: 0.72 }), inside: surf('inside', { slot: 'room', core }), tear: 'block', tooth, trim: surf('trim', { slot: 'trim' }) });
const clay = (l: Layer): WallLook => ({ ...plastered(l, 'mudbrick'), out: surf(l, { slot: 'wall', core: 'mudbrick' }), inside: surf(l, { slot: 'wall', core: 'mudbrick', k: 0.9 }) });
export const WALL_LOOK: Record<WallId, WallLook> = {
  plaster: plastered('plaster', 'stone'), plaster_worn: plastered('plaster_worn', 'brick'), plaster_moss: plastered('plaster_moss', 'stone'), stucco: plastered('stucco', 'brick'),
  limewash: { ...plastered('stucco', 'stone'), out: { ...surf('stucco', { slot: 'wall', core: 'stone' }), c: [1.57, 1.78, 2.3] } },
  stone: bare('stone', 'stone', [0.24, 0.16]), ashlar: bare('ashlar', 'stone', [0.4, 0.2]), fieldstone: bare('fieldstone', 'stone', [0.3, 0.17]), brick: bare('brick', 'brick_dark', [0.24, 0.13]), brick_dark: { ...bare('brick', 'brick_dark', [0.24, 0.13]), out: surf('brick', { slot: 'wall', hex: 0xd8c8c4, k: 0.8 }) },
  mud: clay('stucco'), mud_worn: clay('plaster_worn'),
  adobe: { ...clay('adobe'), tear: 'crack', tooth: [0.4, 0.13] },
  planks: { out: surf('boards', { slot: 'wall' }), core: surf('timber', { tri: true, k: 1.6 }), inside: surf('boards', { k: 0.8 }), tear: 'splinter', tooth: [0.2, 0.24], trim: surf('timber', { k: 1.2 }) },
  log: { out: surf('timber', { slot: 'wall', k: 1.3 }), core: surf('timber', { tri: true, k: 1.8 }), inside: surf('timber', { k: 1.1 }), tear: 'splinter', tooth: [0.25, 0.2], trim: surf('timber') },
  halftimber: { ...plastered('plaster', 'brick'), trim: surf('timber', { k: 0.9 }) },
  sheet: { out: surf('corrugated', { slot: 'wall' }), core: surf('zinc', { k: 0.6 }), inside: surf('corrugated', { k: 0.6 }), tear: 'crack', tooth: [0.5, 0.14], trim: surf('zinc') },
  sheet_rust: { out: surf('corrugated_rust', { slot: 'wall' }), core: surf('zinc', { k: 0.6 }), inside: surf('corrugated_rust', { k: 0.6 }), tear: 'crack', tooth: [0.5, 0.14], trim: surf('zinc') },
  concrete: { out: surf('concrete', { slot: 'wall' }), core: surf('rubble', { tri: true }), inside: surf('concrete', { k: 0.85 }), tear: 'crack', tooth: [0.3, 0.12], trim: surf('concrete', { k: 0.9 }) },
  tiles: plastered('stucco', 'brick'),
};
export const COVER_LOOK: Record<CoverId, { top: Surf; under: Surf; edge: Surf; tear: Tear; tooth: readonly [number, number]; wood: boolean }> = {
  tile: { top: surf('tile', { slot: 'roof', k: 0.95 }), under: surf('boards', { k: 0.6 }), edge: surf('tile', { slot: 'roof', k: 0.7 }), tear: 'block', tooth: [0.27, 0.16], wood: true },
  tile_dark: { top: surf('tile_dark', { slot: 'roof', k: 0.85 }), under: surf('boards', { k: 0.6 }), edge: surf('tile_dark', { slot: 'roof', k: 0.6 }), tear: 'block', tooth: [0.27, 0.16], wood: true },
  slate: { top: surf('slate', { slot: 'roof', k: 1 }), under: surf('boards', { k: 0.6 }), edge: surf('slate', { slot: 'roof', k: 0.8 }), tear: 'block', tooth: [0.3, 0.14], wood: true },
  thatch: { top: surf('thatch', { slot: 'roof', k: 0.75 }), under: surf('thatch', { k: 0.4 }), edge: surf('thatch', { slot: 'roof', k: 0.55 }), tear: 'splinter', tooth: [0.16, 0.18], wood: true },
  shingle: { top: surf('boards', { slot: 'roof', k: 0.85 }), under: surf('boards', { k: 0.55 }), edge: surf('timber', { slot: 'roof' }), tear: 'splinter', tooth: [0.2, 0.18], wood: true },
  sheet: { top: surf('corrugated', { slot: 'roof' }), under: surf('corrugated', { k: 0.45 }), edge: surf('zinc', { k: 0.7 }), tear: 'crack', tooth: [0.5, 0.16], wood: false },
  sheet_rust: { top: surf('corrugated_rust', { slot: 'roof' }), under: surf('corrugated_rust', { k: 0.45 }), edge: surf('zinc', { k: 0.7 }), tear: 'crack', tooth: [0.5, 0.16], wood: false },
  zinc: { top: surf('zinc', { slot: 'roof' }), under: surf('boards', { k: 0.5 }), edge: surf('zinc', { k: 0.8 }), tear: 'crack', tooth: [0.5, 0.14], wood: true },
  felt: { top: surf('concrete', { slot: 'roof', k: 0.32 }), under: surf('concrete', { k: 0.8 }), edge: surf('concrete', { k: 0.5 }), tear: 'crack', tooth: [0.4, 0.14], wood: false },
  adobe: { top: surf('adobe', { slot: 'roof' }), under: surf('timber', { k: 0.9 }), edge: surf('adobe'), tear: 'crack', tooth: [0.4, 0.14], wood: true },
  concrete: { top: surf('concrete', { slot: 'roof', k: 0.85 }), under: surf('concrete', { k: 0.8 }), edge: surf('rubble', { tri: true }), tear: 'crack', tooth: [0.35, 0.14], wood: false },
  plaster: { top: surf('stucco', { slot: 'roof' }), under: surf('inside'), edge: surf('stucco', { slot: 'roof' }), tear: 'crack', tooth: [0.35, 0.14], wood: false },
  glass: { top: surf('zinc', { glass: true }), under: surf('zinc', { glass: true }), edge: surf('zinc'), tear: 'crack', tooth: [0.4, 0.14], wood: false },
};

export const BEAM = surf('timber', { k: 0.95 });
export const WHITE = surf('paint', { hex: 0xe4e2da });
export const FOOTING = surf('fieldstone', { hex: 0xb4bdcc, k: 0.8 });
export const CEILING: Surf = { ...surf('stucco'), c: [1.35, 1.5, 1.95] };

export interface Stone { one: Surf; half: readonly [number, number, number]; round: boolean; grit: Surf; dust: Layer; }
const stone = (one: Surf, half: Stone['half'], round: boolean, grit: readonly [number, number, number], dust: Layer): Stone => ({ one, half, round, grit: { ...surf('rubble'), c: grit }, dust });
const RED = stone({ ...surf('adobe'), c: [0.6, 0.3, 0.32] }, [0.125, 0.034, 0.06], false, [1.2, 0.86, 0.74], 'concrete');
const ROUGH = stone({ ...surf('concrete'), c: [1.45, 1.3, 1.06] }, [0.17, 0.09, 0.13], true, [1.25, 1.14, 0.95], 'concrete');
const STONES: Partial<Record<Layer, Stone>> = {
  brick: RED, brick_dark: RED, stone: ROUGH,
  mudbrick: stone({ ...surf('adobe'), c: [0.98, 1, 1.04] }, [0.19, 0.055, 0.095], false, [2.0, 1.55, 1.1], 'adobe'),
  rubble: stone(surf('concrete', { k: 1.05 }), [0.16, 0.09, 0.12], true, [1.05, 1.05, 1.05], 'concrete'),
};
export const stoneOf = (core: Layer): Stone | null => STONES[core] ?? null;
