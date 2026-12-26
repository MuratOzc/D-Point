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
    const dearest = Math.max(...GROUND_IDS[era].map((id) => getDef(id).cost)), fresh = { sorties: 0 };
    const cheapest = Math.min(...AIR_IDS[era].map((id) => spawnCost(getDef(id), { point: 'runway', stores: 'guns' }, fresh)));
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
    const guns = spawnCost(getDef(fighter), { point: 'runway', stores: 'guns' }, { sorties: 0 }), big = spawnCost(getDef(bomber), { point: 'runway' }, { sorties: 0 });
    const [one, two, both, four] = [earn(1, 0), earn(2, 0), earn(1, 1), earn(4, 0)];
    assert.ok(one < guns && four > guns && four < big, `${era}: 1 kill ${one}, 4 kills ${four}, fighter ${guns}, bomber ${big}`);
    assert.ok(two > guns * 0.8 && both > guns * 0.8, `${era}: 2 kills ${two}, site and kill ${both}, fighter ${guns}`);
  }
});

test('bombs cost extra and every further sortie costs more', () => {
  const { sim } = duel('ww2'), p = sim.world.players.get('b')!, def = getDef('p51d') as AirDef;
  const price = (stores: 'guns' | 'full', sorties = 0) => spawnCost(def, { point: 'air', stores }, { sorties });
  assert.equal(price('full') - price('guns'), def.storesCost);
  assert.ok(price('guns', 1) > price('guns') * 1.2 && price('guns', 2) > price('guns', 1));
  p.sp = 3000;
  assert.equal(sim.spawn('b', 'p51d', { point: 'air', stores: 'guns' }), null);
  assert.equal(p.sp, 3000 - price('guns'));
  const v = vehicleOf(sim, 'b');
  assert.deepEqual(def.weapons.map((w, i) => [w.kind, total(v.weapons[i].ammo) > 0]), [['mg', true], ['bombs', false], ['rockets', false]]);
  sim.act('b', { type: 'bail' });
  p.respawnAt = 0;
  assert.equal(p.sorties, 1);
  p.sp = price('guns');
  assert.match(sim.spawn('b', 'p51d', { point: 'air', stores: 'guns' })!, /Not enough spawn points/);
  p.sp = 3000;
  assert.match(sim.spawn('b', 'b29', { point: 'air', stores: 'guns' })!, /without its bombs/);
});
