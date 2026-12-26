import assert from 'node:assert/strict';
import { test } from 'node:test';
import { artilleryOffer, artilleryRadius } from '../../../src/battle/match/actions.ts';
import { ARTY } from '../../../src/battle/match/consts.ts';
import { duel, field, of, run } from '../../helpers/match-range.ts';

test('artillery lands twelve rounds after six seconds, then cools down or costs points', () => {
  const { sim } = duel('ww2'), p = sim.world.players.get('b')!;
  field(sim, 'b', 'tiger1', 0, 900, 0);
  const call = (x: number, z: number) => { sim.act('b', { type: 'artillery', x, z }); return of(sim.drainEvents(), 'artillery').length; };
  p.sp = 100;
  assert.equal(call(5000, 0), 0);
  assert.equal(call(0, 0), 1);
  assert.equal(of(run(sim, 6), 'explosion').length, 0);
  const booms = of(run(sim, 15), 'explosion');
  assert.equal(booms.length, 12);
  assert.ok(booms.every((e) => Math.hypot(e.pos[0], e.pos[2]) < 60));
  assert.equal(sim.world.craters.length, 12);
  p.sp = 100;
  assert.equal(call(0, 0), 0);
  p.sp = 200;
  assert.equal(call(0, 0), 1);
  assert.equal(p.sp, 50);
});

test('artillery spreads wider the farther the target, over exactly the circle that everybody is shown', () => {
  const from = { x: 0, z: 0 }, at = (m: number) => artilleryRadius(from, 0, m);
  assert.deepEqual([0, 300, 1400, 2500, 5000].map(at), [20, 20, 50, 80, 80]);
  for (let m = 0; m < 3000; m += 50) assert.ok(at(m + 50) >= at(m));
  for (const far of [250, 1400, 3000]) {
    const { sim } = duel('ww2'), v = field(sim, 'b', 'tiger1', 300, 1800, 0), z = v.pos.z - far;
    let widest = 0;
    for (let n = 0; n < 6; n++) {
      sim.world.players.get('b')!.artilleryAt = 0;
      const want = artilleryRadius(v.pos, 300, z);
      sim.act('b', { type: 'artillery', x: 300, z });
      const [told] = of(sim.drainEvents(), 'artillery');
      assert.equal(told.r, want);
      const booms = of(run(sim, 20), 'explosion');
      assert.equal(booms.length, ARTY.rounds);
      for (const b of booms) widest = Math.max(widest, Math.hypot(b.pos[0] - 300, b.pos[2] - z) / told.r);
    }
    assert.ok(widest <= 1.03 && widest > 0.85, `${far} m: the farthest shell at ${widest.toFixed(2)} of the circle`);
  }
});

test('artillery costs exactly what it showed before the click, and shows why it will not fire', () => {
  const { sim } = duel('ww2'), w = sim.world, p = w.players.get('b')!, offer = () => artilleryOffer(w, p);
  assert.match(offer().reason!, /No vehicle/);
  field(sim, 'b', 'tiger1', 0, 900, 0);
  for (const sp of [0, 150, 400]) {
    for (const wait of [0, 20, 300]) {
      p.artilleryAt = 0;
      sim.act('b', { type: 'artillery', x: 0, z: 0 });
      run(sim, wait);
      p.sp = sp;
      sim.drainEvents();
      const shown = offer();
      sim.act('b', { type: 'artillery', x: 0, z: 0 });
      const ev = sim.drainEvents(), fired = of(ev, 'artillery').length;
      assert.equal(fired, shown.can ? 1 : 0, `${sp} SP after ${wait} s: ${shown.reason}`);
      assert.equal(sp - p.sp, shown.can ? shown.cost : 0);
      assert.equal(shown.cost > 0, shown.readyInS > 0);
      if (!shown.can) assert.ok(of(ev, 'notice').some((e) => e.text === shown.reason), shown.reason!);
    }
  }
  w.phase = 'ended';
  assert.match(offer().reason!, /over/);
});
