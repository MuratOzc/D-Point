import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GroundDef } from '../../src/core/types/vehicles.ts';
import { getDef, roster } from '../../src/content/index.ts';
import { cleanMix, fullMix, lightMix, put, rackFill, racksOf, stepOf, total } from '../../src/battle/ammo.ts';
import { cleanLoads, dropLightLoads } from '../../src/play/store.ts';
import { mixOf } from '../../src/menu/deploy/load.ts';
import { mainGun, maxOf, mixError, roomFor, spawnError } from '../../src/battle/match/index.ts';
import { GROUND, duel } from '../helpers/match-range.ts';

const GROUND_DEFS = [...roster('ww2'), ...roster('modern')].filter((d): d is GroundDef => d.kind === 'ground');
const each = (f: (d: GroundDef) => void) => { for (const d of GROUND_DEFS) f(d); };

test('the presets are loads the match accepts', () => each((d) => {
  for (const mix of [fullMix(d), lightMix(d)]) {
    assert.equal(mixError(d, mix), null, `${d.id} ${mix.join()}`);
    assert.deepEqual(cleanMix(d, mix), mix, d.id);
  }
  assert.equal(total(fullMix(d)), roomFor(d), d.id);
  const light = total(lightMix(d)) / roomFor(d);
  assert.ok(light >= 0.2 && light <= 0.72, `${d.id} light load is ${light.toFixed(2)} of the room`);
  assert.ok(lightMix(d).every((n, i) => n > 0 || fullMix(d)[i] === 0), `${d.id} leaves a round type at home`);
}));

test('a tank nobody has loaded yet carries all it can', () => each((d) => assert.deepEqual(mixOf(d), fullMix(d), d.id)));

test('an old light load becomes full and a load chosen by hand stays', () => {
  const d = getDef('tiger1') as GroundDef, light = lightMix(d), own = put(d, light, 1, 0);
  assert.deepEqual(dropLightLoads({ tiger1: { mix: light, last: light }, p51d: { stores: 'guns' } }), { tiger1: { last: light }, p51d: { stores: 'guns' } });
  assert.deepEqual(dropLightLoads({ tiger1: { mix: own } }), { tiger1: { mix: own } });
});

test('no button, drag or typed number gets past the limits', () => each((d) => {
  for (let type = 0; type < fullMix(d).length; type++) for (const wish of [-5, 0, 3.4, 1e9, NaN, Infinity]) {
    const mix = put(d, lightMix(d), type, wish);
    assert.ok(mix.every((n, i) => Number.isInteger(n) && n >= 0 && n <= maxOf(d, i)), `${d.id} ${wish} gave ${mix.join()}`);
    assert.ok(total(mix) <= roomFor(d), d.id);
  }
  const full = fullMix(d);
  assert.deepEqual(put(d, full, 0, full[0] + stepOf(d)), full, `${d.id} takes a round it has no room for`);
}));

test('every round lies in a rack and the racks fill in their order', () => each((d) => {
  const racks = racksOf(d), room = racks.map((r) => r.def.rounds!);
  if (d.airscrew) { assert.deepEqual([racks.length, rackFill(d, fullMix(d))], [0, []], `${d.id} carries drums for a machine gun and nothing that burns`); return; }
  assert.ok(racks.length > 0, d.id);
  const all = rackFill(d, fullMix(d));
  assert.ok(all.every((n, i) => n >= 0 && n <= room[i]), `${d.id} ${all.join()} in ${room.join()}`);
  const light = rackFill(d, lightMix(d));
  assert.equal(light.reduce((a, b) => a + b, 0), total(lightMix(d)), d.id);
  light.forEach((n, i) => { if (n > 0 && i > 0) assert.equal(light[i - 1], room[i - 1], `${d.id} opens rack ${i + 1} before the one below is full`); });
  assert.ok(light.every((n, i) => n <= all[i]), d.id);
  assert.deepEqual(rackFill(d, fullMix(d).map(() => 0)), racks.map(() => 0), d.id);
}));

test('the light load of a Tiger leaves the pannier racks empty', () => {
  const d = getDef('tiger1') as GroundDef, racks = racksOf(d), fill = rackFill(d, lightMix(d));
  assert.ok(racks.some((r) => r.risk === 'exposed'));
  racks.forEach((r, i) => { if (r.risk === 'exposed') assert.equal(fill[i], 0, r.def.name); });
});

test('a Leopard or Altay with no more rounds than the bustle holds leaves the hull rack empty', () => {
  for (const [id, bustle] of [['leopard2a7', 15], ['altay', 16]] as const) {
    const d = getDef(id) as GroundDef, light = lightMix(d);
    assert.equal(total(light), bustle, id);
    assert.deepEqual(racksOf(d).map((r, i) => [r.risk, rackFill(d, light)[i]]), [['vented', bustle], ['exposed', 0]], id);
  }
});

test('a T-90M fills the carousel, then the vented bustle box, then the front hull rack', () => {
  const d = getDef('t90m') as GroundDef;
  assert.deepEqual(racksOf(d).map((r) => [r.risk, r.def.rounds]), [['low', 22], ['vented', 10], ['exposed', 8]]);
  assert.deepEqual(rackFill(d, [20, 0, 12]), [22, 10, 0]);
});

test('a remembered load that no longer suits the vehicle is forgotten', () => {
  const d = getDef('tiger1'), n = d.weapons[mainGun(d)].ammo.length;
  for (const bad of [null, 'x', [], Array(n).fill(0), Array(n + 1).fill(1), Array(n).fill(1.5), Array(n).fill(-1), Array(n).fill(9999)]) assert.equal(cleanMix(d, bad), null, JSON.stringify(bad));
  const good = lightMix(d as GroundDef);
  assert.deepEqual(cleanLoads({ tiger1: { mix: good, last: [1], stores: 'all' }, p51d: { stores: 'guns' }, ufo: { mix: [1] }, m18: null }), { tiger1: { mix: good }, p51d: { stores: 'guns' } });
  for (const junk of [null, 7, 'loads', []]) assert.deepEqual(cleanLoads(junk), {});
});

test('the chosen mix is what the tank carries into battle', () => {
  const { sim, map } = duel('ww2'), { world } = sim, d = getDef('tiger1') as GroundDef, mix = put(d, lightMix(d), 1, 0);
  assert.equal(spawnError(world, map, 'b', 'tiger1', { ...GROUND, ammo: mix }), null);
  assert.equal(sim.spawn('b', 'tiger1', { ...GROUND, ammo: mix }), null);
  const v = [...world.vehicles.values()].find((x) => x.playerId === 'b')!, gun = v.weapons[mainGun(d)];
  assert.equal(gun.ammo[1], 0);
  assert.ok(Math.abs(total(gun.ammo) - total(mix)) <= 1);
});
