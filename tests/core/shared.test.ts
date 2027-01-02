import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Shared } from '../../src/core/shared.ts';

test('a download is shared, and one that failed is tried again', async () => {
  const s = new Shared();
  let runs = 0, online = false;
  const load = async () => { runs++; await Promise.resolve(); if (!online) throw new TypeError('Failed to fetch'); };
  assert.equal(s.asked, false);
  const both = [s.get(load), s.get(load)];
  for (const p of both) await assert.rejects(p);
  assert.deepEqual([runs, s.asked], [1, true]);
  online = true;
  await s.get(load);
  await s.get(load);
  assert.equal(runs, 2);
  s.forget();
  assert.equal(s.asked, false);
  await s.get(load);
  assert.equal(runs, 3);
});
