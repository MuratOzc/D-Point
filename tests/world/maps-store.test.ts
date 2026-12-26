import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MapId } from '../../src/core/types/ids.ts';
import { MAPS } from '../../src/world/maps/list.ts';
import { createMap as build } from '../../src/world/map.ts';
import { createMap } from '../helpers/maps.ts';

type Any = Record<string, unknown>;
function differences(a: unknown, b: unknown) {
  const seen = new Set<object>(), found: string[] = [], todo: [string, unknown, unknown][] = [['map', a, b]];
  let numbers = 0;
  while (todo.length) {
    const [at, x, y] = todo.pop()!;
    if (Object.is(x, y) || (typeof x === 'function' && typeof y === 'function')) continue;
    if (typeof x !== 'object' || typeof y !== 'object' || !x || !y || x.constructor !== y.constructor) { found.push(`${at}: ${String(x)} and ${String(y)}`); continue; }
    if (seen.has(x)) continue;
    seen.add(x);
    if (ArrayBuffer.isView(x) && ArrayBuffer.isView(y)) {
      numbers += (x as Uint8Array).length;
      if (Buffer.compare(new Uint8Array(x.buffer, x.byteOffset, x.byteLength), new Uint8Array(y.buffer, y.byteOffset, y.byteLength))) found.push(`${at}: other numbers`);
    } else if (x instanceof Map || x instanceof Set) todo.push([`${at}()`, [...x as Iterable<unknown>], [...y as Iterable<unknown>]]);
    else for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) todo.push([`${at}.${k}`, (x as Any)[k], (y as Any)[k]]);
  }
  return { found, numbers };
}

const only = process.env.MAPS?.split(',') ?? ['snow'];
for (const { id } of MAPS) if (only.includes(id)) test(`${id}: a map from the store of the tests is the same as a built one`, async () => {
  const seed = 7 as number, one = (f: typeof build) => f(id as MapId, seed);
  await one(createMap);
  const { found, numbers } = differences(await one(createMap), await one(build));
  assert.deepEqual(found.slice(0, 20), []);
  assert.ok(numbers > 1e7, `${numbers} numbers compared`);
});
