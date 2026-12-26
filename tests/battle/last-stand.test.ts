import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { BattleLog } from '../../server/stats/battle.ts';
import type { Team } from '../../src/core/types/ids.ts';
import type { WorldState } from '../../src/core/types/state.ts';
import { nukeCarrier } from '../../src/content/index.ts';
import { verdictOf } from '../../src/play/verdict.ts';
import { explode } from '../../src/battle/match/blast.ts';
import { LAST_S, NUKE, RESTART_S, armed, lastStand } from '../../src/battle/match/consts.ts';
import { AIRSPAWN, GROUND, aimAt, core, duel, field, inputOf, of, run, vehicleOf } from '../helpers/match-range.ts';

const books = (w: WorldState) => JSON.stringify([w.winner, w.endReason, w.tickets, w.zones.map((z) => [z.control, z.owner]),
  [...w.players.values()].map((p) => [p.id, p.sp, p.score, p.kills, p.airKills, p.assists, p.deaths, p.captures, p.sorties, p.nukeReady, p.nukeUsed])]);

for (const how of ['tickets', 'time'] as const) test(`decided by ${how}: six more seconds of shots, hits and wrecks, and the books stay shut`, () => {
  const { sim } = duel('ww2'), w = sim.world, log = new BattleLog(), seats = [{ id: 'b', cid: 1 }, { id: 'r', cid: 2 }];
  const v = field(sim, 'b', 'tiger1', 0, 0, 0), foe = field(sim, 'r', 't34_85', 0, 150, Math.PI / 2);
  const kept = () => { const n = log.note(1, w, seats); return JSON.stringify([n.secs, n.winner, n.end, n.men.map((m) => ({ ...m, driving: null }))]); };
  log.note(1, w, seats);
  run(sim, 1);
  if (how === 'tickets') w.tickets.red = 0; else { w.tickets.blue = 400; w.tickets.red = 300; w.clock = 0; }
  const ev = run(sim, 0.05), was = books(w), told = kept();
  assert.equal(of(ev, 'phase').length, 1);
  assert.deepEqual([w.phase, w.winner, w.endReason], ['ended', 'blue', how]);
  assert.ok(Math.abs(w.clock - LAST_S - RESTART_S) < 0.1 && lastStand(w));

  aimAt(sim, v, foe.pos, 1.2);
  inputOf(sim, 'b').fire = true;
  const shots = run(sim, 4, () => !foe.alive);
  assert.ok(of(shots, 'shot').some((e) => e.vehicleId === v.id) && of(shots, 'hit').some((e) => e.report.victimId === foe.id), 'fires and hits');
  if (foe.alive) sim.destroy(foe.id, 'ammo', 'b');
  sim.act('b', { type: 'artillery', x: 0, z: 150 });
  assert.match(sim.spawn('r', 't34_85', GROUND)!, /over/);
  w.players.get('r')!.respawnAt = 0;
  const rest = run(sim, 10, () => !lastStand(w));
  assert.ok(!foe.alive && of([...shots, ...rest], 'reward').length === 0 && of([...shots, ...rest], 'artillery').length === 0);
  assert.equal(of([...shots, ...rest], 'phase').length, 0);
  assert.equal(books(w), was);
  assert.equal(kept(), told);

  assert.ok(w.phase === 'ended' && !armed(w) && Math.abs(w.clock - RESTART_S) < 0.05);
  assert.equal(of(run(sim, 5), 'shot').length, 0, 'the guns are silent behind the results');
});

test('blasts hurt until the results and not behind them; the winner stays the winner', () => {
  const { sim } = duel('ww2'), w = sim.world, v = field(sim, 'b', 'm18', 0, 0, 0), by = { playerId: 'r', vehicleId: -1, name: 'Red', team: 'red', defId: 't34_85', weapon: 'Charge' } as const;
  const hurt = () => { explode(core(sim), new Vector3(3, 0.5, 0), { tntKg: 6, surface: 'grass', by, shell: null, skip: -1, dist: 0 }); return of(sim.drainEvents(), 'hit').length > 0; };
  w.tickets.red = 0;
  run(sim, 1);
  assert.ok(hurt());
  if (v.alive) sim.destroy(v.id, 'crew', 'r');
  w.tickets.blue = 0;
  run(sim, 1);
  assert.equal(w.winner, 'blue');
  let over = 0;
  sim.onOver = () => { over++; };
  run(sim, LAST_S + RESTART_S - 2.2);
  assert.equal(over, 0);
  assert.equal(hurt(), false);
  run(sim, 0.5);
  assert.equal(over, 1, 'six seconds later than the results alone would take');
});

test('a carrier cannot drop its bomb into a decided battle, and the bomb itself has no last stand', () => {
  for (const decided of [true, false]) {
    const { sim } = duel('ww2'), w = sim.world;
    w.players.get('b')!.nukeReady = true;
    assert.equal(sim.spawn('b', nukeCarrier(sim.world, 'blue'), { ...AIRSPAWN, nuke: true }), null);
    vehicleOf(sim, 'b').pos.set(0, 1500, 200);
    if (decided) { w.tickets.blue = 0; run(sim, 0.1); }
    Object.assign(inputOf(sim, 'b'), { fire: true, fireSecondary: true });
    const ev = run(sim, 0.3);
    assert.equal(of(ev, 'nuke').some((e) => e.stage === 'released'), !decided);
    if (decided) { run(sim, 3); assert.equal(w.winner, 'red'); continue; }
    run(sim, 45, () => w.phase === 'ended');
    assert.ok(w.endReason === 'nuke' && !lastStand(w) && !armed(w) && w.clock > NUKE.viewS + RESTART_S - 0.1);
  }
});

test('the words of the sign and of the results', () => {
  const say = (winner: Team | null, endReason: WorldState['endReason'], team: Team) => { const v = verdictOf({ winner, endReason }, team); return `${v.title}. ${v.side}. ${v.why}`; };
  assert.equal(say('blue', 'tickets', 'blue'), 'Victory. Blue wins. Red ran out of tickets.');
  assert.equal(say('blue', 'tickets', 'red'), 'Defeat. Blue wins. Red ran out of tickets.');
  assert.equal(say('red', 'time', 'blue'), 'Defeat. Red wins. Time ran out with Red ahead.');
  assert.equal(say(null, 'time', 'blue'), 'Draw. Nobody wins. Time ran out with the teams level.');
  assert.equal(say(null, 'tickets', 'red'), 'Draw. Nobody wins. Both teams ran out of tickets.');
  assert.equal(say('red', 'nuke', 'red'), 'Victory. Red wins. Red dropped the bomb.');
});
