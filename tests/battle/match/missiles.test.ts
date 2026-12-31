import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { getDef } from '../../../src/content/index.ts';
import { decoyChance } from '../../../src/battle/match/guide.ts';
import { launch } from '../../../src/battle/match/shells.ts';
import { Range, aimAt, core, duel, field, inputOf, of, run } from '../../helpers/match-range.ts';

test('missiles go where the gunner looks, and nowhere once the launcher or its sight line is gone', () => {
  const shoot = (mode: 'track' | 'away' | 'dead' | 'smoke') => {
    const { sim } = duel('modern'), a = field(sim, 'b', 'bmp2m', 0, 0, 0), b = field(sim, 'r', 't90m', 60, 1200, Math.PI / 2);
    sim.act('b', { type: 'selectWeapon', weapon: getDef('bmp2m').weapons.findIndex((w) => w.kind === 'atgm') });
    const target = new Vector3(60, 1.1, 1200), wrong = new Vector3(-60, 3, 1200);
    run(sim, 4, () => aimAt(sim, a, wrong));
    let miss = Infinity, hit = false;
    run(sim, 14, (t, last) => {
      inputOf(sim, 'b').fire = t < 0.2;
      if (of(last, 'hit').some((e) => e.report.victimId === b.id && e.report.shellType === 'ATGM')) hit = true;
      if (a.alive) aimAt(sim, a, mode === 'away' || t < 1 ? wrong : target);
      if (t > 1 && mode === 'dead') sim.destroy(a.id, 'crew');
      if (t > 1 && mode === 'smoke' && !sim.world.smokes.length) sim.world.smokes.push({ id: 9e6, pos: new Vector3(-1, 3, 30), radius: 12, bornAt: sim.world.time - 3, lifeS: 60, growS: 2, drift: [0, 0, 0] });
      for (const s of sim.world.shells.values()) miss = Math.min(miss, s.pos.distanceTo(target));
      return hit;
    });
    return { hit, miss };
  };
  assert.equal(shoot('track').hit, true);
  for (const mode of ['away', 'dead', 'smoke'] as const) {
    const r = shoot(mode);
    assert.equal(r.hit, false, mode);
    assert.ok(r.miss > 25 && r.miss < 1000, `${mode} passed ${r.miss.toFixed(1)} m away`);
  }
});

const chase = (ridge?: Range['ridge']) => {
  const { sim, map } = duel('modern');
  map.ridge = ridge ?? null;
  return { sim, map, f: field(sim, 'b', 'f16c', 0, 0, 0, 1500), t: field(sim, 'r', 'su25', 0, 1500, 0, 1500) };
};

test('a heat seeker needs a lock before it leaves the rail, then reaches a target flying straight', () => {
  const { sim, f, t } = chase();
  const press = () => {
    inputOf(sim, 'b').fireSecondary = true;
    const ev = run(sim, 0.1);
    inputOf(sim, 'b').fireSecondary = false;
    return [...ev, ...run(sim, 0.05)];
  };
  sim.act('b', { type: 'selectWeapon', weapon: getDef('f16c').weapons.findIndex((w) => w.kind === 'aam') });
  const blind = press();
  assert.equal(of(blind, 'shot').length, 0);
  assert.ok(of(blind, 'notice').some((e) => e.to === 'b' && e.text === 'No lock'));
  sim.act('b', { type: 'lock' });
  assert.equal(f.lock!.targetId, t.id);
  assert.equal(of(press(), 'shot').length, 0, 'half a lock is not enough');
  run(sim, 2);
  assert.equal(f.lock!.progress, 1);
  assert.equal(of(press(), 'shot').length, 1);
  assert.equal([...sim.world.shells.values()][0].targetId, t.id);
  const ev = run(sim, 16, () => !t.alive);
  assert.ok(of(ev, 'hit').some((e) => e.report.victimId === t.id));
});

test('locks break behind terrain and outside the cone', () => {
  const { sim, f, t, map } = chase();
  sim.act('b', { type: 'lock' });
  run(sim, 1.6);
  assert.equal(f.lock!.progress, 1);
  map.ridge = { z: (f.pos.z + t.pos.z) / 2, h: 4000 };
  run(sim, 1);
  assert.equal(f.lock, null);
  map.ridge = null;
  sim.act('b', { type: 'lock' });
  run(sim, 1);
  assert.ok(f.lock);
  t.pos.set(4000, 1500, f.pos.z);
  run(sim, 1);
  assert.equal(f.lock, null);
  const hidden = chase({ z: 700, h: 3000 });
  hidden.sim.act('b', { type: 'lock' });
  assert.equal(hidden.f.lock, null);
});

