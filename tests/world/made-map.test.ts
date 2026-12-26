import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { before, test } from 'node:test';
import { Vector3 } from 'three';
import { openMap } from '../../server/maps.ts';
import { Rng } from '../../src/core/math.ts';
import { STEPS, settled } from '../../src/world/made/pack.ts';
import { Unpacker } from '../../src/world/made/sheets.ts';
import { partsOf } from '../../src/world/make.ts';
import { World, type GameMap } from '../../src/world/map.ts';
import { loadRecipe } from '../../src/world/maps/index.ts';
import { BUILT, madeMaps } from '../../tools/made-maps.ts';
import { differences } from '../helpers/differences.ts';
import { finished } from '../helpers/maps.ts';

let raw: World, computed: World, read: GameMap;
before(async () => {
  finished();
  const parts = await partsOf('city', await loadRecipe('city'));
  raw = new World(parts);
  computed = settled(parts);
  read = await openMap('city');
});
const off = (a: Float32Array, b: Float32Array) => a.reduce((most, v, i) => Math.max(most, Math.abs(v - b[i])), 0);

test('the city from its file is the computed one in every field, to the last bit', () => {
  const { found, numbers } = differences(computed, read);
  assert.deepEqual(found.filter((f) => !f.startsWith('map.print: ')), []);
  assert.ok(numbers > 3e7, `${numbers} numbers compared`);
  assert.equal(madeMaps().city, `city-${read.print}.bin`);
});
test('only the heights are rounded, by half a step at most', () => {
  assert.ok(off(raw.core.data, read.core.data) <= 0.5 / STEPS.core + 1e-9);
  assert.ok(off(raw.coarse.data, read.coarse.data) <= 0.5 / STEPS.coarse + 1e-9);
  for (const k of ['roadMap', 'splat', 'scenery', 'props', 'buildings', 'decks', 'ledges', 'roads', 'spawns', 'zones'] as const) assert.deepEqual(differences(raw[k], read[k]).found, [], k);
});
test('the rounding changes no surface, no way and no line of sight', () => {
  const rng = new Rng(3), at = () => rng.range(-650, 650), none = new Set<number>(), a = new Vector3(), b = new Vector3(), dir = new Vector3();
  let sight = 0, ground = 0, ways = 0, far = 0;
  for (let i = 0; i < 40_000; i++) {
    const x = at(), z = at(), u = at(), v = at();
    if (raw.surface(x, z) !== read.surface(x, z) || raw.shore(x, z) !== read.shore(x, z) || raw.forest(x, z) !== read.forest(x, z) || raw.grass(x, z) !== read.grass(x, z)) ground++;
    a.set(x, raw.height(x, z) + 2.2, z);
    b.set(u, raw.height(u, v) + 2.2, v);
    if (raw.visible(a, b, none) !== read.visible(a, b, none)) sight++;
    dir.subVectors(b, a).normalize();
    const p = raw.raycastTerrain(a, dir, 900), q = read.raycastTerrain(a, dir, 900);
    if (p < 0 !== q < 0 || Math.abs(p - q) > 0.5) far++;
  }
  for (let i = 0; i < 150; i++) { const w = [at(), at(), at(), at()] as const; if (JSON.stringify(raw.findPath(...w)) !== JSON.stringify(read.findPath(...w))) ways++; }
  const made = (read as World).cost, cost = raw.cost.reduce((n, c, i) => n + (c !== made[i] ? 1 : 0), 0), shut = raw.cost.reduce((n, c, i) => n + ((c === 255) !== (made[i] === 255) ? 1 : 0), 0);
  assert.deepEqual({ sight, ground, ways, shut }, { sight: 0, ground: 0, ways: 0, shut: 0 });
  assert.ok(far <= 8, `${far} of 40000 rays that graze the ground end elsewhere`);
  assert.ok(cost < 150, `${cost} of ${raw.cost.length} squares cost bots another trifle`);
});
test('craters, breaches and reopened ways go the same on both', () => {
  const maps = [computed, read], c = { x: 25, z: -10, radius: 4, depth: 1.2, at: 0 };
  for (const m of maps) { m.applyCrater(c as Parameters<GameMap['applyCrater']>[0]); const gone = new Set([m.buildings![0].first]); m.bind!(gone); m.reopen(c.x, c.z, 8, gone); }
  assert.deepEqual(differences(computed.core, read.core).found, []);
  assert.deepEqual(differences(computed.cost, (read as World).cost).found, []);
  for (const m of maps) { m.clearCraters!(); m.bind!(new Set()); }
  for (const k of ['core', 'roadMap', 'cost', 'rays'] as const) assert.deepEqual(differences(computed[k as 'core'], (read as World)[k as 'core']).found, [], k);
});
test('a file arrives in any pieces, and a short or foreign one is refused', () => {
  const file = readFileSync(join(BUILT, madeMaps().city!)), rng = new Rng(9), u = new Unpacker();
  for (let at = 0; at < file.length;) { const n = 1 + rng.int(at < 4000 ? 7 : 300_000); u.push(file.subarray(at, at + n)); at += n; }
  assert.equal(u.done().print, read.print);
  assert.equal(Buffer.compare(new Uint8Array(u.sheets.core.buffer), new Uint8Array(read.core.data.buffer)), 0);
  const short = new Unpacker();
  short.push(file.subarray(0, file.length - 1));
  assert.throws(() => short.done(), /cut short/);
  assert.throws(() => new Unpacker().push(new TextEncoder().encode('<!doctype html>')), /no file of a map/);
});
