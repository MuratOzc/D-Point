import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GroundId, VehicleId } from '../../src/core/types/ids.ts';
import { getGround } from '../../src/content/index.ts';
import { getModel } from '../../src/view/vehicles/index.ts';
import { bakeShades, packShades, readShades, type Shades } from '../../src/view/vehicles/shades.ts';

test('the file of vehicle shades gives back every shade as it was computed', () => {
  const made = new Map<VehicleId, Shades>((['tiger1', 'nkl26', 't90m'] as GroundId[]).map((id) => [id, bakeShades(getGround(id), getModel(id))])), back = readShades(packShades(made).buffer as ArrayBuffer);
  assert.deepEqual([...back.keys()], [...made.keys()]);
  for (const [id, want] of made) for (const part of ['hull', 'turret'] as const) {
    const a = want[part], b = back.get(id)![part];
    assert.deepEqual(b.tex.image, a.tex.image, `${id} ${part}`);
    assert.deepEqual([b.min, b.inv], [a.min, a.inv], `${id} ${part}`);
  }
});

test('a page that is no file of shades is refused', () => {
  assert.throws(() => readShades(new TextEncoder().encode('<!doctype html><title>D Point</title>').buffer as ArrayBuffer), /no file/);
});
