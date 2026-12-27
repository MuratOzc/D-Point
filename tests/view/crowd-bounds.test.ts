import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { Crowd } from '../../src/view/gpu/crowd.ts';

type Shapes = { _geometryInfo: { boundingBox: THREE.Box3 | null; boundingSphere: THREE.Sphere | null }[] };
const bounds = (m: object) => (m as Shapes)._geometryInfo.map((g) => ({ box: g.boundingBox, ball: g.boundingSphere }));

test('a crowd knows the same boxes and spheres as three', () => {
  for (const indexed of [true, false]) {
    const shapes = [new THREE.TorusKnotGeometry(2, 0.6, 24, 6), new THREE.BoxGeometry(1, 7, 3), new THREE.ConeGeometry(4, 1, 5)].map((g, i) => (indexed ? g : g.toNonIndexed()).translate(i * 3.3, -i, 0.7 * i));
    const verts = shapes.reduce((n, g) => n + g.attributes.position.count, 0), index = shapes.reduce((n, g) => n + (g.index?.count ?? 0), 0), size = [3, verts, index] as const;
    const crowd = new Crowd(...size, new THREE.MeshBasicMaterial()), plain = new THREE.BatchedMesh(...size, new THREE.MeshBasicMaterial());
    for (const g of shapes) { crowd.addGeometry(g); plain.addGeometry(g); }
    shapes.forEach((_, i) => { plain.getBoundingBoxAt(i, new THREE.Box3()); plain.getBoundingSphereAt(i, new THREE.Sphere()); });
    assert.deepEqual(bounds(crowd.seal()), bounds(plain), indexed ? 'with an index' : 'without an index');
  }
});
