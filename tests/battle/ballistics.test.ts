import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import type { BattleMap } from '../../src/world/types.ts';
import type { ShellDef } from '../../src/core/types/weapons.ts';
import { dropAngle, flightTime, leadPoint, penAt, predictImpact, stepShell } from '../../src/battle/ballistics.ts';

const shell = (o: Partial<ShellDef>): ShellDef => ({
  id: 's', name: 's', type: 'APHE', caliberMm: 88, massKg: 10, velocity: 800, drag: 0.0001, pen: [[10, 165], [1000, 138], [2000, 115]], tntKg: 0, ricochet: [47, 60, 65], tracer: true, ...o,
});
const apfsds = shell({ velocity: 1650, drag: 0.00003 });
const tank = shell({});
const auto20 = shell({ velocity: 900, drag: 0.0011, caliberMm: 20 });
const howitzer = shell({ velocity: 430, drag: 0.00015, caliberMm: 152 });
const mortar = shell({ velocity: 180, drag: 0.0001 });
const rocket = shell({ type: 'ROCKET', velocity: 60, drag: 0.0002, motor: { accel: 400, burnS: 1.1, topSpeed: 480 } });

function heightAtRange(s: ShellDef, elev: number, range: number, dt: number) {
  const p = new Vector3(), v = new Vector3(0, Math.sin(elev), Math.cos(elev)).multiplyScalar(s.velocity), last = new Vector3();
  for (let t = 0; t < 80; t += dt) {
    last.copy(p);
    stepShell(p, v, s, t, dt);
    if (p.z >= range) {
      const f = (range - last.z) / (p.z - last.z);
      return { y: last.y + (p.y - last.y) * f, t: t + f * dt };
    }
  }
  return { y: -Infinity, t: Infinity };
}

test('a zeroed gun lands within 0.3 mil at any range and tick rate', () => {
  for (const s of [apfsds, tank, auto20, howitzer, mortar, rocket]) {
    for (const range of [100, 330, 800, 1275, 2000, 2640]) {
      if (s === auto20 && range > 2500) continue;
      const a = dropAngle(s, range);
      for (const dt of s === rocket ? [1 / 60] : [1 / 60, 1 / 30, 1 / 120]) {
        const { y } = heightAtRange(s, a, range, dt);
        assert.ok(Math.abs(y / range) < 0.0003, `v=${s.velocity} range=${range} dt=${dt.toFixed(4)} miss=${((y / range) * 1000).toFixed(3)} mil`);
      }
    }
  }
});

test('superelevation grows with range and settles once the target is out of reach', () => {
  let last = 0;
  for (let r = 50; r <= 3000; r += 50) {
    const a = dropAngle(tank, r);
    assert.ok(a > last, `range ${r}`);
    last = a;
  }
  const far = dropAngle(mortar, 9000);
  assert.ok(far > 0.5 && far <= 0.8 && Number.isFinite(flightTime(mortar, 9000)));
  assert.equal(dropAngle(tank, 0), 0);
  assert.equal(dropAngle(shell({ type: 'ATGM', velocity: 200, guidance: { kind: 'saclos', turnDegS: 20, maxG: 8, rangeM: 4000, lifeS: 25 } }), 2000), 0);
});

test('flight time matches the integrated trajectory', () => {
  for (const s of [apfsds, tank, auto20, howitzer]) for (const range of [400, 1210, 2200]) {
    const { t } = heightAtRange(s, dropAngle(s, range), range, 1 / 240);
    assert.ok(Math.abs(flightTime(s, range) - t) < 0.01 * t + 0.002, `v=${s.velocity} ${range} m: ${flightTime(s, range)} vs ${t}`);
  }
});

test('penetration is linear between table entries and clamped at the ends', () => {
  assert.equal(penAt(tank, 0), 165);
  assert.equal(penAt(tank, 1500), 126.5);
  assert.equal(penAt(tank, 9999), 115);
  assert.equal(penAt(shell({ pen: [] }), 100), 0);
});

const hills = { height: (x: number, z: number): number => 20 * Math.sin(x / 180) + 14 * Math.cos(z / 130), waterLevel: -1e3 } as BattleMap;
test('impact prediction agrees with fine integration over rolling ground', () => {
  const cases: [ShellDef, Vector3, Vector3][] = [
    [shell({ type: 'BOMB', velocity: 0, drag: 0.00002 }), new Vector3(0, 1500, 0), new Vector3(150, -20, 40)],
    [shell({ type: 'BOMB', velocity: 0, drag: 0.00002 }), new Vector3(50, 600, 20), new Vector3(90, -120, -60)],
    [rocket, new Vector3(0, 400, 0), new Vector3(0, -60, 190)],
    [tank, new Vector3(0, 40, 0), new Vector3(760, 20, 100)],
  ];
  for (const [s, p0, v0] of cases) {
    const out = predictImpact(hills, p0, v0, s, new Vector3())!;
    const p = p0.clone(), v = v0.clone();
    for (let t = 0; t < 60 && p.y > hills.height(p.x, p.z); t += 0.001) stepShell(p, v, s, t, 0.001);
    assert.ok(out.distanceTo(p) < 1.5 + p0.distanceTo(p) * 0.002, `${s.type}: ${out.toArray()} vs ${p.toArray()}`);
    assert.ok(Math.abs(out.y - hills.height(out.x, out.z)) < 1e-6);
  }
  assert.equal(predictImpact(hills, new Vector3(0, 9000, 0), new Vector3(0, 100, 200), tank, new Vector3(), 5), null);
});

test('leading a crossing target with a moving shooter produces a hit', () => {
  const shooter = new Vector3(0, 1200, 0), sv = new Vector3(20, -30, 160), target = new Vector3(120, 1100, 700), tv = new Vector3(-90, 25, 60);
  for (const s of [auto20, tank, howitzer]) {
    const aim = leadPoint(shooter, sv, target, tv, s, new Vector3());
    const p = shooter.clone(), v = aim.clone().sub(shooter).normalize().multiplyScalar(s.velocity).add(sv), tp = target.clone();
    let best = Infinity;
    for (let t = 0; t < 8; t += 1 / 600) {
      stepShell(p, v, s, t, 1 / 600);
      tp.addScaledVector(tv, 1 / 600);
      best = Math.min(best, p.distanceTo(tp));
    }
    assert.ok(best < 1.5, `v=${s.velocity} missed by ${best.toFixed(2)} m`);
  }
});

test('HUD-rate calls stay cheap', () => {
  dropAngle(auto20, 2000);
  const t0 = performance.now();
  let sum = 0;
  for (let i = 0; i < 200000; i++) sum += dropAngle(auto20, 50 + (i % 1900));
  assert.ok(sum > 0 && performance.now() - t0 < 400);
});
