import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Rng } from '../../src/core/math.ts';
import type { MapId } from '../../src/core/types/ids.ts';
import type { MapProp } from '../../src/world/types.ts';
import { createMap } from '../helpers/maps.ts';
import { PropGrid } from '../../src/world/props/proptree.ts';
import { skinTo } from '../../src/world/props/shape.ts';
import { loosened, raiseBuildings, type Loose } from '../../src/world/structures/index.ts';
import type { BuildingShape, Cell } from '../../src/world/structures/types.ts';

const MAPS: readonly MapId[] = ['city', 'valley', 'snow', 'coast', 'desert'];
const shapes = new Map<string, BuildingShape>();
for (const m of await Promise.all(MAPS.map((id) => createMap(id, 7)))) for (const b of m.buildings ?? []) shapes.set(b.shape.name, b.shape);

function touching(shape: BuildingShape): { next: number[][]; ground: Uint8Array } {
  const props: MapProp[] = [];
  raiseBuildings(props, [{ shape, x: 0, y: 0, z: 0, yaw: 0 }]);
  const grid = new PropGrid(props), n = props.length, next: number[][] = Array.from({ length: n }, () => []), ground = new Uint8Array(n);
  props.forEach((p, i) => {
    const [hx, hy, hz] = p.half, c = Math.cos(p.yaw), s = Math.sin(p.yaw), pts: (readonly [number, number, number])[] = [], m = (h: number) => Math.max(1, Math.ceil(h / 0.6)), [a, b, d] = [m(hx), m(hy), m(hz)] as const;
    for (let e = -a; e <= a; e++) for (let f = -b; f <= b; f++) for (let g = -d; g <= d; g++) { const u = (e / a) * hx, v = (g / d) * hz; pts.push([p.x + u * c + v * s, p.y + hy + (f / b) * hy + (p.slope ?? 0) * v, p.z - u * s + v * c]); }
    if (pts.some((q) => q[1] < 0.4)) ground[i] = 1;
    for (const q of grid.query(p.x, p.z, Math.hypot(hx, hz) + 0.3, [])) if (q !== p && pts.some(([x, y, z]) => skinTo(q, x, y, z) < 0.2)) { next[i]!.push(q.id); next[q.id]!.push(i); }
  });
  return { next, ground };
}
const ORDERS: readonly ((q: Cell, r: number, a: number) => number)[] = [
  (q, r) => q.c[1] + r * 2, (q, r) => r * 3 - q.c[1], (q, r, a) => q.c[0] * Math.sin(a) + q.c[2] * Math.cos(a) + r * 3, (q, r) => Math.hypot(q.c[0], q.c[2]) + r * 3, (_, r) => r,
];

test('however a building is taken apart, what still stands is joined to the ground', () => {
  const bad: string[] = [], rng = new Rng(5), out: Loose[] = [];
  let states = 0;
  for (const shape of shapes.values()) {
    const { next, ground } = touching(shape), n = shape.cells.length;
    const firm = (alive: Uint8Array): Uint8Array => {
      const ok = new Uint8Array(n), todo: number[] = [];
      for (let i = 0; i < n; i++) if (alive[i] && ground[i]) { ok[i] = 1; todo.push(i); }
      while (todo.length) for (const j of next[todo.pop()!]) if (alive[j] && !ok[j]) { ok[j] = 1; todo.push(j); }
      return ok;
    };
    const drop = (alive: Uint8Array): void => { while (loosened(shape, alive, [0, 1], out).length) for (const q of out) alive[q.cell] = 0; };
    const joined = firm(new Uint8Array(n).fill(1)), rest = joined.map((v) => 1 - v);
    drop(rest);
    if (rest.some((v) => v)) bad.push(`${shape.name}: ${rest.reduce((k, v) => k + v, 0)} pieces stay up without those below`);
    for (const order of ORDERS) {
      const alive = new Uint8Array(n).fill(1), a = rng.range(0, 6.28), turn = shape.cells.map((q, i) => [i, order(q, rng.range(0, 1), a)] as const).sort((x, y) => x[1] - y[1]), step = Math.max(1, Math.ceil(n / 24));
      for (let k = 0; k < n; k += step) {
        for (const [i] of turn.slice(k, k + step)) alive[i] = 0;
        drop(alive);
        states++;
        const ok = firm(alive), first = alive.findIndex((v, i) => !!v && !ok[i] && !!joined[i]);
        if (first >= 0) bad.push(`${shape.name}: ${shape.cells[first].name} hangs in the air`);
      }
    }
  }
  assert.ok(shapes.size > 100 && states > 10000, `${shapes.size} shapes, ${states} states`);
  assert.deepEqual(bad.slice(0, 10), []);
});
