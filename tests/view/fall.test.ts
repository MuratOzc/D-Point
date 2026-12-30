import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { blankWeather } from '../../src/world/weather.ts';
import { Fall } from '../../src/view/env/sky/fall.ts';

test('turning an orbiting camera does not tilt rain streaks, while vehicle speed still does', () => {
  const fall = new Fall('low', ['rain']), cam = new THREE.PerspectiveCamera(62, 16 / 9, 0.25, 10000);
  const w = { ...blankWeather(), rain: 1, wind: [2, 0] as [number, number] }, zero = new THREE.Vector3();
  const rel = (fall.group.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>).material.uniforms.rel.value as THREE.Vector3;

  cam.position.set(0, 4, -12);
  fall.update(cam, 1 / 60, w, 1, false, zero);
  const base = rel.clone();

  for (let i = 1; i <= 15; i++) {
    const a = (i / 15) * (Math.PI / 2);
    cam.position.set(Math.sin(a) * 12, 4, -Math.cos(a) * 12);
    fall.update(cam, 1 / 60, w, 1, false, zero);
    assert.ok(rel.distanceTo(base) < 1e-6, `orbit tilted rain rel to ${rel.toArray().map((n) => n.toFixed(2))}`);
  }

  const fast = new THREE.Vector3(0, 0, 120);
  for (let i = 0; i < 60; i++) fall.update(cam, 1 / 60, w, 1, false, fast);
  assert.ok(rel.z < -100, `expected rain to streak back against vehicle motion, got rel.z=${rel.z.toFixed(1)}`);
  fall.dispose();
});
