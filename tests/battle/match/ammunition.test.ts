import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getDef } from '../../../src/content/index.ts';
import { TICK, hung, rackRounds, roomFor, spawnError } from '../../../src/battle/match/index.ts';
import { SP } from '../../../src/battle/match/consts.ts';
import { duel, field, inputOf, of, run, vehicleOf, total } from '../../helpers/match-range.ts';

test('reload takes reloadS and switching ammo keeps the chambered round', () => {
  const { sim } = duel('ww2'), v = field(sim, 'b', 'tiger1', 0, 800, 0), w = getDef('tiger1').weapons[0], st = v.weapons[0];
  sim.act('b', { type: 'selectAmmo', weapon: 0, ammo: 1 });
  assert.deepEqual([st.loaded, st.next], [0, 1]);
  const full = total(st.ammo), at: number[] = [], shells: string[] = [];
  inputOf(sim, 'b').fire = true;
  run(sim, w.reloadS * 3 + 1, (t, last) => { for (const e of of(last, 'shot')) { at.push(t); shells.push(e.shell.id); } });
  assert.deepEqual(shells, [0, 1, 1, 1].map((k) => w.ammo[k]!.shell.id));
  for (let i = 1; i < at.length; i++) assert.ok(Math.abs(at[i]! - at[i - 1]! - w.reloadS) < 0.05, `gap ${at[i]! - at[i - 1]!}`);
  assert.equal(total(st.ammo), full - 4);
});

test('swapping a round that is still being loaded restarts the reload', () => {
  const { sim } = duel('ww2'), v = field(sim, 'b', 'tiger1', 0, 800, 0), st = v.weapons[0], full = getDef('tiger1').weapons[0].reloadS;
  inputOf(sim, 'b').fire = true;
  run(sim, TICK * 2);
  inputOf(sim, 'b').fire = false;
  run(sim, full * 0.6);
  assert.ok(st.reload < full * 0.5 && st.loaded === 0);
  sim.act('b', { type: 'selectAmmo', weapon: 0, ammo: 1 });
  assert.deepEqual([st.loaded, st.reload], [1, full]);
});

test('any ammunition mix up to the room in the vehicle, scarce rounds capped', () => {
  const { sim } = duel('ww2'), p = sim.world.players.get('b')!, say = (ammo: number[], id: 'tiger1' | 'sherman76' = 'tiger1') => spawnError(sim.world, sim.map, 'b', id, { point: 1, ammo });
  const def = getDef('tiger1'), counts = def.weapons[0].ammo.map((a) => a.count), room = roomFor(def);
  assert.equal(room, total(counts));
  for (const ok of [[room, 0, 0, 0], [0, room, 0, 0], [0, 0, counts[2], 0], [1, 0, 0, 0], [room - 6, 0, 6, 0], counts]) assert.equal(say(ok), null, String(ok));
  assert.match(say([room, 1, 0, 0])!, /Too much ammunition: 93 rounds, room for 92/);
  assert.match(say([0, 0, counts[2] + 1, 0])!, /Only 6 rounds of .*40/);
  assert.match(say([0, 0, 0, 0])!, /at least one/);
  for (const bad of [[1, 1], [1.5, 0, 0, 0], [-1, 5, 0, 0], [NaN, 1, 0, 0]]) assert.match(say(bad)!, /again/);
  assert.equal(sim.spawn('b', 'tiger1', { point: 1, ammo: [0, 3, 6, 0] }), null);
  const st = vehicleOf(sim, 'b').weapons[0];
  assert.deepEqual([st.ammo, st.loaded, st.next], [[0, 3, 6, 0], 1, 1]);
  assert.equal(p.sp, SP.start - def.cost);
});

test('an own site brings back the chosen mix, not the usual one', () => {
  const { sim } = duel('ww2'), p = sim.world.players.get('b')!, z = sim.world.zones[0];
  assert.equal(sim.spawn('b', 'tiger1', { point: 1, ammo: [40, 0, 6, 0] }), null);
  const v = vehicleOf(sim, 'b'), st = v.weapons[0];
  v.pos.set(z.x, 0, z.z);
  z.owner = p.team;
  z.control = 1;
  st.ammo = [2, 0, 0, 0];
  run(sim, 34);
  assert.deepEqual(st.ammo, [40, 0, 6, 0]);
});

test('a light mix leaves whole racks empty, whatever it is made of', () => {
  const { sim } = duel('ww2'), def = getDef('t34_85'), p = sim.world.players.get('b')!;
  const racks = (ammo?: number[]) => {
    p.respawnAt = 0;
    p.sp = 450;
    assert.equal(sim.spawn('b', 't34_85', { point: 1, ammo }), null);
    const v = vehicleOf(sim, 'b'), held = def.modules.flatMap((m, i) => (m.type === 'ammo' ? [rackRounds(v, def, i)] : []));
    sim.act('b', { type: 'bail' });
    return held;
  };
  const full = racks(), light = racks([0, 15, 0]);
  assert.deepEqual(racks([roomFor(def), 0, 0]), full);
  assert.deepEqual(racks([15, 0, 0]), light);
  assert.ok(full.every((n) => n > 0));
  assert.ok(light.some((n) => n <= 0) && total(light) < total(full) * 0.4);
});

test('autocannons keep their rate of fire and stop to change magazines', () => {
  const { sim } = duel('modern'), v = field(sim, 'b', 'bmp2m', 0, 800, 0), w = getDef('bmp2m').weapons[0];
  const full = total(v.weapons[0].ammo), spent = () => full - total(v.weapons[0].ammo);
  inputOf(sim, 'b').fire = true;
  run(sim, 3);
  assert.ok(Math.abs(spent() - (3 * w.rpm!) / 60) <= 2, `${spent()} rounds in 3 s`);
  run(sim, (w.magazine! / w.rpm!) * 60 - 3 + 0.3);
  assert.equal(spent(), w.magazine!);
  run(sim, w.reloadS * 0.8);
  assert.equal(spent(), w.magazine!);
  run(sim, w.reloadS * 0.3);
  assert.ok(spent() > w.magazine!);
});

test('swapping belts and back does not fill the magazine', () => {
  const { sim } = duel('modern'), v = field(sim, 'b', 'bmp2m', 0, 800, 0), w = getDef('bmp2m').weapons[0], input = inputOf(sim, 'b');
  input.fire = true;
  run(sim, 6);
  input.fire = false;
  const left = v.weapons[0].magazine;
  assert.ok(left > 0 && left < w.magazine! - 20);
  for (const ammo of [1, 0]) {
    sim.act('b', { type: 'selectAmmo', weapon: 0, ammo });
    run(sim, w.reloadS + 1);
  }
  assert.ok(v.weapons[0].magazine <= left, `${v.weapons[0].magazine} rounds after ${left}`);
});

test('released stores are known to be gone, muzzle by muzzle', () => {
  const { sim } = duel('ww2'), plane = field(sim, 'b', 'p51d', 0, 0, 0, 900), def = getDef('p51d'), i = def.weapons.findIndex((w) => w.kind === 'bombs' || w.kind === 'rockets');
  const w = def.weapons[i], st = plane.weapons[i], count = () => hung(w, st).filter(Boolean).length;
  assert.equal(count(), w.muzzles.length);
  sim.act('b', { type: 'selectWeapon', weapon: i });
  inputOf(sim, 'b').fireSecondary = true;
  run(sim, 8, () => { plane.pos.y = 900; return total(st.ammo) < w.muzzles.length; });
  assert.equal(count(), total(st.ammo));
  assert.ok(count() < w.muzzles.length);
});
