import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMap } from '../../src/world/make.ts';
import { proveFile } from '../helpers/made.ts';

proveFile('city', 650);
for (const id of ['coast', 'desert', 'valley'] as const) proveFile(id, 1900);

for (const id of ['valley', 'snow', 'coast'] as const) test(`${id}: it is made in time`, { skip: !!process.env.CI }, async () => {
  let best = Infinity;
  for (let k = 0; k < 3 && best > 5000; k++) { const t = performance.now(); await createMap(id); best = Math.min(best, performance.now() - t); }
  assert.ok(best < 6000, `${best} ms`);
});
