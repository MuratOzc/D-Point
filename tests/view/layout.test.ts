import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layoutOf } from '../../src/view/env/terrain/layout.ts';
import { MAPS } from '../../src/world/maps/list.ts';
import { createMap } from '../helpers/maps.ts';

test('the ground shaders made before a map is here are those of the map', async () => {
  for (const { id } of MAPS) {
    const map = await createMap(id), { core, splat, bores } = map, pick = ({ half, n, cell }: typeof core) => ({ half, n, cell });
    assert.deepEqual(layoutOf(id), { id, core: pick(core), splat: { n: splat.n, cell: splat.cell }, bores, ledges: map.ledges.length > 0, iceFields: map.ice?.spec.fields.length ?? 0 });
  }
});
