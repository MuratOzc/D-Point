import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { getDef } from '../../src/content/index.ts';
import { loadout, mainGun, roomFor } from '../../src/battle/match/loadout.ts';
import { table } from '../helpers/table.ts';

describe('loads', () => {
  test('an ammunition mix is counted and checked by the server', async () => {
    const t = await table(1), def = getDef('t34_85'), room = roomFor(def), kinds = def.weapons[mainGun(def)].ammo.length;
    const mix = (...n: number[]) => Array.from({ length: kinds }, (_, i) => n[i] ?? 0);
    for (const ammo of ['all', [1.5, 1], [-1, 5], [null, 1], Array(20).fill(1), { 0: 5 }]) assert.equal(t.spawn(0, 't34_85', { ammo: ammo as number[] }), 'not understood', JSON.stringify(ammo));
    assert.match(t.spawn(0, 't34_85', { ammo: mix(room + 1) })!, /Too much ammunition/);
    assert.match(t.spawn(0, 't34_85', { ammo: mix() })!, /at least one round/);
    assert.match(t.spawn(0, 't34_85', { ammo: [5] })!, /again/);
    assert.equal(t.sim.world.vehicles.size, 0);
    assert.equal(t.spawn(0, 't34_85', { ammo: mix(3, 4) }), null);
    assert.deepEqual(t.tank(0).weapons[mainGun(def)].ammo, mix(3, 4));
  });
  test('an aircraft flies with what was paid for, and a made-up wish for stores is a full load', async () => {
    const t = await table(2, 'modern'), def = getDef('su25');
    assert.equal(t.spawn(0, 'su25', { stores: 'guns' }), null);
    assert.equal(t.spawn(1, 'su25', { stores: 'everything twice' as 'full', ammo: [9999] }), null);
    const left = (i: number) => 5000 - t.sim.world.players.get(`p${i + 1}`)!.sp;
    assert.deepEqual(t.tank(0).weapons.map((w) => w.ammo), loadout(def, { stores: 'guns' }));
    assert.deepEqual(t.tank(1).weapons.map((w) => w.ammo), loadout(def, { stores: 'full' }));
    assert.ok(left(1) > left(0) && left(0) > 0, `${left(0)} for guns, ${left(1)} for the full load`);
    assert.match(t.spawn(0, 't34_85')!, /already in the field|not available/);
  });
});

describe('the purse', () => {
  test('a new tab or a fresh connection does not refill it, and costs nobody else a point', async () => {
    const t = await table(1), all = t.sim.world.players, sp = (id: string) => all.get(id)!.sp;
    t.told.push([], [], [], []);
    assert.equal(t.spawn(0, 'tiger1'), null);
    all.get('p1')!.sp = 12;
    t.room.leave(1, false);
    t.room.join(2, 'P0', null, 40, 'ip0');
    assert.equal(sp('p2'), 12, 'while the old seat is still held');
    t.room.leave(2, true);
    t.room.join(3, 'P0', null, 40, 'ip0');
    assert.equal(sp('p3'), 12, 'after leaving for good');
    t.room.join(4, 'Friend', null, 40, 'ip0');
    t.room.join(5, 'P0', null, 40, 'elsewhere');
    assert.deepEqual([sp('p4'), sp('p5')], [320, 320]);
  });
});
