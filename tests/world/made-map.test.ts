import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { Rng } from '../../src/core/math.ts';
import { Unpacker } from '../../src/world/made/sheets.ts';
import { BUILT, madeMaps } from '../../tools/made-maps.ts';
import { SRC, mapFiles } from '../../tools/map-files.ts';
import { openMap } from '../../server/maps.ts';
import { differences } from '../helpers/differences.ts';
import { proveFile } from '../helpers/made.ts';
import { makeMap } from '../helpers/map-store.ts';
import { finished } from '../helpers/maps.ts';

proveFile('snow', 1900);
for (const id of ['city', 'coast', 'desert', 'valley'] as const) test(`${id}: another making puts the same things in the same places as the file`, async () => {
  finished();
  const made = await makeMap(id), read = await openMap(id);
  for (const k of ['roadMap', 'splat', 'scenery', 'props', 'buildings', 'decks', 'ledges', 'roads', 'spawns', 'zones'] as const) assert.deepEqual(differences(made[k], read[k]).found, [], k);
});
test('a file arrives in any pieces, and a short or foreign one is refused', () => {
  const file = readFileSync(join(BUILT, madeMaps().city!)), rng = new Rng(9), u = new Unpacker();
  for (let at = 0; at < file.length;) { const n = 1 + rng.int(at < 4000 ? 7 : 300_000); u.push(file.subarray(at, at + n)); at += n; }
  const whole = new Unpacker();
  whole.push(file);
  assert.deepEqual(u.done(), whole.done());
  for (const [name, a] of Object.entries(whole.sheets)) assert.equal(Buffer.compare(new Uint8Array(u.sheets[name].buffer), new Uint8Array(a.buffer)), 0, name);
  const short = new Unpacker();
  short.push(file.subarray(0, file.length - 1));
  assert.throws(() => short.done(), /cut short/);
  assert.throws(() => new Unpacker().push(new TextEncoder().encode('<!doctype html>')), /no file of a map/);
});
test('neither the page nor the server carries the making of maps', () => {
  const maker = join(SRC, 'world', 'make.ts'), reach = (...roots: string[]) => mapFiles('city', roots);
  assert.ok(reach('dev/lab/benches/props.ts').includes(maker));
  for (const roots of [['main.tsx', 'play/session/map.worker.ts'], ['../server/index.ts', '../server/roomWorker.ts']]) {
    const files = reach(...roots);
    assert.ok(files.includes(join(SRC, 'world', 'made', 'read.ts')), roots[0]);
    assert.ok(!files.includes(maker), roots[0]);
  }
});
