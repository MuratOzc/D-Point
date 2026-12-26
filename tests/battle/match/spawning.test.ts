import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { getDef } from '../../../src/content/index.ts';
import { spawnCost } from '../../../src/battle/match/index.ts';
import { launch } from '../../../src/battle/match/shells.ts';
import { AIRSPAWN, GROUND, core, duel, field, inputOf, make, of, run, vehicleOf } from '../../helpers/match-range.ts';

test('teams are balanced as players join', () => {
  const { sim } = make('ww2');
  for (let i = 0; i < 20; i++) sim.addPlayer(`p${i}`, `P${i}`, true);
  assert.equal([...sim.world.players.values()].filter((p) => p.team === 'blue').length, 10);
});

test('spawn rejections are readable', () => {
  const { sim } = duel('ww2'), p = sim.world.players.get('b')!;
  assert.match(sim.spawn('b', 'm1a2', GROUND)!, /does not serve/);
  assert.match(sim.spawn('b', 'tiger1', AIRSPAWN)!, /ground spawn/);
  assert.match(sim.spawn('b', 'p51d', GROUND)!, /airspawn/);
  assert.match(sim.spawn('b', 'b29', { ...AIRSPAWN, nuke: true })!, /unlocks at 10/);
  p.sp = 10;
  assert.match(sim.spawn('b', 'tiger1', GROUND)!, /Not enough spawn points/);
  p.sp = 450;
  assert.match(sim.spawn('b', 't34_85', { point: 7 })!, /ground spawn/);
  assert.equal(sim.spawn('b', 't34_85', GROUND), null);
  assert.equal(p.sp, 450 - getDef('t34_85').cost);
  assert.match(sim.spawn('b', 't34_85', GROUND)!, /already in the field/);
  sim.act('b', { type: 'bail' });
  assert.match(sim.spawn('b', 't34_85', GROUND)!, /Redeploying in 5 s/);
  assert.ok(spawnCost(getDef('p51d'), { point: 'runway', stores: 'guns' }, p) < getDef('p51d').cost);
});

test('twenty vehicles fan out from one spawn point without touching', () => {
  const { sim, map } = make('ww2');
  map.add('house', 10, 1300, [6, 4, 6], 5);
  for (let i = 0; i < 20; i++) {
    sim.addPlayer(`p${i}`, `P${i}`, true, 'blue');
    assert.equal(sim.spawn(`p${i}`, 't34_85', GROUND), null);
  }
  const vs = [...sim.world.vehicles.values()];
  for (const a of vs) {
    assert.ok(Math.hypot(a.pos.x - 10, a.pos.z - 1300) > 9, 'clear of the house');
    for (const b of vs) if (a !== b) assert.ok(a.pos.distanceTo(b.pos) > 6.5);
  }
});

test('enemies beside a spawn point do not close it, and cannot hurt who arrives there', () => {
  const { sim, map } = duel('ww2'), s = map.spawns.blue.ground[1], foe = field(sim, 'r', 'tiger1', s.x, s.z - 60, 0);
  assert.equal(sim.spawn('b', 't34_85', GROUND), null);
  const v = vehicleOf(sim, 'b');
  assert.ok(v.pos.distanceTo(foe.pos) < 120);
  launch(core(sim), { shell: getDef('tiger1').weapons[0].ammo[0].shell, by: { playerId: 'r', vehicleId: foe.id, name: 'Red', team: 'red', defId: foe.defId, weapon: 'x' }, pos: v.pos.clone().add(new Vector3(0, 1, -20)), vel: new Vector3(0, 0, 770), advance: 0 });
  assert.equal(of(run(sim, 0.3), 'hit')[0].report.spawnProtected, true);
  assert.ok(v.alive && v.modules.every((m) => m.hp === m.max));
});

test('spawn protection holds until the first shot', () => {
  const { sim } = duel('ww2');
  assert.equal(sim.spawn('b', 't34_85', GROUND), null);
  const v = vehicleOf(sim, 'b');
  assert.equal(v.invulnerableUntil, 10);
  inputOf(sim, 'b').fire = true;
  run(sim, 0.1);
  assert.ok(v.invulnerableUntil <= sim.world.time);
});
