import type { MapProp, PropKind } from '../types.ts';
import { local } from '../terrain/grid.ts';
import type { Ledge } from '../terrain/ledges.ts';
import type { Span } from './plan.ts';
import type { Terrain } from '../terrain/relief.ts';
import type { Placed } from '../structures/index.ts';

const WALLS: ReadonlySet<PropKind> = new Set<PropKind>(['wall', 'terrace', 'mudwall', 'stubwall', 'shard', 'fence']);
const SPANS = [[1, 3], [1.5, 2.5], [2, 2], [2.5, 1.5], [3, 1]] as const, TURNS = Array.from({ length: 8 }, (_, a) => [Math.cos((a * Math.PI) / 8), Math.sin((a * Math.PI) / 8)] as const);
const ACROSS = TURNS.flatMap(([c, s]) => SPANS.map(([p, q]) => ({ c, s, p, q })));
const NEAR = 3.5, KEEP = 0.2;

function each(t: Terrain, x: number, z: number, yaw: number, hx: number, hz: number, more: number, f: (o: number) => void) {
  const { n, cell, half } = t.g, c = Math.cos(yaw), s = Math.sin(yaw), a = hx + more, b = hz + more, rx = a * Math.abs(c) + b * Math.abs(s), rz = a * Math.abs(s) + b * Math.abs(c);
  for (let j = Math.max(4, Math.ceil((z - rz + half) / cell)); j <= Math.min(n - 5, (z + rz + half) / cell); j++) for (let i = Math.max(4, Math.ceil((x - rx + half) / cell)); i <= Math.min(n - 5, (x + rx + half) / cell); i++) {
    const dx = i * cell - half - x, dz = j * cell - half - z;
    if (Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - hx), Math.max(0, Math.abs(dx * s + dz * c) - hz)) < more) f(j * n + i);
  }
}
const grounds = (placed: readonly Placed[], f: (b: Placed, x: number, z: number, hx: number, hz: number) => void) => {
  for (const b of placed) for (const g of b.shape.grounds) { const p = local(b.x, b.z, b.yaw, g.x, g.z); f(b, p.x, p.z, g.w / 2, g.d / 2); }
};
const road = (t: Terrain, o: number) => t.roadMap[o * 4 + 1] < 66;

export function crossed(t: Terrain, x: number, z: number, yaw: number, hx: number, hz: number): boolean {
  let on = false;
  each(t, x, z, yaw, hx, hz, 0.01, (o) => { on ||= road(t, o); });
  return on;
}

export function approach(t: Terrain, spans: readonly Span[]): void {
  const { n, cell, half } = t.g, SLOPE = 0.06;
  for (const s of spans) if (!s.under) each(t, s.x, s.z, s.yaw, s.length / 2 + 10, s.width / 2, 0.5, (o) => {
    const x = (o % n) * cell - half - s.x, z = Math.floor(o / n) * cell - half - s.z, out = Math.abs(x * Math.cos(s.yaw) - z * Math.sin(s.yaw)) - s.length / 2, y = s.deckY - 0.02 - Math.max(0, out - 0.6) * SLOPE;
    if (out > -cell && t.core[o] < y && t.core[o] > y - 0.8) t.core[o] = y;
  });
}

export function cut(t: Terrain, placed: readonly Placed[]): Map<number, number> {
  const { n, cell, half } = t.g, e = cell * 0.95, most = new Map<number, number>();
  grounds(placed.filter((b) => !b.rubble), (b, x, z, hx, hz) => {
    const c = Math.abs(Math.cos(b.yaw)), s = Math.abs(Math.sin(b.yaw)), rx = e + hx * c + hz * s, rz = e + hx * s + hz * c;
    each(t, x, z, b.yaw, hx, hz, 1.5 * cell, (o) => {
      if (road(t, o) || Math.abs((o % n) * cell - half - x) >= rx || Math.abs(Math.floor(o / n) * cell - half - z) >= rz) return;
      most.set(o, Math.min(b.y, most.get(o) ?? b.y));
      t.core[o] = Math.min(t.core[o], b.y);
    });
  });
  return most;
}

function underpin(t: Terrain, ledges: readonly Ledge[], H: (x: number, z: number) => number) {
  const { n, cell, half } = t.g;
  for (const { prop: p, sin, cos } of ledges) each(t, p.x, p.z, p.yaw, p.half[0], 0.5, cell, (o) => {
    const x = (o % n) * cell - half, z = Math.floor(o / n) * cell - half, w = (x - p.x) * sin + (z - p.z) * cos, a = cell + 0.4 - w;
    if (w < 0 && !road(t, o)) t.core[o] = Math.max(t.core[o], Math.min(H(x + sin * a, z + cos * a), H(x + sin * (a + 1), z + cos * (a + 1))) - KEEP);
  });
}

export function mend(t: Terrain, props: readonly MapProp[], placed: readonly Placed[], ledges: readonly Ledge[], most: ReadonlyMap<number, number>, H: (x: number, z: number) => number): void {
  underpin(t, ledges, H);
  const { n, cell, half } = t.g, h = t.core, near = new Uint8Array(n * n), r = Math.ceil(4 / cell);
  const node = t.scratch()[0].fill(NaN), at = (o: number) => (Number.isNaN(node[o]) ? (node[o] = H((o % n) * cell - half, Math.floor(o / n) * cell - half)) : node[o]), far = Math.floor(3.5 / cell);
  const ways = [1, n, n + 1, n - 1], between = (o: number, y: number) => {
    for (const d of ways) {
      let a = false, b = false;
      for (let k = 1; k <= far; k++) { if (at(o + k * d) > y) a = true; if (at(o - k * d) > y) b = true; }
      if (a && b) return true;
    }
    return false;
  };
  let cells: number[] = [];
  const add = (o: number) => { if (!near[o] && h[o] > t.water + 0.3 && !road(t, o)) { near[o] = 1; cells.push(o); } };
  for (const p of props) if (WALLS.has(p.kind)) each(t, p.x, p.z, p.yaw, p.half[0], p.half[2], NEAR, add);
  grounds(placed, (b, x, z, hx, hz) => each(t, x, z, b.yaw, hx, hz, NEAR, add));
  for (let round = 0; round < 3 && cells.length; round++) {
    const up: [number, number][] = [];
    for (const o of cells) {
      const x = (o % n) * cell - half, z = Math.floor(o / n) * cell - half, y = at(o);
      if (!between(o, y)) continue;
      let rim = y + KEEP + 0.05;
      const low = rim, cap = most.get(o) ?? Infinity;
      for (const { c, s, p, q } of ACROSS) {
        if (rim - KEEP >= cap) break;
        const a = H(x + c * p, z + s * p);
        if (a > rim) rim = Math.max(rim, Math.min(a, H(x - c * q, z - s * q)));
      }
      const top = Math.min(rim - KEEP, cap);
      if (rim > low && top > h[o] + 0.01) up.push([o, top]);
    }
    const next = new Set<number>();
    for (const [o, y] of up) {
      h[o] = y;
      node[o] = NaN;
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (near[o + j * n + i]) next.add(o + j * n + i);
    }
    cells = [...next];
  }
}
