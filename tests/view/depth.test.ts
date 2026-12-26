import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { lensOf } from '../../src/view/gpu/depth.ts';

test('both orders of depth give the distance back, and the reversed one keeps it to the horizon', () => {
  for (const near of [0.08, 0.25, 1.5, 6]) {
    const cam = new THREE.PerspectiveCamera(60, 1.6, near, 30000), e = cam.projectionMatrix.elements, lens = new THREE.Vector2();
    for (const m of [near * 1.01, 10, 300, 3000, 25000]) {
      const z = ((-e[10] * m + e[14]) / m + 1) / 2;
      lensOf(cam, false, lens);
      assert.ok(Math.abs(1 / (z * lens.x + lens.y) / m - 1) < 1e-6, `usual, near ${near}, ${m} m`);
      lensOf(cam, true, lens);
      assert.ok(Math.abs(1 / (Math.fround(1 - z) * lens.x + lens.y) / m - 1) < 1e-6, `reversed, near ${near}, ${m} m`);
      assert.ok(lens.x > 0);
    }
  }
});
