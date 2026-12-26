import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { Rng } from '../../../src/core/math.ts';
import { resolveHit, sweepVehicle } from '../../../src/battle/damage/index.ts';
import { AP75, APHE88, ctx, make, medium, shoot, between } from '../../helpers/damage-range.ts';

test('the same seed gives the same report', () => {
  const fire = () => {
    const rng = new Rng(77), v = make(medium);
    return [0, 1, 2, 3].map((i) => shoot(v, medium, APHE88, [12, 1.4, 12 - i], [0, 1.2, 0.3], rng)!);
  };
  assert.deepEqual(fire(), fire());
});

test('reports are complete and stay within budget', () => {
  const rng = new Rng(31);
  for (let i = 0; i < 300; i++) {
    const v = make(medium), a = rng.range(0, 6.28), r = shoot(v, medium, APHE88, [Math.sin(a) * 15, 1.9, Math.cos(a) * 15], [0, rng.range(0.7, 2), 0], rng);
    if (!r) continue;
    assert.ok(r.rays.length <= 60 && r.rays[0].kind === 'core' && r.plates.length + r.parts.length > 0);
    assert.ok(Math.abs(Math.hypot(...r.dir) - 1) < 0.01);
    assert.deepEqual(r.crewHp, v.crew.map((c) => c.hp));
    assert.deepEqual(r.moduleHp, v.modules.map((m) => m.hp));
    assert.equal(r.outcome === 'kill', r.deathCause !== null);
    for (const p of r.parts) assert.ok(p.after < p.before && p.killed === (p.after <= 0));
    for (const ray of r.rays) assert.ok([...ray.from, ...ray.to].every(Number.isFinite));
    assert.ok(v.alive, 'the match owns v.alive');
  }
});

test('sweep returns the contact distance and resolveHit confirms it', () => {
  const v = make(medium);
  v.pos.set(100, 5, -40);
  const from = new Vector3(100, 6.2, 0), to = new Vector3(100, 6.2, -60), t = sweepVehicle(v, medium, from, to);
  between(t, 37.2, 37.6, 'glacis distance');
  const p = from.clone().lerp(to, t / from.distanceTo(to));
  assert.ok(resolveHit(v, medium, APHE88, p, new Vector3(0, 0, -770), ctx(new Rng(1))));
  assert.equal(sweepVehicle(v, medium, from, new Vector3(100, 6.2, -20)), -1);
  assert.equal(sweepVehicle(v, medium, new Vector3(100, 9.5, 0), new Vector3(100, 9.5, -60)), -1, 'over the turret');
  assert.equal(resolveHit(v, medium, APHE88, new Vector3(100, 9.5, 0), new Vector3(0, 0, -770), ctx(new Rng(1))), null);
});

test('strike direction is taken in the moving frame of the victim', () => {
  const v = make(medium);
  v.vel.set(0, 0, 400);
  const r = resolveHit(v, medium, AP75, new Vector3(3, 1.2, 0), new Vector3(-400, 0, 0), ctx(new Rng(1)))!;
  assert.ok(Math.abs(r.plates[0].angleDeg - 45) < 0.5 && r.dir[2] < -0.7);
});

test('spawn protection and wrecks take the hit without losing parts', () => {
  for (const mod of [{ invulnerableUntil: 99 }, { alive: false }]) {
    const v = Object.assign(make(medium), mod), r = shoot(v, medium, APHE88, [20, 1.3, 0.3], [0, 1.3, 0.3], new Rng(2))!;
    assert.equal(r.parts.length, 0);
    assert.equal(r.outcome, 'nopen');
    assert.equal(!!r.spawnProtected, 'invulnerableUntil' in mod);
    assert.deepEqual(r.moduleHp, medium.modules.map((m) => m.hp));
  }
});
