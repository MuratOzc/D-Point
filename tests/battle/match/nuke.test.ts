import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nukeCarrier, NUKE_KILLS } from '../../../src/content/index.ts';
import { AIRSPAWN, duel, field, inputOf, of, run, vehicleOf } from '../../helpers/match-range.ts';

test('the strike unlocks at exactly ten kills, needs the right aircraft and ends the battle', () => {
  const { sim } = duel('ww2'), p = sim.world.players.get('b')!;
  field(sim, 'b', 'tiger1', 800, 900, 0);
  for (let i = 1; i <= NUKE_KILLS; i++) {
    assert.equal(p.nukeReady, false);
    sim.destroy(field(sim, 'r', 't34_85', 0, 0, 0).id, 'crew', 'b');
    assert.equal(p.kills, i);
  }
  assert.equal(p.nukeReady, true);
  assert.equal(of(sim.drainEvents(), 'nuke').filter((e) => e.stage === 'ready').length, 1);
  sim.act('b', { type: 'bail' });
  run(sim, 5.1);
  assert.match(sim.spawn('b', 'p51d', { ...AIRSPAWN, nuke: true })!, /carries the strike/);
  p.sp = 0;
  assert.equal(sim.spawn('b', nukeCarrier(sim.world, 'blue'), { ...AIRSPAWN, nuke: true }), null);
  const v = vehicleOf(sim, 'b');
  assert.ok(of(sim.drainEvents(), 'nuke').some((e) => e.stage === 'inbound' && e.vehicleId === v.id));
  sim.destroy(field(sim, 'r', 't34_85', 0, 0, 0).id, 'crew', 'b');
  assert.equal(p.nukeReady, false, 'only once per battle');

  const release = () => {
    inputOf(sim, 'b').fireSecondary = true;
    const ev = run(sim, 0.1);
    inputOf(sim, 'b').fireSecondary = false;
    return [...ev, ...run(sim, 0.1)];
  };
  inputOf(sim, 'b').aim.set(0, 0, -1);
  assert.ok(of(release(), 'notice').some((e) => /battle area/.test(e.text)));
  assert.equal(sim.world.shells.size, 0);
  v.pos.set(0, 1500, 200);
  const doomed = field(sim, 'r', 't34_85', 900, -900, 0);
  assert.ok(of(release(), 'nuke').some((e) => e.stage === 'released'));
  const t0 = sim.world.time, ev = run(sim, 45, () => sim.world.phase === 'ended'), fell = sim.world.time - t0;
  assert.ok(fell > 18 && fell < 32, `fell for ${fell.toFixed(1)} s`);
  assert.ok(of(ev, 'nuke').some((e) => e.stage === 'detonated'));
  assert.deepEqual([doomed.alive, doomed.deathCause, v.alive], [false, 'nuke', true]);
  assert.deepEqual([sim.world.winner, sim.world.endReason], ['blue', 'nuke']);
});

test('a bomb already falling lands before tickets or time can end the battle', () => {
  for (const last of ['tickets', 'time'] as const) {
    const { sim } = duel('ww2'), w = sim.world;
    w.players.get('b')!.nukeReady = true;
    assert.equal(sim.spawn('b', nukeCarrier(sim.world, 'blue'), { ...AIRSPAWN, nuke: true }), null);
    vehicleOf(sim, 'b').pos.set(0, 1500, 200);
    inputOf(sim, 'b').fireSecondary = true;
    run(sim, 0.1);
    inputOf(sim, 'b').fireSecondary = false;
    if (last === 'tickets') w.tickets.blue = 0; else w.clock = 0.5;
    run(sim, 5);
    assert.equal(w.phase, 'battle');
    run(sim, 40, () => w.phase === 'ended');
    assert.deepEqual([w.winner, w.endReason], ['blue', 'nuke'], last);
  }
});

test('shooting the carrier down loses the strike', () => {
  const { sim } = duel('modern');
  sim.world.players.get('b')!.nukeReady = true;
  assert.equal(sim.spawn('b', 'b2', { ...AIRSPAWN, nuke: true }), null);
  sim.destroy(vehicleOf(sim, 'b').id, 'breakup');
  assert.ok(of(sim.drainEvents(), 'notice').some((e) => e.to === null && /brought down/.test(e.text)));
  run(sim, 6);
  assert.equal(sim.world.phase, 'battle');
  assert.match(sim.spawn('b', 'b2', { ...AIRSPAWN, nuke: true })!, /already been used/);
});
