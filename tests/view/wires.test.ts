import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Quaternion, Vector3 } from 'three';
import type { MapProp } from '../../src/world/types.ts';
import '../../src/view/env/props/registry.ts';
import { WIRE_POINTS } from '../../src/view/env/props/clutter.ts';
import { Wires } from '../../src/view/env/props/wires.ts';
import type { GameMap } from '../../src/world/map.ts';

const DT = 1 / 60, HALF_M = 4, SEG = 12, SIDES = 3;
const pole = (id: number, z: number): MapProp => ({ id, kind: 'pole', x: 0, y: 0, z, yaw: 0, scale: 1, half: [0.15, HALF_M, 0.15], crushT: 3, hp: 0.2, solid: true, variant: 0 });

test('lines stay on a falling pole, come down with it and never jump', () => {
  const poles = [pole(0, -45), pole(1, 0), pole(2, 45)], w = new Wires(poles, { height: () => 0 } as unknown as GameMap, { points: WIRE_POINTS, half: HALF_M, span: 62 });
  const pos = w.mesh.geometry.getAttribute('position'), strands = WIRE_POINTS.length, spans = pos.count / ((SEG + 1) * SIDES * strands), fallen = new Quaternion(), axis = new Vector3(0, 0, -1), hang = new Vector3();
  assert.equal(spans, 2);
  const heights = () => Array.from({ length: pos.count }, (_, i) => pos.getY(i));
  const before = heights(), middle = before.reduce((a, y) => a + y, 0) / before.length;
  w.update(DT, () => null);
  assert.deepEqual(heights(), before, 'standing lines cost nothing');
  w.cut(1);
  let angle = 0.02, rate = 0, last = Float32Array.from(pos.array), worst = 0, held = 0, first = 0;
  for (let t = 0; t < 12; t += DT) {
    rate += DT * ((13 / (2 * HALF_M)) * Math.sin(angle) + 0.15);
    angle = Math.min(Math.PI / 2, angle + rate * DT);
    fallen.setFromAxisAngle(axis, angle);
    w.update(DT, (id) => (id === 1 ? fallen : null));
    for (let i = 0; i < pos.count; i++) {
      worst = Math.max(worst, Math.hypot(pos.getX(i) - last[i * 3], pos.getY(i) - last[i * 3 + 1], pos.getZ(i) - last[i * 3 + 2]));
      assert.ok(pos.getY(i) > 0 && Number.isFinite(pos.getY(i)), `a line is under the ground at ${t.toFixed(2)} s`);
    }
    last = Float32Array.from(pos.array);
    if (t < DT / 2) first = heights().reduce((a, y) => a + y, 0) / before.length;
    if (angle < 1) for (const p of WIRE_POINTS) {
      hang.set(...p).applyQuaternion(fallen);
      let near = Infinity;
      for (let i = 0; i < pos.count; i++) near = Math.min(near, Math.hypot(pos.getX(i) - hang.x, pos.getY(i) - hang.y, pos.getZ(i) - hang.z));
      if (near < 0.02) held++;
      else assert.fail(`a line has left the falling pole at ${t.toFixed(2)} s, ${near.toFixed(2)} m away`);
    }
  }
  const end = heights(), low = end.reduce((a, y) => a + y, 0) / end.length;
  assert.ok(held > 20, `followed only ${held} times`);
  assert.ok(first > middle - 0.05, `the first frame drops the lines by ${(middle - first).toFixed(2)} m`);
  assert.ok(worst < 0.45, `a line jumps ${worst.toFixed(2)} m in one frame`);
  assert.ok(low < middle - 1.5, `lines hang at ${low.toFixed(1)} m, ${middle.toFixed(1)} m before`);
  w.update(DT, () => null);
  assert.deepEqual(heights(), end, 'at rest again');
});
