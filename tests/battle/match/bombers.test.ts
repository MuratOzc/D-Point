import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import type { ShellDef } from '../../../src/core/types/weapons.ts';
import { getDef } from '../../../src/content/index.ts';
import { TICK } from '../../../src/battle/match/index.ts';
import { predictImpact, stepShell } from '../../../src/battle/ballistics.ts';
import { Range, duel, field, inputOf, of, run, total } from '../../helpers/match-range.ts';

test('the pilot chooses how many bombs one press releases', () => {
  const drop = (count: number | null) => {
    const { sim } = duel('ww2'), v = field(sim, 'b', 'b29', 0, 0, 0, 2000), i = getDef('b29').weapons.findIndex((w) => w.id === 'bombs'), full = total(v.weapons[i].ammo);
    sim.act('b', { type: 'selectWeapon', weapon: i });
    if (count !== null) sim.act('b', { type: 'salvo', weapon: i, count });
    inputOf(sim, 'b').fireSecondary = true;
    run(sim, 6);
    return full - total(v.weapons[i].ammo);
  };
  assert.deepEqual([null, 1, 5, 40].map(drop), [10, 1, 5, 40]);
  assert.equal(drop(7), 10, 'only the choices the aircraft has');
});

test('wind carries bombs, the bombsight knows it, and shells ignore it', () => {
  const map = new Range(), wind = [12, 0] as const, bomb = getDef('b29').weapons.find((w) => w.id === 'bombs')!.ammo[0].shell, shell = getDef('tiger1').weapons[0].ammo[0].shell;
  const fall = (s: ShellDef, vel: Vector3, y: number, w?: readonly [number, number]) => {
    const pos = new Vector3(0, y, 0), v = vel.clone();
    for (let t = 0; pos.y > 0 && t < 60; t += TICK) stepShell(pos, v, s, t, TICK, w);
    return pos;
  };
  const still = fall(bomb, new Vector3(0, 0, 110), 2000), blown = fall(bomb, new Vector3(0, 0, 110), 2000, wind), seen = predictImpact(map, new Vector3(0, 2000, 0), new Vector3(0, 0, 110), bomb, new Vector3(), 60, wind)!;
  assert.ok(blown.x - still.x > 8 && blown.x - still.x < 90, `${(blown.x - still.x).toFixed(0)} m of drift from 2000 m in 12 m/s`);
  assert.ok(Math.hypot(seen.x - blown.x, seen.z - blown.z) < 5);
  assert.equal(fall(shell, new Vector3(0, 0, 770), 30, wind).x, 0);
});

test('bomber gunners fire on their own', () => {
  const { sim } = duel('ww2'), b = field(sim, 'b', 'b29', 0, 0, 0, 2000);
  field(sim, 'r', 'bf109k', 0, -350, 0, 2010);
  const n = of(run(sim, 4), 'shot').filter((e) => e.vehicleId === b.id).length;
  assert.ok(n > 10, `${n} shots`);
});
