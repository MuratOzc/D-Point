import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drop, few, unpacking } from '../../src/view/gpu/drop.ts';

test('gives the memory of an array back at once', () => {
  const a = new Uint8Array(1000), b = new Float32Array(a.buffer);
  drop(a, null, undefined);
  assert.deepEqual([a.length, b.length, a.buffer.byteLength], [0, 0, 0]);
});

const later = () => new Promise<void>((done) => { setTimeout(done, 1); });

test('works through a list a few at a time', async () => {
  const seen: number[] = [];
  let now = 0, most = 0;
  await few([1, 2, 3, 4, 5, 6, 7], 3, async (x, i) => { most = Math.max(most, ++now); await later(); seen[i] = x; now--; });
  assert.deepEqual(seen, [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(most, 3);
});

test('unpacks twelve pictures at a time and goes on after a broken one', async () => {
  let now = 0, most = 0;
  const all = await Promise.allSettled(Array.from({ length: 40 }, (_, i) => unpacking(async () => {
    most = Math.max(most, ++now);
    await later();
    now--;
    if (i % 5 === 0) throw new Error('broken');
    return i;
  })));
  assert.equal(most, 12);
  assert.equal(all.filter((x) => x.status === 'fulfilled').length, 32);
  assert.equal(await unpacking(async () => 'free'), 'free');
});
