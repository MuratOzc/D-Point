import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Farm } from '../../src/world/terrain/farm.ts';
import { Fields } from '../../src/world/terrain/fields.ts';

const HOME = 2190, BORDER = 1900, fields = new Fields(0.2, 44), farm = new Farm(fields, HOME, (x, z) => Math.sin(x / 1700) + Math.cos(z / 1900));
const spots = (reach: number, n: number) => Array.from({ length: n }, (_, i) => [((i * 0.754877) % 1) * 2 * reach - reach, ((i * 0.569840) % 1) * 2 * reach - reach] as const);

test('inside the border ploughed plots and standing crops stay where the hedges and the wheels know them', () => {
  for (const [x, z] of spots(BORDER, 6000)) {
    const was = fields.at(x, z), is = farm.at(x, z);
    if (was.kind === 2 || was.kind === 3) assert.deepEqual([is.kind, is.id, Math.min(is.edge, 4)], [was.kind, was.id, Math.min(was.edge, 4)], `${x}, ${z}`);
    else assert.ok(is.kind !== 3 || (is.id >= 0.3 && is.id < 0.48) || (is.id >= 0.62 && is.id < 0.76), `no tall crop at ${x}, ${z}`);
  }
});

test('outside the border the land falls into plots of many sizes and directions', () => {
  const sizes: number[] = [], angles = new Set<number>();
  farm.parcels(6000, (p) => { sizes.push(p.w * p.h); angles.add(Math.round(p.angle * 10)); });
  sizes.sort((a, b) => a - b);
  assert.ok(sizes[Math.floor(sizes.length * 0.9)] > 5 * sizes[Math.floor(sizes.length * 0.1)]);
  assert.ok(angles.size >= 12, `${angles.size} directions`);
});
