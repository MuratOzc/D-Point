import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Quaternion } from 'three';
import { DEG } from '../../src/core/math.ts';
import { Feel } from '../../src/play/camera/feel.ts';
import { makeVehicle } from '../helpers/dynamics.ts';
import { GROUND } from '../helpers/gunner.ts';

const lens = () => new PerspectiveCamera(50, 16 / 9, 0.25, 3e4);

test('knocks move the camera a little and never for long, and the setting turns them off', () => {
  const def = GROUND.find((d) => d.id === 'tiger1')!, v = makeVehicle(def), cam = lens(), gun = def.weapons[0].ammo[0].shell;
  const run = (fps: number, strength: number, s: number, shake: (t: number) => number) => {
    const feel = new Feel(), seen = { far: 0, tilt: 0, end: 0 };
    feel.update(1 / fps, v, def, 0, [0, 0]);
    feel.shot(gun, [0, 0, 1]);
    v.vel.set(0, 3, 0);
    for (let t = 0; t < s; t += 1 / fps) {
      if (t > 0.05) v.vel.set(0, 0, 0);
      feel.update(1 / fps, v, def, shake(t), [0, 0]);
      cam.position.set(0, 0, 0);
      cam.quaternion.identity();
      feel.apply(cam, 'chase', 1, strength);
      seen.end = cam.position.length() + cam.quaternion.angleTo(new Quaternion());
      seen.far = Math.max(seen.far, cam.position.length());
      seen.tilt = Math.max(seen.tilt, cam.quaternion.angleTo(new Quaternion()) / DEG);
    }
    v.vel.set(0, 0, 0);
    return seen;
  };
  for (const fps of [30, 60, 144]) {
    const hard = run(fps, 1, 2, (t) => 1.6 * Math.exp(-3 * t)), knock = run(fps, 1, 1, () => 0);
    assert.ok(hard.far < 0.7 && hard.tilt < 1.8, `${fps} fps: moved ${hard.far.toFixed(2)} m, tilted ${hard.tilt.toFixed(2)} deg`);
    assert.ok(knock.far > 0.02 && knock.tilt > 0.15 && knock.end < 0.001, `${fps} fps: a shot moves ${knock.far.toFixed(3)} m, ${knock.tilt.toFixed(2)} deg, ${knock.end.toFixed(5)} left after a second`);
  }
  const none = run(60, 0, 1, () => 1.6);
  assert.deepEqual([none.far, none.tilt], [0, 0]);
});
