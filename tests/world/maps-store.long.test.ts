import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAPS } from '../../src/world/maps/list.ts';
import { createMap as build } from '../../src/world/make.ts';
import { differences } from '../helpers/differences.ts';
import { createMap } from '../helpers/maps.ts';

const only = process.env.MAPS?.split(',') ?? ['snow'];
for (const { id } of MAPS) if (only.includes(id)) test(`${id}: a map from the store of the tests is the same as a built one`, async () => {
  await createMap(id);
  const { found, numbers } = differences(await createMap(id), await build(id));
  assert.deepEqual(found.slice(0, 20), []);
  assert.ok(numbers > 1e7, `${numbers} numbers compared`);
});
