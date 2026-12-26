import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { bySide, facing, runsIn } from '../../src/view/gpu/sides.ts';

const box = new THREE.BoxGeometry(4, 3, 2), ball = new THREE.SphereGeometry(1.5, 8, 6);
const at = [...box.getAttribute('position').array, ...ball.getAttribute('position').array], first = box.getAttribute('position').count;
const index = new Uint32Array([...box.index!.array, ...Array.from(ball.index!.array, (i) => i + first)]);
const triples = (l: ArrayLike<number>) => Array.from({ length: l.length / 3 }, (_, i) => `${l[i * 3]} ${l[i * 3 + 1]} ${l[i * 3 + 2]}`).sort();

test('sorting by side keeps every triangle', () => {
  const sorted = index.slice(), sides = bySide(sorted, at, 0, sorted.length);
  assert.deepEqual(triples(sorted), triples(index));
  assert.equal(sides.reduce((n, s) => n + s.count, 0), index.length);
  assert.equal(sides.length, 7);
});
test('no triangle that looks at the eye is left out', () => {
  const sorted = index.slice(), sides = bySide(sorted, at, 0, sorted.length), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), t = new THREE.Triangle(), n = new THREE.Vector3();
  let left = 0;
  for (let k = 0; k < 300; k++) {
    const eye = new THREE.Vector3().setFromSphericalCoords(0.5 + (k % 30), Math.acos(1 - (2 * (k + 0.5)) / 300), k * 2.39996), bits = facing(sides, eye.x, eye.y, eye.z);
    sides.forEach((s, i) => {
      if (bits & (1 << i)) return;
      left++;
      for (let q = s.start; q < s.start + s.count; q += 3) {
        t.set(a.fromArray(at, sorted[q] * 3), b.fromArray(at, sorted[q + 1] * 3), c.fromArray(at, sorted[q + 2] * 3)).getNormal(n);
        assert.ok(n.dot(eye) - n.dot(a) <= 0);
      }
    });
  }
  assert.ok(left > 300);
});
test('sides next to each other are one run', () => {
  assert.equal(runsIn(0b0), 0);
  assert.equal(runsIn(0b1111), 1);
  assert.equal(runsIn(0b1011001), 3);
  assert.equal(runsIn(0b1000000000000001), 2);
});