test('flares pull missiles off, less so with the burner lit, from astern or too early', () => {
  const { sim, f, t } = chase(), shell = getDef('f16c').weapons.find((w) => w.kind === 'aam')!.ammo[0].shell;
  const missile = { pos: new Vector3(0, 1500, -900), vel: new Vector3(0, 0, 700) };
  f.pos.set(4000, 1500, 0);
  t.pos.set(0, 1500, 0);
  t.quat.identity();
  t.vel.set(0, 0, 200);
  const cold = decoyChance(shell, missile, t);
  t.afterburner = true;
  assert.ok(decoyChance(shell, missile, t) < cold * 0.6);
  t.afterburner = false;
  assert.ok(decoyChance(shell, { ...missile, pos: new Vector3(0, 1500, -6500) }, t) < cold * 0.5);
  assert.ok(decoyChance(shell, { pos: new Vector3(0, 1500, 900), vel: new Vector3(0, 0, -700) }, t) > cold);

  t.flares = 200;
  let fooled = 0;
  for (let i = 0; i < 60; i++) {
    const m = launch(core(sim), { shell, by: { playerId: 'b', vehicleId: f.id, name: 'Blue', team: 'blue', defId: 'f16c', weapon: 'x' }, pos: missile.pos, vel: missile.vel, advance: 0, targetId: t.id });
    run(sim, 0.3);
    t.pos.set(0, 1500, 0);
    m.s.pos.copy(missile.pos);
    m.s.vel.copy(missile.vel);
    sim.act('r', { type: 'flares' });
    if (m.s.targetId === null) fooled++;
    core(sim).shells.clear();
    sim.world.shells.clear();
  }
  assert.equal(t.flares, 80);
  assert.ok(fooled > 15 && fooled < 45, `${fooled} of 60 decoyed`);
});

test('machine guns can detonate incoming enemy missiles and rockets mid-air without shooting down friendly ones', () => {
  const { sim } = duel('modern'), a = field(sim, 'b', 't90m', 0, 0, 0), b = field(sim, 'r', 'bmp2m', 0, 500, Math.PI);
  const mg = getDef('t90m').weapons.find((w) => w.kind === 'mg')!.ammo[0].shell;
  const atgm = getDef('bmp2m').weapons.find((w) => w.kind === 'atgm')!.ammo[0].shell;
  const rocket = getDef('su25').weapons.find((w) => w.kind === 'rockets')!.ammo[0].shell;

  // Friendly MG bullet passes right beside a friendly ATGM without detonating it.
  const own = launch(core(sim), { shell: atgm, by: { playerId: 'b', vehicleId: a.id, name: 'Blue', team: 'blue', defId: 't90m', weapon: atgm.name }, pos: new Vector3(0, 6, 40), vel: new Vector3(0, 0, 120), advance: 0 });
  launch(core(sim), { shell: mg, by: { playerId: 'b', vehicleId: a.id, name: 'Blue', team: 'blue', defId: 't90m', weapon: mg.name }, pos: new Vector3(0, 6, 30), vel: new Vector3(0, 0, 850), advance: 0 });
  run(sim, 0.15);
  assert.ok(sim.world.shells.has(own.s.id), 'friendly MG must not detonate own missile');
  core(sim).shells.clear();
  sim.world.shells.clear();

  // Enemy ATGM and enemy rocket both detonate mid-air when intercepted by MG fire.
  for (const ord of [atgm, rocket]) {
    const incoming = launch(core(sim), { shell: ord, by: { playerId: 'r', vehicleId: b.id, name: 'Red', team: 'red', defId: 'bmp2m', weapon: ord.name }, pos: new Vector3(0, 6, 120), vel: new Vector3(0, 0, -200), advance: 0 });
    launch(core(sim), { shell: mg, by: { playerId: 'b', vehicleId: a.id, name: 'Blue', team: 'blue', defId: 't90m', weapon: mg.name }, pos: new Vector3(0, 6, 20), vel: new Vector3(0, 0, 850), advance: 0 });
    const ev = run(sim, 0.3);
    assert.equal(sim.world.shells.has(incoming.s.id), false, `${ord.type} should be destroyed mid-air`);
    assert.ok(of(ev, 'explosion').some((e) => e.surface === 'air'), `${ord.type} should explode in the air`);
    core(sim).shells.clear();
    sim.world.shells.clear();
  }
});
