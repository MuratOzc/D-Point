import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Rng } from '../../../src/core/math.ts';
import type { VehicleDef } from '../../../src/core/types/vehicles.ts';
import type { VehicleState } from '../../../src/core/types/state.ts';
import { fitness, rackRounds, tickDamage } from '../../../src/battle/damage/index.ts';
import { AP75, ROD120, make, mbt, medium, shoot, volley, ix, crewIx, share } from '../../helpers/damage-range.ts';

const run = (v: VehicleState, def: VehicleDef, seconds: number, rng = new Rng(4)): string | null => {
  for (let t = 0; t < seconds; t += 0.05) {
    const c = tickDamage(v, def, 0.05, rng);
    if (c) return c;
  }
  return null;
};

test('racks empty in order, and an empty rack cannot detonate', () => {
  const v = make(medium, 0.4);
  assert.equal(rackRounds(v, medium, ix(medium, 'ready')), 0);
  assert.equal(rackRounds(v, medium, ix(medium, 'ammo_l')), 0);
  assert.ok(rackRounds(v, medium, ix(medium, 'ammo_r')) > 20);
  const left = ix(medium, 'ammo_l'), right = ix(medium, 'ammo_r'), rng = new Rng(3);
  let blown = 0;
  for (let i = 0; i < 300; i++) {
    const t = make(medium, 0.4), r = shoot(t, medium, AP75, [20, 1.25, rng.range(-0.3, 0.9)], [0, 1.25, 0.3], rng)!;
    assert.equal(t.modules[left].hp, t.modules[left].max, 'nothing in an empty rack to break');
    if (r.deathCause !== 'ammo') continue;
    blown++;
    assert.equal(t.modules[right].hp, 0);
  }
  assert.ok(blown > 100, `${blown}`);
  assert.equal(volley(medium, AP75, 90, { x: [-1, 0.4], y: [1.1, 1.45] }, 300, 3, 0).causes.ammo, undefined);
});

test('a shell through the empty top of a half-full rack rarely finds a round', () => {
  const lone: typeof medium = { ...medium, modules: medium.modules.filter((m) => m.type !== 'ammo' || m.id === 'ammo_r') };
  const blown = (y: number, load: number) => share(400, (rng) => shoot(make(lone, load), lone, AP75, [-20, y, 0.3], [0, y, 0.3], rng)!.deathCause === 'ammo');
  const low = blown(1.1, 0.5), high = blown(1.4, 0.5), full = blown(1.4, 1);
  assert.ok(low > 0.3 && full > 0.3 && high < low / 3, `low ${low}, high ${high}, high in a full rack ${full}`);
});

test('blow-out bustle ammunition vents: the tank lives but the rounds are gone', () => {
  const rng = new Rng(12);
  let vented = 0;
  for (let i = 0; i < 200; i++) {
    const v = make(mbt), r = shoot(v, mbt, ROD120, [20, 1.9, -1.45], [0, 1.9, -1.45], rng)!;
    assert.notEqual(r.deathCause, 'ammo');
    if (v.modules[ix(mbt, 'bustle')].hp > 0) continue;
    vented++;
    assert.ok(v.weapons[0].ammo[0] <= 6 && v.weapons[0].ammo[0] > 0, `left ${v.weapons[0].ammo[0]}`);
  }
  assert.ok(vented > 100, `vented ${vented}`);
});

test('an unattended fire cooks off ammunition between 12 and 25 s; an extinguisher prevents it', () => {
  const times: number[] = [];
  for (let s = 1; s <= 60; s++) {
    const v = make(medium), rng = new Rng(s);
    v.fire = 0.01;
    let t = 0, cause = null;
    while (!cause && t < 60) { cause = tickDamage(v, medium, 0.05, rng); t += 0.05; }
    assert.equal(cause, 'ammo');
    times.push(t);
  }
  assert.ok(Math.min(...times) >= 11.9 && Math.max(...times) <= 25.2, `${Math.min(...times)}..${Math.max(...times)}`);
  const v = make(medium);
  v.fire = 0.01;
  assert.equal(run(v, medium, 5), null);
  v.repair = { kind: 'extinguish', left: 3, total: 3 };
  assert.equal(run(v, medium, 60), null);
  assert.equal(v.fire, 0);
  assert.equal(v.repair.kind, 'none');
  const empty = make(medium, 0);
  empty.fire = 0.01;
  assert.equal(run(empty, medium, 60), 'fire');
});

test('someone takes the gunner seat, and the vehicle fights again', () => {
  const v = make(medium), g = crewIx(medium, 'gunner');
  v.crew[g].hp = 0;
  assert.equal(fitness(v, medium).canFire, false);
  assert.equal(run(v, medium, 1), null);
  assert.equal(v.repair.kind, 'crew');
  assert.ok(v.repair.left > 0 && v.repair.left < v.repair.total);
  run(v, medium, 8);
  assert.ok(v.crew[g].hp > 0 && v.crew[crewIx(medium, 'commander')].hp === 0);
  assert.equal(fitness(v, medium).canFire, true);
  assert.equal(v.repair.kind, 'none');
  v.crew[crewIx(medium, 'driver')].hp = 0;
  v.repair = { kind: 'repair', left: 20, total: 20 };
  run(v, medium, 8);
  assert.ok(v.crew[crewIx(medium, 'driver')].hp > 0, 'swap runs alongside a repair');
  assert.equal(v.repair.kind, 'repair');
});

test('the vehicle is lost when one crewman is left', () => {
  const v = make(medium);
  for (const id of ['driver', 'radio', 'gunner']) v.crew[crewIx(medium, id)].hp = 0;
  assert.equal(tickDamage(v, medium, 0.02, new Rng(1)), null);
  v.crew[crewIx(medium, 'loader')].hp = 0;
  assert.equal(tickDamage(v, medium, 0.02, new Rng(1)), 'crew');
});

test('broken modules cripple the right function and field repair restores it', () => {
  const v = make(medium), set = (id: string, hp: number) => { v.modules[ix(medium, id)].hp = hp; };
  assert.deepEqual(fitness(v, medium), { drive: 1, steer: 1, traverse: 1, elevate: 1, reload: 1, aim: 1, canFire: true, canMove: true, canSee: true });
  set('track_l', 0);
  assert.deepEqual([fitness(v, medium).canMove, fitness(v, medium).steer], [false, 0]);
  set('engine', 40);
  set('traverse', 0);
  set('barrel', 0);
  set('ready', 0);
  assert.equal(fitness(v, medium).traverse, 0.15);
  assert.equal(fitness(v, medium).canFire, false);
  v.crew[crewIx(medium, 'loader')].hp = 0;
  assert.equal(fitness(v, medium).reload, 0.5);
  v.repair = { kind: 'repair', left: 2, total: 2 };
  run(v, medium, 2.5);
  const f = fitness(v, medium);
  assert.deepEqual([f.drive, f.traverse, f.canFire, f.canMove], [1, 1, true, true]);
  assert.equal(v.modules[ix(medium, 'ready')].hp, 0, 'a burnt-out rack stays empty');
});
