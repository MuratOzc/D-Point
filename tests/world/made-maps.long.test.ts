import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMap } from '../../src/world/make.ts';
import { proveFile } from '../helpers/made.ts';
import { leastEffort } from '../helpers/pace.ts';

proveFile('city', 650);
for (const id of ['coast', 'desert', 'valley'] as const) proveFile(id, 1900);

for (const id of ['valley', 'snow', 'coast'] as const) test(`${id}: it is made in time`, async () => {
  const units = await leastEffort(() => createMap(id), 10);
  assert.ok(units < 12, `${units.toFixed(1)} units of work`);
});
