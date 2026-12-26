import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { DEG } from '../../../src/core/math.ts';
import type { BattleMap, MapProp } from '../../../src/world/types.ts';
import { readyFlaps } from '../../../src/battle/air/flaps.ts';
import { makeVehicle, noseOf, testMap } from '../../helpers/dynamics.ts';
import { DEFS, RATES, fly, safe, input, within, glide } from '../../helpers/flight.ts';

test('takes off, lands on its wheels and stops', () => {
  const map = testMap({ surface: 'road' });
  for (const hz of RATES) for (const d of DEFS) {
    const v = makeVehicle(d, { y: d.gearHeight }), i = input(0);
    v.gearDown = true;
    v.throttle = 0;
    Object.assign(v, readyFlaps(d));
    fly(v, d, i, 5, (r) => { assert.ok(!r.crashed && r.landed); }, { hz, map });
    assert.ok(Math.hypot(v.pos.x, v.pos.z) < 0.5, `${d.id} rolls away while parked`);
    i.throttle = 1.1;
    i.aim.set(0, Math.sin(10 * DEG), Math.cos(10 * DEG));
    let run = 0;
    const up = fly(v, d, i, 90, (r) => { safe(d)(r); if (!run && !v.grounded) run = v.pos.z; if (v.pos.y > 25) v.gearDown = false; return v.pos.y > 150; }, { hz, map });
    assert.ok(up < 90, `${d.id} does not climb away`);
    within(run, 150, d.cls === 'bomber' ? 1700 : 700, `${d.id} take-off run`);

    const w = makeVehicle(d, { y: 105, speed: d.stallMs * 1.35 }), j = input(0.3);
    w.gearDown = true;
    w.throttle = 0.3;
    let sink = 0, from = 0;
    const down = fly(w, d, j, 150, (r) => { glide(w, j, d, w.pos.y - d.gearHeight, true); safe(d)(r); if (r.touchdown) { sink = Math.max(sink, r.touchdown); from ||= w.pos.z; } return r.landed; }, { hz, map });
    assert.ok(down < 150 && sink < 3, `${d.id} lands at ${sink.toFixed(1)} m/s`);
    within(w.pos.z - from, 150, 1400, `${d.id} landing roll`);
  }
});

test('a gentle belly landing slides to a stop, anything else on the ground is a crash', () => {
  for (const hz of RATES) for (const d of DEFS) {
    const flat = testMap(), v = makeVehicle(d, { y: 40, speed: d.stallMs * 1.3 }), i = input(0.2);
    v.throttle = 0.2;
    const stop = fly(v, d, i, 120, (r) => { glide(v, i, d, v.pos.y, false); assert.ok(!r.crashed, `${d.id} crashes on a gentle belly landing`); return r.landed; }, { hz, map: flat });
    assert.ok(stop < 120);
    i.throttle = 1.1;
    i.aim.set(0, 0.3, 1).normalize();
    fly(v, d, i, 15, () => {}, { hz, map: flat });
    assert.ok(v.vel.length() < 3, `${d.id} takes off again without wheels`);

    const hit = (map: BattleMap, o: { y: number; pitch: number; speed: number; gear?: boolean }) => {
      const w = makeVehicle(d, { y: o.y, speed: o.speed }), j = input(1);
      w.gearDown = !!o.gear;
      w.quat.setFromAxisAngle(new Vector3(1, 0, 0), -o.pitch);
      w.vel.set(0, Math.sin(o.pitch), Math.cos(o.pitch)).multiplyScalar(o.speed);
      j.aim.copy(noseOf(w));
      return fly(w, d, j, 30, (r) => r.crashed, { hz, map });
    };
    assert.ok(hit(flat, { y: 60, pitch: -0.5, speed: d.cornerMs }) < 30, `${d.id} survives a dive into the ground`);
    assert.ok(hit(testMap({ height: (_x, z) => Math.max(0, z - 200) * 0.6 }), { y: 20, pitch: 0, speed: d.cornerMs }) < 30, `${d.id} survives a hillside`);
    assert.ok(hit(testMap({ water: 0, height: () => -8, surface: 'water' }), { y: 30, pitch: -0.08, speed: d.stallMs * 1.4, gear: true }) < 30, `${d.id} lands on water`);
  }
});

test('buildings and trees are deadly until they are destroyed', () => {
  const house: MapProp = { id: 7, kind: 'house', x: 0, y: 0, z: 400, yaw: 0.3, scale: 1, half: [12, 15, 1.5], crushT: Infinity, hp: 50, solid: true, variant: 0 };
  for (const hz of RATES) for (const d of DEFS) {
    const map = testMap({ props: [house] });
    const pass = (destroyed: Set<number>): number => { const v = makeVehicle(d, { y: 18, speed: d.cornerMs * 1.3 }); return fly(v, d, input(1), 6, (r) => r.crashed, { hz, map, destroyed }); };
    assert.ok(pass(new Set()) < 6, `${d.id} flies through a house at ${hz} Hz`);
    assert.equal(pass(new Set([7])), Infinity);
  }
});
