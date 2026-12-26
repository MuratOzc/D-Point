import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { shape, weld, welded } from '../../src/view/vehicles/lod.ts';

test('welding keeps every triangle to the last bit and stores shared corners once', () => {
  const src = new THREE.SphereGeometry(1.3, 24, 16).toNonIndexed(), n = src.getAttribute('position').count;
  src.setAttribute('tint', new THREE.BufferAttribute(Uint8Array.from({ length: n * 3 }, (_, i) => (i < n * 1.5 ? 40 : 200)), 3, true));
  const out = weld(src), back = out.toNonIndexed();
  assert.ok(out.getAttribute('position').count < n / 3);
  assert.equal(out.getAttribute('tint').normalized, true);
  for (const [name, a] of Object.entries(src.attributes)) assert.deepEqual(back.getAttribute(name).array, a.array, name);
});

test('the coarser steps of a welded shape are those of the shape it was made from', () => {
  const src = new THREE.TorusGeometry(1, 0.3, 12, 40).toNonIndexed(), out = welded(src);
  assert.equal(shape(out, 0), out);
  for (const step of [1, 2]) {
    const a = shape(src, step), b = shape(out, step);
    assert.deepEqual(b.index!.array, a.index!.array);
    for (const name of Object.keys(a.attributes)) assert.deepEqual(b.getAttribute(name).array, a.getAttribute(name).array, `${name} ${step}`);
  }
});
