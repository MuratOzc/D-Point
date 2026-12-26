import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Contacts } from '../../src/sound/contacts.ts';
import type { GroundDef } from '../../src/core/types/vehicles.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { getDef } from '../../src/content/index.ts';
import { hooksOf } from '../../src/battle/ground/tow.ts';
import { run } from '../helpers/match-range.ts';
import { stage, hull } from '../helpers/sound.ts';

test('hulls that meet are heard by weight and speed, a pushed wreck grinds', () => {
  const run = (speed: number, other: Partial<VehicleState>) => {
    const a = hull(1, 'tiger1', -7.4, speed), b = hull(2, 'tiger1', 0, 0, other), c = new Contacts(), g = stage({ own: a });
    g.s.world.vehicles.set(2, b);
    const gap = (getDef('tiger1') as GroundDef).dims[2];
    for (let t = 0; t < 2; t += 1 / 60) {
      g.s.now = t;
      a.pos.z += a.vel.z / 60;
      b.pos.z += b.vel.z / 60;
      if (b.pos.z - a.pos.z < gap) { a.vel.z = b.vel.z = speed * 0.4; }
      c.update(g.s);
      g.s.travel.flush(t);
    }
    return g;
  };
  assert.deepEqual(new Set(run(8, {}).names()), new Set(['ram_heavy']));
  assert.equal(run(8, {}).played.length, 1);
  assert.deepEqual(run(1.2, {}).names(), ['ram_light']);
  assert.ok(run(3, { alive: false }).loops.includes('push_loop'));
});
test('tanks that pass each other without touching make no crash', () => {
  const a = hull(1, 'tiger1', -20, 10), b = hull(2, 'tiger1', 20, -10), c = new Contacts(), g = stage({ own: a });
  b.pos.x = 5;
  g.s.world.vehicles.set(2, b);
  for (let t = 0; t < 4; t += 1 / 60) { g.s.now = t; a.pos.z += a.vel.z / 60; b.pos.z += b.vel.z / 60; c.update(g.s); g.s.travel.flush(t); }
  assert.deepEqual([g.names(), g.loops], [[], []]);
});
test('the cable is heard going on, tightening, straining and snapping', () => {
  const def = getDef('tiger1') as GroundDef, { front, rear } = hooksOf(def), a = hull(1, 'tiger1', 20, 0), b = hull(2, 'tiger1', 20 + rear[2] - front[2] - 5), c = new Contacts(), g = stage({ own: a });
  g.s.world.vehicles.set(2, b);
  let t = 0;
  const step = (n: number, pull = 0) => { for (let i = 0; i < n; i++) { g.s.now = t += 1 / 60; a.pos.z += pull / 60; a.vel.z = pull; c.update(g.s); g.s.travel.flush(t + 1); } };
  step(5);
  assert.deepEqual(g.names(), []);
  a.tow = { otherId: 2, mine: rear, theirs: front, lengthM: 5.2 };
  step(5);
  assert.deepEqual(g.names(), ['tow_hook']);
  step(80, 1);
  assert.deepEqual(g.names(), ['tow_hook', 'tow_tight']);
  assert.ok(g.loops.includes('tow_strain'));
  a.tow = null;
  step(2);
  assert.deepEqual(g.names(), ['tow_hook', 'tow_tight', 'tow_snap']);
});
test('a wreck flung by a blast slides and comes down once', () => {
  const v = hull(1, 'tiger1', 20, 0, { alive: false }), c = new Contacts(), g = stage();
  g.s.world.vehicles.set(1, v);
  v.vel.set(2, 3, 0);
  for (let t = 0; t < 2; t += 1 / 60) {
    const falls = t < 0.6;
    v.grounded = !falls;
    v.vel.y = falls ? 3 - 9.81 * t : 0;
    if (!falls) v.vel.x = Math.max(0, v.vel.x - 0.05);
    g.s.now = t;
    c.update(g.s);
    g.s.travel.flush(t);
  }
  assert.deepEqual(g.names(), ['heavy_fall']);
  assert.ok(g.loops.includes('push_loop'));
});
