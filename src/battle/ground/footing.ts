import type { BattleMap, MapProp } from '../../world/types.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { smooth } from '../../core/math.ts';
import { REMAINS } from '../../world/props/remains.ts';
import { boundsOf, topOf, type Bounds } from '../../world/props/shape.ts';
import { CLIMB_M } from './collide.ts';

interface Heap { x: number; z: number; c: number; s: number; hx: number; hz: number; high: number; ramp: number; }
const STEP_M = 2.5, b: Bounds = { x: 0, z: 0, hx: 0, hz: 0, y0: 0, y1: 0 };
const near: MapProp[] = [], heaps: Heap[] = [];
let n = 0;

export function footing(at: Pick<VehicleState, 'pos'>, reach: number, map: BattleMap, destroyed: ReadonlySet<number>): number {
  n = 0;
  for (const p of map.queryProps(at.pos.x, at.pos.z, reach + 1.5, near)) {
    const down = destroyed.has(p.id), r = REMAINS[p.kind];
    if (p.part || (p.deck && !(down && r)) || Math.abs((p.deck ? map.height(p.x, p.z, at.pos.y) : p.y) - at.pos.y) > STEP_M) continue;
    let high = 0, spread = 0.15;
    if (down) { if (r) [high, spread] = r; } else if (p.solid && topOf(p) - p.y <= CLIMB_M) high = topOf(p) - map.height(p.x, p.z, p.y + 0.5);
    if (high < 0.06) continue;
    const h = (heaps[n] ??= { x: 0, z: 0, c: 1, s: 0, hx: 0, hz: 0, high: 0, ramp: 1 });
    n++;
    boundsOf(p, b);
    h.x = b.x; h.z = b.z; h.c = Math.cos(p.yaw); h.s = Math.sin(p.yaw);
    h.hx = b.hx + spread; h.hz = b.hz + spread;
    h.high = high; h.ramp = Math.min(Math.max(spread + 1.1, high * 4), h.hx, h.hz);
  }
  return n;
}
export function rise(x: number, z: number): number {
  let top = 0;
  for (let i = 0; i < n; i++) {
    const h = heaps[i]!, dx = x - h.x, dz = z - h.z, in1 = h.hx - Math.abs(dx * h.c - dz * h.s), in2 = h.hz - Math.abs(dx * h.s + dz * h.c), k = Math.min(in1, in2);
    if (k > 0) top = Math.max(top, h.high * smooth(0, h.ramp, k));
  }
  return top;
}
