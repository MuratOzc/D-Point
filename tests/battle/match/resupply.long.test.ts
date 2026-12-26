import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { Rng } from '../../../src/core/math.ts';
import type { AirDef, GroundDef } from '../../../src/core/types/vehicles.ts';
import { AIR_IDS, getDef } from '../../../src/content/index.ts';
import { MatchSim, TICK } from '../../../src/battle/match/index.ts';
import { createMap } from '../../helpers/maps.ts';
import { AIRSPAWN, duel, field, inputOf, run, vehicleOf, total } from '../../helpers/match-range.ts';
import { fixedWeather } from '../../../src/world/weather.ts';

test('halting on an owned site restores ammunition and smoke', () => {
  const { sim } = duel('ww2'), v = field(sim, 'b', 't34_85', 5, 5, 0), full = [...v.weapons[0].ammo];
  Object.assign(sim.world.zones[1], { owner: 'blue', control: 1 });
  v.weapons[0].ammo = full.map(() => 1);
  v.smoke = 0;
  run(sim, 90);
  assert.deepEqual(v.weapons[0].ammo, full);
  assert.equal(v.smoke, (getDef('t34_85') as GroundDef).smokeSalvos);
});

test('a runway start sits still, rearms there and takes off', () => {
  const { sim } = duel('modern');
  sim.world.players.get('b')!.sp = 3000;
  assert.equal(sim.spawn('b', 'su25', { point: 'runway' }), null);
  const v = vehicleOf(sim, 'b'), x = v.pos.x, z = v.pos.z, full = v.weapons.map((w) => [...w.ammo]), input = inputOf(sim, 'b');
  v.flares = 0;
  for (const w of v.weapons) w.ammo = w.ammo.map((n) => Math.min(n, 1));
  input.aim.set(0, 0, 1).applyQuaternion(v.quat);
  run(sim, 60);
  assert.ok(v.alive && v.grounded && Math.hypot(v.pos.x - x, v.pos.z - z) < 1.5);
  assert.deepEqual(v.weapons.map((w) => w.ammo), full);
  assert.equal(v.flares, (getDef('su25') as AirDef).flares);
  input.throttle = 1;
  run(sim, 45, (t) => { if (t > 8) { input.aim.set(0, 0, -1).setY(0.12).normalize(); } return v.pos.y > 60; });
  assert.ok(v.alive && v.pos.y > 60, `at ${v.pos.y.toFixed(1)} m doing ${v.vel.length().toFixed(0)} m/s`);
});

test('the airfield repairs, rearms and refuels in fair time and says how far it is', () => {
  for (const [era, id, most] of [['ww2', 'p51d', 26], ['ww2', 'b29', 42], ['modern', 'su25', 28]] as const) {
    const { sim } = duel(era), p = sim.world.players.get('b')!, def = getDef(id) as AirDef;
    p.sp = 3000;
    assert.equal(sim.spawn('b', id, { point: 'runway' }), null);
    const v = vehicleOf(sim, 'b'), full = v.weapons.map((w) => [...w.ammo]), bar: number[] = [];
    run(sim, 1);
    assert.deepEqual(v.service, { repair: 1, rearm: 1, fuel: 1, left: 0 });
    for (const w of v.weapons) w.ammo.fill(0);
    for (const m of [...v.modules, ...v.crew]) m.hp = 0.1 * m.max;
    v.flares = 0;
    v.fuel = 0;
    let took = 0;
    run(sim, 60, (t) => { if (v.service && t > 0) { bar.push(v.service.rearm); if (v.service.left === 0) { took = t; return true; } } return false; });
    assert.ok(took > 12 && took <= most, `${id}: ${took.toFixed(0)} s`);
    assert.ok(bar.every((b, i) => i === 0 || b >= bar[i - 1]!) && bar.some((b) => b > 0.4 && b < 0.6), 'progress runs evenly');
    assert.deepEqual([v.weapons.map((w) => w.ammo), v.flares, v.fuel], [full, def.flares, 1]);
    assert.ok([...v.modules, ...v.crew].every((m) => m.hp === m.max));
  }
});

