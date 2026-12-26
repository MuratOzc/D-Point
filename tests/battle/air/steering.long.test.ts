import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { DEG, Rng, clamp } from '../../../src/core/math.ts';
import type { AirDef } from '../../../src/core/types/vehicles.ts';
import type { ControlInput } from '../../../src/core/types/input.ts';
import { headingOf, makeVehicle, noseOf } from '../../helpers/dynamics.ts';
import { DEFS, AGILE, RATES, fly, safe, input, bankOf, upOf, within, BOMBERS } from '../../helpers/flight.ts';

test('hands off with the aim on the horizon it flies level for minutes', () => {
  for (const hz of RATES) for (const d of DEFS) for (const throttle of [0.7, 1]) {
    const v = makeVehicle(d, { y: 1500, speed: d.cornerMs }), i = input(throttle);
    let bank = 0, wave = 0, last = 0;
    fly(v, d, i, 180, (r, t) => {
      safe(d)(r);
      if (t < 60) return;
      bank = Math.max(bank, bankOf(v));
      wave = Math.max(wave, Math.abs(v.vel.y - last) * hz);
      last = v.vel.y;
      if (t < 60 + 2 / hz) wave = 0;
    }, { hz });
    within(v.pos.y, 1470, 1530, `${d.id} altitude after 3 min at ${throttle}`);
    assert.ok(bank < 0.5 && wave < 0.35, `${d.id} is not steady: bank ${bank.toFixed(2)}, ${wave.toFixed(2)} m/s^2`);
    assert.ok(Math.abs(headingOf(v)) < 0.01);
  }
});

const directions = (n: number) => {
  const rng = new Rng(11), out = [[0, 1, 0], [0, 0, -1], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0.7, -0.7], [0, -0.7, -0.7], [0.001, 0, -1]].map(([x, y, z]) => new Vector3(x, y, z).normalize());
  while (out.length < n) { const y = rng.range(-1, 1), a = rng.range(0, 2 * Math.PI), r = Math.sqrt(1 - y * y); out.push(new Vector3(r * Math.cos(a), y, r * Math.sin(a))); }
  return out;
};

function capture(d: AirDef, dir: Vector3, limit: number, hold: number, hz: number) {
  const v = makeVehicle(d, { y: 4000, speed: d.cornerMs * (dir.y < -0.2 ? 0.95 : 1.15) }), i = input(dir.y < -0.2 ? 0 : 1.1, { brake: dir.y < -0.2 });
  i.aim.copy(dir);
  let t = 0, over = 0;
  fly(v, d, i, limit, (r, now) => {
    assert.ok(!r.breakup, `${d.id} breaks up aiming at ${dir.toArray().map((c) => c.toFixed(2))}`);
    const e = noseOf(v).angleTo(dir) / DEG;
    if (!t && e < 3) t = now;
    if (t) over = Math.max(over, e);
    return t > 0 && now > t + hold;
  }, { hz });
  return { t, over };
}

test('mouse aim reaches 200 directions, straight up and behind included, without overshooting', () => {
  for (const hz of RATES) for (const d of AGILE) {
    let sum = 0, late = 0;
    const all = directions(200);
    for (const dir of all) {
      const { t, over } = capture(d, dir, 30, dir.y > 0.5 ? 3 : 6, hz), at = dir.toArray().map((c) => c.toFixed(2)).join();
      assert.ok(t > 0, `${d.id} never points at ${at} (${hz} Hz)`);
      assert.ok(over < 30, `${d.id} swings ${over.toFixed(0)} deg past ${at} (${hz} Hz)`);
      sum += t;
      late = Math.max(late, t);
    }
    assert.ok(sum / all.length < 10, `${d.id} needs ${(sum / all.length).toFixed(1)} s on average, ${late.toFixed(1)} at worst`);
  }
});

test('heavy bombers reach every direction they can sustain', () => {
  for (const d of BOMBERS) for (const dir of directions(200)) {
    const aim = dir.clone().setY(0);
    if (aim.lengthSq() < 1e-6) aim.set(0, 0, -1);
    aim.normalize().setY(clamp(dir.y, -0.25, 0.05)).normalize();
    const { t, over } = capture(d, aim, 110, 8, 30);
    assert.ok(t > 0 && over < 12, `${d.id} at ${aim.toArray().map((c) => c.toFixed(2))}: ${t.toFixed(0)} s, ${over.toFixed(0)} deg`);
  }
});

test('keys override the instructor axis by axis', () => {
  for (const d of DEFS) {
    const push = (o: Partial<ControlInput>, s = 1.2) => { const v = makeVehicle(d, { y: 3000, speed: d.cornerMs }); fly(v, d, input(1, o), s); return v; };
    assert.ok(push({ pitch: 1 }, 3).vel.y > 3 && push({ pitch: -1 }, 3).vel.y < -3, `${d.id} pitch keys`);
    const right = push({ roll: 1 }), left = push({ roll: -1 });
    assert.ok(right.angVel.z > 0.1 && left.angVel.z < -0.1 && right.stick.z > 0.5 && left.stick.z < -0.5, `${d.id} roll keys`);
    assert.ok(headingOf(push({ yaw: 1 }, 2.5)) < -0.01 && headingOf(push({ yaw: -1 }, 2.5)) > 0.01, `${d.id} yaw keys`);
    const v = makeVehicle(d, { y: 3000, speed: d.cornerMs });
    fly(v, d, input(1, { roll: 1 }), 2);
    fly(v, d, input(1), 25, safe(d));
    assert.ok(upOf(v) > 0.995, `${d.id} does not level its wings after a roll`);
  }
});
