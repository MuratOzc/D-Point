import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AirDef } from '../../../src/core/types/vehicles.ts';
import { AIR_IDS, GROUND_IDS, getDef } from '../../../src/content/index.ts';
import { cheapestGround, spawnCost } from '../../../src/battle/match/index.ts';
import { SP } from '../../../src/battle/match/consts.ts';
import { GROUND, duel, field, make, run, vehicleOf, total } from '../../helpers/match-range.ts';

test('a broke player can always field the cheapest tank within 20 s of dying', () => {
  for (const era of ['ww2', 'modern'] as const) {
    const { sim } = duel(era), p = sim.world.players.get('b')!, id = GROUND_IDS[era].find((g) => getDef(g).cost === cheapestGround(sim.world, 'blue'))!;
    for (let life = 0; life < 4; life++) {
      const v = field(sim, 'b', id, 0, 1300, 0);
      p.sp = 0;
      sim.destroy(v.id, 'crew');
      const died = sim.world.time;
      run(sim, 25, () => sim.spawn('b', id, GROUND) === null);
      assert.ok(vehicleOf(sim, 'b').alive && sim.world.time - died <= 20, `${era} waited ${sim.world.time - died}`);
      sim.act('b', { type: 'bail' });
    }
  }
});

test('starting points and waiting buy tanks only', () => {
  for (const era of ['ww2', 'modern'] as const) {
    const dearest = Math.max(...GROUND_IDS[era].map((id) => getDef(id).cost));
    const cheapest = Math.min(...AIR_IDS[era].map((id) => spawnCost(getDef(id))));
    assert.ok(SP.start >= dearest && SP.idleCap >= dearest, `${era} start ${SP.start} pays the dearest tank ${dearest}`);
    assert.ok(cheapest > Math.max(SP.start, SP.idleCap) + 100, `${era} cheapest aircraft ${cheapest}`);
    const { sim } = make(era, { durationS: 4000 }), p = sim.addPlayer('b', 'Blue', false, 'blue');
    run(sim, 1500);
    assert.equal(p.sp, SP.start);
    p.sp = 0;
    run(sim, 1500);
    assert.equal(Math.round(p.sp), SP.idleCap);
  }
});

test('a fighter costs about two good kills, or a site and a kill; a bomber much more', () => {
  for (const [era, tank, mate, fighter, bomber] of [['ww2', 't34_85', 'panther_g', 'p51d', 'b29'], ['modern', 't90m', 'm1a2', 'f16c', 'b2']] as const) {
    const earn = (kills: number, sites: number) => {
      const { sim } = duel(era), p = sim.world.players.get('b')!, own = sim.spawn('b', tank, GROUND);
      assert.equal(own, null);
      for (let k = 0; k < kills; k++) { const foe = field(sim, 'r', mate, 700, 900, 0); sim.destroy(foe.id, 'crew', 'b'); }
      for (let k = 0; k < sites; k++) {
        const z = sim.world.zones[k];
        vehicleOf(sim, 'b').pos.set(z.x, 0, z.z);
        z.owner = 'red';
        z.control = -1;
        run(sim, 31);
        assert.equal(z.owner, 'blue');
      }
      return p.sp;
    };
    const price = spawnCost(getDef(fighter)), big = spawnCost(getDef(bomber));
    const [one, two, both, four] = [earn(1, 0), earn(2, 0), earn(1, 1), earn(4, 0)];
    assert.ok(one < price && four > price && four < big, `${era}: 1 kill ${one}, 4 kills ${four}, fighter ${price}, bomber ${big}`);
    assert.ok(two > price * 0.75 && both > price * 0.75, `${era}: 2 kills ${two}, site and kill ${both}, fighter ${price}`);
  }
});

test('an aircraft costs the same with any load, from any start and on every flight', () => {
  const { sim } = duel('ww2'), p = sim.world.players.get('b')!, def = getDef('p51d') as AirDef;
  for (const point of ['air', 'runway'] as const) for (const stores of ['guns', 'full'] as const) {
    p.sp = def.cost - 1;
    p.respawnAt = 0;
    assert.match(sim.spawn('b', 'p51d', { point, stores })!, new RegExp(`${def.cost} needed`));
    p.sp = def.cost;
    assert.equal(sim.spawn('b', 'p51d', { point, stores }), null);
    assert.equal(p.sp, 0);
    const v = vehicleOf(sim, 'b'), full = stores === 'full';
    assert.deepEqual(def.weapons.map((w, i) => [w.kind, total(v.weapons[i].ammo) > 0]), [['mg', true], ['bombs', full], ['rockets', full]]);
    sim.act('b', { type: 'bail' });
  }
  p.sp = 3000;
  p.respawnAt = 0;
  assert.match(sim.spawn('b', 'b29', { point: 'air', stores: 'guns' })!, /without its bombs/);
});

test('an earned atomic bomber is free', () => {
  const { sim } = duel('ww2'), p = sim.world.players.get('b')!;
  sim.world.phase = 'battle';
  p.nukeReady = true;
  p.sp = 0;
  assert.equal(sim.spawn('b', 'b29', { point: 'air', nuke: true }), null);
  assert.equal(p.sp, 0);
});
