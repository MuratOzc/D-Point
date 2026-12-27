import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { orderLike } from '../../src/dev/debug/nearest.ts';
import { put, text } from '../../tools/made.ts';

const part = <T>(name: string) => import(new URL(`../../tools/debug/${name}.mjs`, import.meta.url).href) as Promise<T>;
const { filesOf } = await part<{ filesOf(names: string[], out: string): string[] }>('pictures');
const { helpOn } = await part<{ helpOn(word: string): string }>('help');
const { kindOf } = await part<{ kindOf(line: string): { n: number } }>('forecast');

test('pictures for a sheet are found by name and pattern, in the order of their numbers', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dpoint-pictures-'));
  try {
    for (const n of [1, 2, 10]) writeFileSync(join(dir, `a${n}.jpg`), '');
    assert.deepEqual(filesOf(['a*.jpg'], dir).map((f) => f.slice(-7).replace(/^.*[\\/]/, '')), ['a1.jpg', 'a2.jpg', 'a10.jpg']);
    assert.throws(() => filesOf(['b.jpg'], dir), /no picture b\.jpg/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a wrong order names the right one, help knows single orders, waiting for a script is not foretold', () => {
  const known = ['map', 'end', 'eval', 'cam', 'weather'];
  assert.equal(orderLike('finish', known), ', but end');
  assert.equal(orderLike('wether', known), ', but weather');
  assert.equal(orderLike('qqqq', known), '');
  assert.match(helpOn('cam'), /^scene +cam <spot>/);
  assert.ok(helpOn('cam').split('\n').length < 6);
  assert.throws(() => helpOn('zebra'), /no topic and no order "zebra"/);
  assert.equal(kindOf('eval await x').n, 0);
});

test('a made file replaces the one before and leaves nothing beside it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dpoint-put-'));
  try { put(join(dir, 'a.bin'), 'one'); put(join(dir, 'a.bin'), 'two'); assert.equal(text(join(dir, 'a.bin')), 'two'); assert.throws(() => put(join(dir, 'none', 'a.bin'), 'x')); } finally { rmSync(dir, { recursive: true, force: true }); }
});
