import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import { Vector3 } from 'three';
import { openMap } from '../../server/maps.ts';
import { Rng } from '../../src/core/math.ts';
import type { MapId } from '../../src/core/types/ids.ts';
import { STEPS, settled } from '../../src/world/made/pack.ts';
import { partsOf } from '../../src/world/make.ts';
import { World, type GameMap } from '../../src/world/map.ts';
import { loadRecipe } from '../../src/world/maps/index.ts';
import { madeMaps } from '../../tools/made-maps.ts';
import { differences } from './differences.ts';
import { finished } from './maps.ts';

const off = (a: Float32Array, b: Float32Array) => a.reduce((most, v, i) => Math.max(most, Math.abs(v - b[i])), 0);

const PLACED = ['roadMap', 'splat', 'scenery', 'props', 'buildings', 'decks', 'ledges', 'roads', 'spawns', 'zones'] as const;
export function sameButRounded(made: GameMap, read: GameMap): void {
  assert.ok(off(made.core.data, read.core.data) <= 0.5 / STEPS.core + 1e-9);
  assert.ok(off(made.coarse.data, read.coarse.data) <= 0.5 / STEPS.coarse + 1e-9);
  for (const k of PLACED) assert.deepEqual(differences(made[k], read[k]).found, [], k);
}

export function proveFile(id: MapId, reach: number): void {
  describe(id, () => {
    let raw: World, computed: World, read: GameMap;
    before(async () => {
      finished();
      const parts = await partsOf(id, await loadRecipe(id));
      raw = new World(parts);
      computed = settled(parts);
      read = await openMap(id);
    });

    test('the map from its file is the computed one in every field, to the last bit', () => {
      const { found, numbers } = differences(computed, read);
      assert.deepEqual(found.filter((f) => !f.startsWith('map.print: ')), []);
      assert.ok(numbers > 3e7, `${numbers} numbers compared`);
      assert.equal(madeMaps()[id], `${id}-${read.print}.bin`);
    });
    test('only the heights are rounded, by half a step at most', () => sameButRounded(raw, read));
    test('the rounding changes no surface, no way and no line of sight', () => {
      const rng = new Rng(3), at = () => rng.range(-reach, reach), none = new Set<number>(), a = new Vector3(), b = new Vector3(), dir = new Vector3();
      let sight = 0, ground = 0, ways = 0, far = 0;
      for (let i = 0; i < 40_000; i++) {
        const x = at(), z = at(), u = at(), v = at();
        if (raw.surface(x, z) !== read.surface(x, z) || raw.shore(x, z) !== read.shore(x, z) || raw.forest(x, z) !== read.forest(x, z) || raw.grass(x, z) !== read.grass(x, z) || raw.rows(x, z) !== read.rows(x, z) || raw.flow(x, z).x !== read.flow(x, z).x) ground++;
        a.set(x, raw.height(x, z) + 2.2, z);
        b.set(u, raw.height(u, v) + 2.2, v);
        if (raw.visible(a, b, none) !== read.visible(a, b, none)) sight++;
        dir.subVectors(b, a).normalize();
        const p = raw.raycastTerrain(a, dir, 900), q = read.raycastTerrain(a, dir, 900);
        if (p < 0 !== q < 0 || Math.abs(p - q) > 0.5) far++;
      }
      for (let i = 0; i < 150; i++) { const w = [at(), at(), at(), at()] as const; if (JSON.stringify(raw.findPath(...w)) !== JSON.stringify(read.findPath(...w))) ways++; }
      assert.deepEqual({ sight, ground, ways }, { sight: 0, ground: 0, ways: 0 });
      assert.deepEqual(differences(raw.cost, (read as World).cost).found, []);
      assert.ok(far <= 8, `${far} of 40000 rays that graze the ground end elsewhere`);
    });
    test('craters, breaches and reopened ways go the same on both', () => {
      const maps = [computed, read], c = { x: 25, z: -10, radius: 4, depth: 1.2, at: 0 };
      for (const m of maps) { m.applyCrater(c as Parameters<GameMap['applyCrater']>[0]); const gone = new Set([m.buildings![0].first]); m.bind!(gone); m.reopen(c.x, c.z, 8, gone); }
      assert.deepEqual(differences(computed.core, read.core).found, []);
      assert.deepEqual(differences(computed.cost, (read as World).cost).found, []);
      for (const m of maps) { m.clearCraters!(); m.bind!(new Set()); }
      for (const k of ['core', 'roadMap', 'cost', 'rays'] as const) assert.deepEqual(differences(computed[k as 'core'], (read as World)[k as 'core']).found, [], k);
    });
  });
}
