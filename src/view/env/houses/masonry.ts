import type { MapProp, PropKind } from '../../../world/types.ts';
import type { SurfaceKind } from '../../../core/types/events.ts';
import { KINDS } from '../../../world/props/kinds.ts';
import type { Stuff } from './chunks.ts';
import type { Form } from './forms.ts';
import { stoneOf, surf, type Layer, type Stone, type Surf } from './surfaces.ts';

export interface Masonry { stone: Stone; wall: Stuff | null; one: Stuff; }
export interface Piece { form: Form; half: [number, number, number]; stuff: Stuff; }
export function masonry(out: Surf, core: Surf, surface: SurfaceKind): Masonry | null {
  const stone = stoneOf(core.layer);
  return stone && { stone, wall: { out, core: surf(core.layer), surface }, one: { out: stone.one, core: stone.one, surface, whole: true } };
}
const of = (out: Surf, core: Layer, surface: SurfaceKind) => masonry(out, surf(core), surface)!;
const BRICK = of(surf('brick'), 'brick_dark', 'brick'), FIELD = of(surf('fieldstone'), 'stone', 'rock'), WORN = of(surf('plaster_worn'), 'brick', 'brick'), CONCRETE = of(surf('concrete', { k: 0.9 }), 'rubble', 'concrete'), PAVED = of(surf('ashlar'), 'stone', 'rock');
const CLAY = [0xfae4d1, 0xf6e6cc, 0xecdac8].map((hex) => of(surf('plaster_worn', { hex }), 'mudbrick', 'brick')), GATE = of(surf('plaster_worn', { hex: 0xd8b080 }), 'mudbrick', 'brick'), MUD = of(surf('adobe'), 'mudbrick', 'dirt');
const HEWN: Masonry = { ...FIELD, wall: null }, LAID: ReadonlySet<PropKind> = new Set<PropKind>(['church', 'terrace', 'stonearch', 'stonepier', 'railtunnel']);
const WALLS = [BRICK, FIELD, WORN, FIELD] as const, SURFACES: Partial<Record<SurfaceKind, Masonry>> = { brick: BRICK, rock: HEWN, concrete: CONCRETE };
const KIND: Partial<Record<PropKind, (variant: number) => Masonry>> = { wall: (v) => WALLS[v % 4], bridge: (v) => (v % 2 ? CONCRETE : PAVED), sabat: (v) => CLAY[v % 3]!, gatearch: () => GATE, mudwall: () => MUD };
export const masonryOf = (p: MapProp): Masonry | null => KIND[p.kind]?.(p.variant) ?? (LAID.has(p.kind) ? FIELD : SURFACES[KINDS[p.kind].surface] ?? null);

export function piece({ stone, wall, one }: Masonry, rnd: () => number, big = 1, thick = 0.2): Piece {
  const k = rnd(), t = 0.75 + 0.5 * rnd(), [l, h, w] = stone.half;
  if (k < 0.055 && wall) {
    const s = big * (0.34 + 0.4 * rnd()), deep = Math.min(thick, 0.07 + 0.08 * rnd());
    return stone.round && wall.core.layer === 'rubble' ? { form: 'stone', half: [s * 1.1, deep, s * (0.6 + 0.4 * rnd())], stuff: wall } : { form: 'slab', half: [s * 1.15, s * (0.55 + 0.35 * rnd()), deep], stuff: wall };
  }
  if (k < 0.6) return { form: stone.round ? 'stone' : 'block', half: [l * (rnd() < 0.4 ? 0.35 + 0.4 * rnd() : 1), h * (0.92 + 0.16 * rnd()), w * (0.94 + 0.12 * rnd())].map((v) => v * (stone.round ? t : 1)) as [number, number, number], stuff: one };
  const s = k < 0.76 ? 0.07 + 0.1 * rnd() * big : 0.018 + 0.035 * rnd();
  return { form: 'stone', half: [s * t * 1.2, s * (0.6 + 0.3 * rnd()), s], stuff: one };
}
