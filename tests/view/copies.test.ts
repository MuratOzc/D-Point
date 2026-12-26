import assert from 'node:assert/strict';
import test from 'node:test';
import { Copies } from '../../src/view/gpu/copies.ts';
import type { Side } from '../../src/view/gpu/sides.ts';

const shapes = [{ start: 0, count: 30 }, { start: 30, count: 60 }];
const sides: (readonly Side[])[] = [];
sides[1] = [{ start: 0, count: 12, way: 0, low: 0 }, { start: 12, count: 18, way: 6, low: 0 }, { start: 30, count: 30, way: 4, low: 0 }];
const room = () => ({ starts: new Int32Array(16), counts: new Int32Array(16), copies: new Int32Array(16), table: new Uint32Array(64) });
type Room = ReturnType<typeof room>;
const told = ({ starts, counts, copies, table }: Room, calls: number) => Array.from({ length: calls }, (_, k) => ({ from: starts[k], count: counts[k], ids: [...table.subarray(table[k], table[k] + copies[k])] }));

test('things of one shape, rank and view share a call, near ranks first', () => {
  const c = new Copies(), out = room();
  c.begin(2, 5);
  c.add(7, 0, 9, 0, false); c.add(3, 1, 4, 0b101, false); c.add(8, 0, 9, 0, false); c.add(5, 1, 4, 0b101, false); c.add(6, 1, 4, 0b011, false);
  const { calls, more } = c.write(out, shapes, sides, 2);
  assert.deepEqual(told(out, calls), [{ from: 60, count: 12, ids: [3, 5] }, { from: 120, count: 30, ids: [3, 5] }, { from: 60, count: 30, ids: [6] }, { from: 0, count: 30, ids: [7, 8] }]);
  assert.equal(more, (12 + 30 + 30) / 3);
});
test('things that must keep their order are not put together', () => {
  const c = new Copies(), out = room();
  c.begin(2, 3);
  for (const id of [4, 2, 9]) c.add(id, 0, 0, 0, true);
  assert.deepEqual(told(out, c.write(out, shapes, sides, 2).calls).map((x) => x.ids), [[4], [2], [9]]);
});
