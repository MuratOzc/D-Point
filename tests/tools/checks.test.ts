import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { matchesGlob, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { MAPS } from '../../src/world/maps/list.ts';
import { sourcesOf as mapSources } from '../../tools/made-maps.ts';
import { sourcesOf as vehicleSources } from '../../tools/made-vehicles.ts';
import { learn, reaches, share, testFiles } from '../../tools/test.ts';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

test('the machines share every test file, each runs once, and the load is even', () => {
  const files = testFiles('quick'), times: Record<string, number> = { 'tests/a.test.ts': 40, 'tests/b.test.ts': 20, 'tests/c.test.ts': 20 };
  assert.ok(files.length > 100 && !files.some((f) => f.includes('.long.')));
  assert.deepEqual([...files, ...testFiles('long')].sort(), testFiles('all'));
  assert.deepEqual(share(files, {}, 4).flat().sort(), files);
  assert.deepEqual(share([...Object.keys(times), 'tests/new.test.ts'], times, 2), [['tests/a.test.ts', 'tests/new.test.ts'], ['tests/b.test.ts', 'tests/c.test.ts']]);
  assert.deepEqual(share(Object.keys(times), times, 2, [50])[0], ['tests/c.test.ts']);
});

test('the times are read from the log of a run', () => {
  const log = 'tests (1)\t2026-12-26T12:51:23Z passed   7, took  19.3 s tests/a.test.ts\ntests (1)\t2026-12-26T12:51:24Z passed   7, took   9.0 s tests/gone.test.ts\n';
  assert.deepEqual(learn(log + log.replace('19.3', '20.3'), ['tests/a.test.ts']), { 'tests/a.test.ts': 19.8 });
});

test('the tests that need the maps are known, also through a helper', () => {
  const maps = (f: string) => reaches(f, 'tests/helpers/maps.ts');
  assert.ok(maps('tests/battle/ground.test.ts') && maps('tests/net/ice-online.test.ts'));
  assert.ok(!maps('tests/tools/checks.test.ts') && !maps('tests/tools/places.test.ts'));
  assert.ok(reaches('tests/view/made-vehicles.test.ts', 'tests/helpers/made-vehicles.ts'));
});

test('a change to anything maps or vehicles are made from renews the files kept for the checks', () => {
  const globs = [.../^ {6}- (\S+)$/gm[Symbol.matchAll](readFileSync(`${ROOT}.github/workflows/built.yml`, 'utf8'))].map((m) => m[1]), made = [...MAPS.flatMap((m) => mapSources(m.id)), ...vehicleSources()];
  const files = [...new Set(made.map((f) => relative(ROOT, f).replaceAll('\\', '/')))].filter((f) => !f.startsWith('node_modules/'));
  assert.ok(files.length > 200);
  assert.deepEqual(files.filter((f) => !globs.some((g) => matchesGlob(f, g))), []);
});
