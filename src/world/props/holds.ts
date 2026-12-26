import type { BattleMap, MapProp } from '../types.ts';
import { KINDS } from './kinds.ts';
import { boundsOf, skinTo, type Bounds } from './shape.ts';

export interface Held { readonly prop: MapProp; readonly by: readonly (readonly number[])[]; }
const RAISED_M = 0.35, REACH_M = 0.4, ROPE_M = 1.2;
const b: Bounds = { x: 0, z: 0, hx: 0, hz: 0, y0: 0, y1: 0 }, near: MapProp[] = [];

export function heldBy(map: BattleMap, p: MapProp): Held | null {
  boundsOf(p, b);
  if (b.y0 - Math.max(map.waterLevel, map.height(p.x, p.z, -Infinity)) < RAISED_M) return null;
  const { hx, hz, y0, y1 } = b, c = Math.cos(p.yaw), s = Math.sin(p.yaw), ox = b.x, oz = b.z;
  const at = (u: number, y: number, v: number): readonly [number, number, number] => [ox + u * hx * c + v * hz * s, y, oz - u * hx * s + v * hz * c];
  const all = map.queryProps(ox, oz, Math.hypot(hx, hz) + ROPE_M, near).filter((q) => q !== p && (q.solid || q.part)).slice();
  const touching = (points: readonly (readonly [number, number, number])[], reach = REACH_M): number[] => all.filter((q) => points.some(([x, y, z]) => skinTo(q, x, y, z) < reach)).map((q) => q.id);
  const mid = (y0 + y1) / 2, heights = [y0, y0 + 0.4 * (y1 - y0), mid, y1];
  if (p.deck) {
    const ends = [-1, 1].map((u) => touching([-0.9, -0.45, 0, 0.45, 0.9].flatMap((v) => heights.map((y) => at(u, y, v))), ROPE_M));
    return { prop: p, by: ends };
  }
  const under = map.deckAt?.(p.x, p.z, y0) ?? null, foot = touching([-0.8, 0, 0.8].flatMap((u) => [-0.8, 0, 0.8].map((v) => at(u, y0 - 0.05, v))));
  if (under && !foot.includes(under.id)) foot.push(under.id);
  if (foot.length) return { prop: p, by: [foot] };
  const side = touching([-1, 0, 1].flatMap((u) => [-1, 0, 1].flatMap((v) => heights.map((y) => at(u, y, v)))));
  return { prop: p, by: side.length ? [side] : [] };
}
export function holdsOf(map: BattleMap): Map<number, Held[]> {
  const out = new Map<number, Held[]>();
  for (const p of map.props) {
    if (p.part || KINDS[p.kind].leafy || !Number.isFinite(p.hp)) continue;
    const h = heldBy(map, p);
    for (const id of new Set(h?.by.flat())) { const l = out.get(id); if (l) l.push(h!); else out.set(id, [h!]); }
  }
  return out;
}
