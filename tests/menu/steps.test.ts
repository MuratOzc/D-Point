import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ahead } from '../../src/menu/look/steps.ts';

function box(name: string, left: number, top: number, width: number, height: number, g?: string, flags: string[] = []): HTMLElement {
  return { name, dataset: { g }, classList: { contains: (c: string) => flags.includes(c) }, hasAttribute: (a: string) => flags.includes(a), getBoundingClientRect: () => ({ left, top, right: left + width, bottom: top + height, width, height }) } as unknown as HTMLElement;
}
const name = (n: HTMLElement | null) => (n as unknown as { name: string } | null)?.name;

test('the frame goes to the nearest thing and enters a group at its chosen one', () => {
  const maps = [0, 1, 2].map((i) => box(`map${i}`, 0, i * 100, 200, 80, 'map', i === 2 ? ['on'] : [])), sizes = [0, 1, 2].map((i) => box(`size${i}`, 600 + i * 100, 0, 90, 50, 'size', i === 1 ? ['on'] : [])), all = [...maps, ...sizes];
  assert.equal(name(ahead(maps[0]!, all, [0, 1])), 'map1');
  assert.equal(name(ahead(maps[0]!, all, [1, 0])), 'size1');
  assert.equal(name(ahead(sizes[1]!, all, [1, 0])), 'size2');
  assert.equal(name(ahead(sizes[0]!, all, [-1, 0])), 'map2');
  assert.equal(ahead(maps[0]!, all, [0, -1]), null);
});
test('a sequence is walked in its written order, wherever its parts stand', () => {
  const row = [box('one', 300, 0, 50, 50, 's', ['data-seq']), box('two', 0, 300, 50, 50, 's', ['data-seq']), box('three', 600, 300, 50, 50, 's', ['data-seq'])];
  assert.equal(name(ahead(row[0]!, row, [1, 0])), 'two');
  assert.equal(name(ahead(row[1]!, row, [1, 0])), 'three');
});
