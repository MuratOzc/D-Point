import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { getDef } from '../../../src/content/index.ts';
import { launch } from '../../../src/battle/match/shells.ts';
import { aimAt, core, duel, field, inputOf, make, of, run, vehicleOf } from '../../helpers/match-range.ts';

test('a hit on a protected vehicle says so', () => {
  const { sim } = duel('ww2'), a = field(sim, 'b', 'tiger1', 0, 0, 0), t = field(sim, 'r', 'm18', 0, 100, Math.PI / 2);
  t.invulnerableUntil = 99;
  launch(core(sim), { shell: getDef('tiger1').weapons[0].ammo[0].shell, by: { playerId: 'b', vehicleId: a.id, name: 'Blue', team: 'blue', defId: a.defId, weapon: 'x' }, pos: new Vector3(0, 1, 10), vel: new Vector3(0, 0, 770), advance: 0 });
  const hit = of(run(sim, 0.4), 'hit')[0].report;
  assert.equal(hit.spawnProtected, true);
  assert.ok(t.alive && hit.outcome !== 'pen' && hit.outcome !== 'kill');
});

test('a kill is reported, credited, paid for and costs tickets', () => {
  const { sim } = duel('ww2'), a = field(sim, 'b', 'panther_g', 0, 300, Math.PI), b = field(sim, 'r', 't34_85', 0, 0, Math.PI / 2);
  const p = sim.world.players.get('b')!, tickets = sim.world.tickets.red, sp = p.sp;
  inputOf(sim, 'b').fire = true;
  const ev = run(sim, 60, () => { aimAt(sim, a, new Vector3(0, 1.1, 0), 0.002); return !b.alive; });
  assert.ok(of(ev, 'hit').length > 0 && of(ev, 'armorHit').length > 0);
  const kill = of(ev, 'kill')[0];
  assert.deepEqual([kill.killerName, kill.victimName, p.kills], ['Blue', 'Red', 1]);
  assert.ok(sim.world.tickets.red < tickets && p.sp > sp + 80);
  assert.ok(of(ev, 'reward').some((r) => r.to === 'b' && r.label === 'Target destroyed'));
});

test('bailing out credits the last damager within 30 s, with an assist for the other', () => {
  const { sim } = make('ww2');
  for (const [id, team] of [['b', 'blue'], ['b2', 'blue'], ['r', 'red']] as const) sim.addPlayer(id, id, false, team);
  field(sim, 'b', 'tiger1', 400, 600, 0);
  field(sim, 'b2', 'tiger1', 430, 600, 0);
  const hurt = (id: string, amount: number) => {
    const rt = core(sim).vehs.get(vehicleOf(sim, 'r').id)!, v = vehicleOf(sim, id);
    const e = { by: { playerId: id, vehicleId: v.id, name: id, team: v.team, defId: v.defId, weapon: 'x' }, amount, at: sim.world.time };
    rt.damage.set(id, e);
    rt.lastHitBy = e;
  };
  field(sim, 'r', 't34_85', 0, 600, 0);
  hurt('b', 0.6);
  run(sim, 2);
  hurt('b2', 0.4);
  sim.act('r', { type: 'bail' });
  let k = of(sim.drainEvents(), 'kill')[0];
  assert.deepEqual([k.killerName, k.assist, k.cause], ['b2', 'b', 'bailout']);
  assert.equal(sim.world.players.get('b')!.assists, 1);
  field(sim, 'r', 't34_85', 0, 600, 0);
  hurt('b', 0.6);
  run(sim, 31);
  sim.act('r', { type: 'bail' });
  k = of(sim.drainEvents(), 'kill')[0];
  assert.deepEqual([k.killerName, k.assist], [null, null]);
});
