import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import type { ShellState, WorldState } from '../../../src/core/types/state.ts';
import { TICK } from '../../../src/battle/match/consts.ts';
import { Smoother } from '../../../src/battle/match/smoother.ts';

test('a shell drawn between two ticks has flown only as far as it is drawn from the muzzle', () => {
  const vel = new Vector3(0, 300, 1100), speed = vel.length(), smoother = new Smoother();
  for (const age of [TICK / 3, TICK, TICK * 5]) for (const k of [0, 0.25, 0.9]) {
    const s = { pos: vel.clone().multiplyScalar(age), vel, age, dist: speed * age } as ShellState, w = { vehicles: new Map(), shells: new Map([[1, s]]) } as unknown as WorldState;
    smoother.blend(w, k);
    assert.ok(Math.abs(s.dist - s.pos.length()) < 1e-6, `aged ${age}, ${k} of a tick: ${s.dist} m flown, ${s.pos.length()} m from the muzzle`);
    smoother.restore();
    assert.equal(s.dist, speed * age);
  }
});
