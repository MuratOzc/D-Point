import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { artilleryOffer, artilleryRadius } from '../../../src/battle/match/actions.ts';
import { explode } from '../../../src/battle/match/blast.ts';
import { ARTY, ARTY_SHELL } from '../../../src/battle/match/consts.ts';
import { blameOf } from '../../../src/battle/match/core.ts';
import { launch } from '../../../src/battle/match/shells.ts';
import { Duels } from '../../../server/stats/duels.ts';
import { Feeds } from '../../../src/play/hud/feeds.ts';
import { core, duel, field, of, run } from '../../helpers/match-range.ts';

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

test('artillery hits everyone including teammates and the caller, without awarding kills, rewards or duels for teamkills', () => {
  const { sim, map } = duel('ww2'), w = sim.world;
  sim.addPlayer('b2', 'Mate', false, 'blue');
  sim.addPlayer('b3', 'Safe', false, 'blue');
  const caller = field(sim, 'b', 'tiger1', 0, 900, 0), mate = field(sim, 'b2', 'nkl26', 3.5, 0, 0), safe = field(sim, 'b3', 'nkl26', 0, 0, 5.5), foe = field(sim, 'r', 'nkl26', -3.5, 0, 0);
  safe.invulnerableUntil = w.time + 20;
  const p = w.players.get('b')!, startSp = p.sp, startScore = p.score;
  const c = core(sim), duels = new Duels(), feeds = new Feeds();
  const session = { world: w, map, localPlayerId: 'b' } as never;

  const y = map.height(0, 0);
  launch(c, { shell: ARTY_SHELL, by: blameOf(caller, 'Artillery'), pos: new Vector3(0, y + 60, 0), vel: new Vector3(0, -250, 0), advance: 0 });
  const ev = run(sim, 1);
  duels.see(w, ev);
  for (const e of ev) feeds.onEvent(e, session);

  assert.equal(mate.alive, false, 'teammate dies to friendly artillery splash');
  assert.equal(foe.alive, false, 'enemy dies to artillery splash');
  assert.equal(safe.alive, true, 'spawn-protected teammate stays alive');
  const kills = of(ev, 'kill'), tk = kills.find((k) => k.victimId === mate.id)!, ek = kills.find((k) => k.victimId === foe.id)!;
  assert.deepEqual([tk.killerId, tk.killerTeam, tk.victimTeam, tk.weapon], [caller.id, 'blue', 'blue', 'Artillery']);
  assert.equal(ek.killerId, caller.id);
  assert.equal(p.kills, 1, 'only the enemy counts as a kill');
  assert.ok(p.sp > startSp && p.score > startScore);
  assert.equal(of(ev, 'reward').filter((r) => r.to === 'b' && r.label === 'Target destroyed').length, 1);
  assert.ok(duels.list.some((d) => d[0] === 'tiger1' && d[2] === 'nkl26' && d[4] === 1));
  assert.ok(duels.list.some((d) => d[0] === null && d[2] === 'nkl26' && d[4] === 1));
  assert.equal(feeds.kills.find((k) => k.victim.name === 'Mate')?.killer?.name, 'Blue');

  // Direct hit on a teammate (even a heavily armoured Tiger) and on oneself also deals damage.
  const mateDirect = field(sim, 'b2', 'm18', 60, 60, 0);
  launch(c, { shell: ARTY_SHELL, by: blameOf(caller, 'Artillery'), pos: new Vector3(60, map.height(60, 60) + 60, 60), vel: new Vector3(0, -250, 0), advance: 0 });
  run(sim, 1);
  assert.equal(mateDirect.alive, false, 'teammate dies to direct-hit friendly artillery');

  const self = field(sim, 'b2', 'm18', 100, 100, 0);
  launch(c, { shell: ARTY_SHELL, by: blameOf(self, 'Artillery'), pos: new Vector3(100, map.height(100, 100) + 60, 100), vel: new Vector3(0, -250, 0), advance: 0 });
  run(sim, 1);
  assert.equal(self.alive, false, 'caller dies to own direct-hit artillery');

  // Non-artillery explosions still spare teammates.
  const mate2 = field(sim, 'b2', 'm18', -100, 0, 0);
  mate2.invulnerableUntil = 0;
  explode(c, new Vector3(-100, map.height(-100, 0) + 0.5, 0), { tntKg: 5, surface: 'dirt', by: blameOf(caller, 'Falling wreck'), shell: null, skip: -1, dist: 0 });
  assert.equal(mate2.alive, true, 'non-artillery blast still spares teammates');
});

test('friendly-fire artillery does not trigger enemy hitmarker or praise for the caller', () => {
  const { sim, map } = duel('ww2'), w = sim.world;
  sim.addPlayer('b2', 'Mate', false, 'blue');
  const caller = field(sim, 'b', 'tiger1', 0, 900, 0), mate = field(sim, 'b2', 'm18', 0, 0, 0);
  const c = core(sim), feeds = new Feeds(), session = { world: w, map, localPlayerId: 'b' } as never;
  launch(c, { shell: ARTY_SHELL, by: blameOf(caller, 'Artillery'), pos: new Vector3(0, map.height(0, 0) + 60, 0), vel: new Vector3(0, -250, 0), advance: 0 });
  const ev = run(sim, 1);
  for (const e of ev) feeds.onEvent(e, session);
  assert.equal(mate.alive, false);
  assert.equal(feeds.struck, null);
  assert.equal(feeds.praise.tick(feeds.clock), null);
});
