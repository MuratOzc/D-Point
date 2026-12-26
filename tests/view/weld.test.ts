import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { weld } from '../../src/view/vehicles/lod.ts';

test('welding keeps every triangle to the last bit and stores shared corners once', () => {
  const src = new THREE.SphereGeometry(1.3, 24, 16).toNonIndexed(), n = src.getAttribute('position').count;
  src.setAttribute('tint', new THREE.BufferAttribute(Uint8Array.from({ length: n * 3 }, (_, i) => (i < n * 1.5 ? 40 : 200)), 3, true));
  const out = weld(src), back = out.toNonIndexed();
  assert.ok(out.getAttribute('position').count < n / 3);
  assert.equal(out.getAttribute('tint').normalized, true);
  for (const [name, a] of Object.entries(src.attributes)) assert.deepEqual(back.getAttribute(name).array, a.array, name);
});
