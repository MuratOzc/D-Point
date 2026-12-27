import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { Drop } from '../../src/play/camera/drop.ts';

test('the camera is somewhere real until the very end of the way down', () => {
  const drop = new Drop(), body = new Vector3(3, 1, -8), cam = new PerspectiveCamera();
  for (let i = 0; i < 4000; i++) {
    cam.position.set(500, 1500, 1350);
    drop.begin(cam, 38);
    cam.position.set(0, 4, 0);
    const left = 10 ** (-i / 500);
    drop.apply(cam, body, 62, 1.9 * (1 - left), () => 0);
    if (!cam.position.toArray().every(Number.isFinite)) assert.fail(`${cam.position.toArray()} with ${left} of the way left`);
  }
});
