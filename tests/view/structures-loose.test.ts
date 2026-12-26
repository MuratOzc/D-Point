import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { Chunks } from '../../src/view/env/houses/chunks.ts';
import type { Form } from '../../src/view/env/houses/forms.ts';
import { surf } from '../../src/view/env/houses/surfaces.ts';

test('what breaks out of a wall comes to lie on a flat side, close to the ground', () => {
  const sizes: Record<'sheet' | 'door' | 'post' | 'tile' | 'stone' | 'lump' | 'slab', readonly [number, number, number]> = { sheet: [0.6, 0.9, 0.012], door: [1, 2.4, 0.03], post: [0.05, 1.2, 0.05], tile: [0.4, 0.028, 0.4], stone: [0.3, 0.24, 0.28], lump: [0.2, 0.15, 0.18], slab: [0.7, 0.45, 0.13] };
  const most = { sheet: 0.2, door: 0.45, post: 0.6, tile: 0.2, stone: 0.8, lump: 0.55, slab: 1 }, kinds = Object.keys(sizes) as (keyof typeof sizes)[];
  const forms = { lump: 'stone', slab: 'slab' } as Partial<Record<string, Form>>, c = new Chunks(700, new THREE.Material(), new THREE.Material(), { height: () => 0, floor: () => null, indoors: () => false }, { block: 0.8, stone: 0.2, slab: 0.2 }), stuff = { out: surf('corrugated'), core: surf('zinc'), surface: 'metal' as const }, q = new THREE.Quaternion(), e = new THREE.Euler(), r = Math.random;
  for (let i = 0; i < 100; i++) for (const k of kinds) c.add(forms[k] ?? 'block', (i % 10) * 6, 3 + r() * 4, Math.floor(i / 10) * 6, ...sizes[k], q.setFromEuler(e.set(r() * 0.3, r() * 6, r() * 0.3)), [r() * 3, 1, r() * 3], 1.2, stuff, -1);
  for (let t = 0; c.moving && t < 10; t += 1 / 60) c.update(1 / 60);
  assert.equal(c.moving, 0);
  const m = new THREE.Matrix4(), box = new THREE.Box3();
  const meshes = c.group.children as THREE.InstancedMesh[], lying = kinds.filter((k) => !forms[k]);
  assert.deepEqual(meshes.map((mesh) => mesh.count), [500, 100, 100]);
  meshes.forEach((mesh, j) => { for (let i = 0; i < mesh.count; i++) {
    const kind = j === 0 ? lying[i % lying.length] : j === 1 ? 'lump' : 'slab';
    mesh.getMatrixAt(i, m);
    box.setFromCenterAndSize(new THREE.Vector3(), new THREE.Vector3(2, 2, 2)).applyMatrix4(m);
    assert.ok(box.max.y - box.min.y < most[kind], `a ${kind} stands ${(box.max.y - box.min.y).toFixed(2)} m high`);
    assert.ok(box.min.y < 0.5, `a ${kind} hangs ${box.min.y.toFixed(2)} m above the ground`);
  } });
});
