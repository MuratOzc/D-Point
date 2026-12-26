import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawShape } from '../../src/view/env/houses/draw.ts';
import { layerOf } from '../../src/view/env/houses/surfaces.ts';
import { defineBuilding, type RoofId } from '../../src/world/structures/index.ts';

test('timber framing hangs on the upright panels of a house, never on the slanted ones of its gables', () => {
  const timber = layerOf('timber');
  let slanted = 0;
  for (const [type, pitch] of [['gable', 50], ['halfhip', 52], ['mansard', 60]] as [RoofId, number][]) for (const width of [7, 10, 13]) {
    const shape = defineBuilding({ name: 'framed', size: [width, 9], storeys: 2, wall: 'halftimber', roof: { type, cover: 'tile', axis: 'z', pitch, dormers: 0 }, facade: { window: 'none' } });
    const { aCell, aDat } = drawShape(shape, 'whole').pack(), framed = new Set<number>();
    for (let v = 0; v < aCell.length / 4; v++) if (aDat[v * 4] === timber) framed.add(aCell[v * 4]);
    let upright = 0;
    shape.cells.forEach(({ form }, i) => {
      if (form.t !== 'panel' || shape.walls[form.wall].inner) return;
      const [s0, , s1, , s2, , s3] = form.quad;
      if (Math.abs(s0 - s3) < 0.01 && Math.abs(s1 - s2) < 0.01) { if (framed.has(i)) upright++; return; }
      slanted++;
      assert.ok(!framed.has(i), `${type} ${width} m: a frame on the slanted panel ${form.quad.map((q) => q.toFixed(1)).join(' ')}`);
    });
    assert.ok(upright > 8, `${type} ${width} m: ${upright} framed panels`);
  }
  assert.ok(slanted > 20, `${slanted} slanted panels`);
});
