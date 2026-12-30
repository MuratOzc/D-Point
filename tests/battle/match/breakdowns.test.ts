import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getDef } from '../../../src/content/index.ts';
import { duel, field, inputOf, of, run, total } from '../../helpers/match-range.ts';

test('firing through a destroyed barrel hurts the crew instead of the enemy', () => {
  const { sim } = duel('ww2'), v = field(sim, 'b', 'tiger1', 0, 0, 0), crew = () => total(v.crew.map((c) => c.hp)), before = crew();
  v.modules[getDef('tiger1').modules.findIndex((m) => m.type === 'barrel')].hp = 0;
  inputOf(sim, 'b').fire = true;
  const ev = run(sim, 0.3);
  assert.ok(crew() < before);
  assert.equal(of(ev, 'shot').length + sim.world.shells.size, 0);
});

test('a broken track takes 8 to 14 s to repair', () => {
  const { sim } = duel('ww2'), v = field(sim, 'b', 't34_85', 300, 300, 0), k = getDef('t34_85').modules.findIndex((m) => m.type === 'track_l');
  v.modules[k].hp = 0;
  sim.act('b', { type: 'repair' });
  const s = v.repair.total;
  assert.ok(v.repair.kind === 'repair' && s >= 8 && s <= 14.01, `${s} s`);
  run(sim, s - 0.5);
  assert.equal(v.modules[k].hp, 0);
  run(sim, 1);
  assert.ok(v.modules[k].hp > 0);
  assert.equal(v.repair.kind, 'none');
});

test('repair stops a moving tank, locks movement while repairing, and toggles off on a second press', () => {
  const { sim } = duel('ww2'), v = field(sim, 'b', 't34_85', 300, 300, 0), k = getDef('t34_85').modules.findIndex((m) => m.type === 'barrel');
  v.modules[k].hp = 0;
  inputOf(sim, 'b').throttle = 1;
  run(sim, 4);
  assert.ok(v.vel.length() > 3.5, `tank is moving before repair (${v.vel.length().toFixed(2)} m/s)`);

  // Pressing repair while moving starts repairing and brakes the tank to a stop.
  sim.act('b', { type: 'repair' });
  assert.equal(v.repair.kind, 'repair');
  inputOf(sim, 'b').throttle = 1;
  inputOf(sim, 'b').steer = 1;
  run(sim, 2.5);
  assert.equal(v.repair.kind, 'repair', 'driving input does not cancel repair');
  assert.ok(v.vel.length() < 0.2, `tank stopped during repair (${v.vel.length().toFixed(2)} m/s)`);

  // Pressing repair again cancels it and unlocks driving.
  inputOf(sim, 'b').steer = 0;
  sim.act('b', { type: 'repair' });
  assert.equal(v.repair.kind, 'none');
  const ev = run(sim, 3);
  assert.ok(of(ev, 'notice').some((n) => n.text === 'Repair interrupted'));
  assert.ok(v.vel.length() > 2, `tank drives again after cancelling repair (${v.vel.length().toFixed(2)} m/s)`);

  // A fire still interrupts repair automatically.
  sim.act('b', { type: 'repair' });
  assert.equal(v.repair.kind, 'repair');
  v.fire = 1;
  run(sim, 0.2);
  assert.equal(v.repair.kind, 'none');
});