test('a pilot with unsteady hands can land every aircraft on either field and is served there', async () => {
  const map = await createMap('valley', 2), rng = new Rng(11);
  for (const era of ['ww2', 'modern'] as const) for (const id of AIR_IDS[era].filter((i) => !(getDef(i) as AirDef).rotor)) for (const team of ['blue', 'red'] as const) {
    const sim = new MatchSim({ era, map, weather: fixedWeather('fair', 12), seed: 1, warmupS: 0 }), def = getDef(id) as AirDef, f = map.spawns[team].airfield;
    sim.addPlayer('b', 'Blue', false, team);
    sim.world.players.get('b')!.sp = 3000;
    assert.equal(sim.spawn('b', id, AIRSPAWN), null);
    const v = vehicleOf(sim, 'b'), input = inputOf(sim, 'b'), inX = Math.sin(f.yaw), inZ = Math.cos(f.yaw), y0 = map.height(f.x, f.z), touch = f.length * 0.3;
    const place = () => { const dx = v.pos.x - f.x, dz = v.pos.z - f.z; return { d: dx * inX + dz * inZ - touch, across: dx * inZ - dz * inX }; };
    v.pos.set(f.x + inX * (touch + 3000) + inZ * 60, y0 + 200, f.z + inZ * (touch + 3000) - inX * 60);
    v.quat.setFromAxisAngle(new Vector3(0, 1, 0), f.yaw + Math.PI);
    v.vel.set(-inX, 0, -inZ).multiplyScalar(def.stallMs * 1.6);
    v.throttle = 0.4;
    v.fuel = 0.5;
    sim.act('b', { type: 'gear' });
    let yaw = 0, pitch = 0, sink = 0;
    run(sim, 140, (t) => {
      const { d, across } = place(), high = v.pos.y - map.height(v.pos.x, v.pos.z) - def.gearHeight, speed = v.vel.length();
      if (Math.round(t / TICK) % 20 === 0) { yaw = rng.gauss() * 0.008; pitch = rng.gauss() * 0.006; }
      const h = f.yaw + Math.PI + Math.max(-0.2, Math.min(0.2, across / (speed * 6))) + yaw;
      const el = v.grounded ? 0 : high < 15 ? -0.022 + pitch * 0.5 : Math.max(-0.12, Math.min(0.03, -0.07 + (y0 + Math.max(0, d) * 0.07 - v.pos.y) / 400)) + pitch;
      input.aim.set(Math.sin(h) * Math.cos(el), Math.sin(el), Math.cos(h) * Math.cos(el));
      input.throttle = v.grounded || high < 8 ? 0 : speed > def.stallMs * 1.35 ? 0.1 : 0.7;
      input.brake = v.grounded || speed > def.stallMs * 1.45;
      if (!v.grounded) sink = -v.vel.y;
      return !v.alive || v.service?.left === 0;
    });
    assert.ok(v.alive && v.service?.left === 0, `${id} ${team}: ${v.deathCause ?? 'not served'}, ${place().d.toFixed(0)} m past, ${sink.toFixed(1)} m/s down, ${v.vel.length().toFixed(0)} m/s`);
    assert.equal(v.fuel, 1);
  }
});

test('bombs come back on the airfield only, and guns-only sorties get no bombs there', () => {
  const high = duel('ww2').sim, air = field(high, 'b', 'p51d', 0, 0, 0, 900);
  for (const w of air.weapons) w.ammo.fill(0);
  run(high, 30);
  assert.ok(air.alive && air.weapons.every((w) => total(w.ammo) === 0) && !air.service);
  const { sim } = duel('ww2');
  sim.world.players.get('b')!.sp = 3000;
  assert.equal(sim.spawn('b', 'p51d', { point: 'runway', stores: 'guns' }), null);
  const v = vehicleOf(sim, 'b');
  for (const w of v.weapons) w.ammo.fill(0);
  run(sim, 30);
  assert.deepEqual(v.weapons.map((w) => total(w.ammo)), [1880, 0, 0]);
});

test('fuel lasts for a long flight, leaks from holed tanks and ends the engine', () => {
  const { sim } = duel('modern'), v = field(sim, 'b', 'f16c', 0, 0, 0, 1500), input = inputOf(sim, 'b');
  const fly = (s: number) => { run(sim, s, () => { if (v.pos.length() > 3000) v.pos.set(0, 1500, 0); return false; }); };
  input.throttle = 1;
  fly(60);
  assert.ok(v.fuel! > 0.95 && v.fuel! < 0.98, `cruise ${v.fuel}`);
  const before = v.fuel!;
  input.throttle = 1.1;
  fly(30);
  assert.ok(v.alive && before - v.fuel! > 0.05, 'the afterburner drinks');
  v.fuel = 0;
  fly(2);
  assert.ok(!v.afterburner && v.rpm < 0.3);
  const old = duel('ww2').sim, holed = field(old, 'b', 'p51d', 0, 0, 0, 1500);
  getDef('p51d').modules.forEach((m, i) => { if (m.type === 'fuel') holed.modules[i].hp = 0.2 * holed.modules[i].max; });
  run(old, 10);
  assert.ok(holed.alive && holed.fuel! < 0.95, 'holed tanks leak');
});
