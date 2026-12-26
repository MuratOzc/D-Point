import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import type { AirDef } from '../../src/core/types/vehicles.ts';
import type { ControlInput } from '../../src/core/types/input.ts';
import type { ModuleType } from '../../src/core/types/armour.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { DEG, Rng } from '../../src/core/math.ts';
import { AIR_IDS, enlisted, getAir } from '../../src/content/index.ts';
import { RotorHands } from '../../src/play/input/rotorHands.ts';
import { createMap } from '../../src/world/map.ts';
import { stepAir } from '../../src/battle/air/index.ts';
import { breakRotor, heliReadout, rotorGone } from '../../src/battle/air/heli.ts';
import { stakesFor } from '../../src/battle/match/size.ts';
import { MatchSim, neutralInput } from '../../src/battle/match/index.ts';
import { fixedWeather } from '../../src/world/weather.ts';
import { finite, headingOf, healthy, makeVehicle, noseOf, testMap, tiltOf, type TestMapOptions } from '../helpers/dynamics.ts';

const ALL = [...AIR_IDS.ww2, ...AIR_IDS.modern].map(getAir).filter((d) => d.rotor), TAILED = ALL.filter((d) => d.rotor!.tail);
type Start = { agl?: number; speed?: number };
interface Flight { v: VehicleState; i: ControlInput; ring: (el: number, az?: number) => void; fly: (s: number, each?: (t: number) => void) => void; crashed: boolean; sink: number; }

function flight(d: AirDef, o: Start = {}, where: TestMapOptions = {}, hz = 60): Flight {
  const map = testMap(where), v = makeVehicle(d, { y: map.height(0, 0) + d.gearHeight + (o.agl ?? 0), speed: o.speed ?? 0 }), i = Object.assign(neutralInput(), { throttle: 0.5 });
  v.grounded = !o.agl;
  v.rpm = o.agl ? 1 : 0.2;
  const f: Flight = {
    v, i, crashed: false, sink: 0,
    ring: (el, az = 0) => { i.aim.set(Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG)); },
    fly: (s, each) => {
      for (let k = 0; k < s * hz && !f.crashed; k++) {
        const r = stepAir(v, d, i, healthy(v, d), map, 1 / hz, new Set());
        f.crashed ||= r.crashed || r.breakup;
        f.sink = Math.max(f.sink, r.touchdown);
        each?.(k / hz);
      }
    },
  };
  f.ring(0);
  return f;
}
const flat = (v: VehicleState) => Math.hypot(v.vel.x, v.vel.z);
const lose = (v: VehicleState, d: AirDef, type: ModuleType) => d.modules.forEach((m, k) => { if (m.type === type) v.modules[k].hp = 0; });
const within = (x: number, lo: number, hi: number, what: string) => assert.ok(x >= lo && x <= hi, `${what}: ${x.toFixed(2)} not in ${lo}..${hi}`);

test('the engines wind the rotor up, and the up key takes it off and climbs like the real one', () => {
  for (const d of ALL) {
    const f = flight(d);
    f.fly(9);
    assert.ok(f.v.grounded && f.v.rpm > 0.98, `${d.id} rotor at ${f.v.rpm.toFixed(2)} after 9 s`);
    f.i.throttle = 1;
    f.fly(8);
    within(f.v.vel.y, 9, 13.5, `${d.id} climb straight up`);
    f.i.throttle = 0.5;
    f.fly(5);
    within(f.v.vel.y, -0.4, 0.4, `${d.id} stays up there`);
    assert.ok(!f.crashed);
  }
});

test('with the hands off it stands still in the air for two minutes', () => {
  for (const d of ALL) for (const hz of [30, 60]) {
    const f = flight(d, { agl: 40 }, {}, hz), y = f.v.pos.y;
    f.fly(120);
    within(Math.hypot(f.v.pos.x, f.v.pos.z), 0, 3, `${d.id} drift at ${hz} Hz`);
    within(f.v.pos.y - y, -1.5, 1.5, `${d.id} height at ${hz} Hz`);
    assert.ok(tiltOf(f.v) < 4 * DEG);
  }
});

test('the ring below the horizon flies ahead at constant height, up to the real top speed', () => {
  for (const d of ALL) {
    const f = flight(d, { agl: 80, speed: 50 }), y = f.v.pos.y;
    f.ring(-11);
    f.fly(60);
    within(f.v.vel.length() * 3.6, 275, 310, `${d.id} top speed`);
    within(f.v.pos.y - y, -15, 15, `${d.id} height in level flight`);
    const g = flight(d, { agl: 60 }), z = g.v.pos.z;
    g.ring(-12);
    let t = 0;
    g.fly(120, (s) => { if (g.v.pos.z - z < 5000) t = s; });
    within(t, 60, 95, `${d.id} time for 5 km`);
  }
});

test('the hover key stops from full speed and holds the spot', () => {
  for (const d of ALL) {
    const f = flight(d, { agl: 60, speed: 75 }), y = f.v.pos.y;
    f.i.brake = true;
    f.fly(25);
    within(f.v.pos.z, 200, 750, `${d.id} way to stop`);
    const at = f.v.pos.clone();
    f.fly(60);
    assert.ok(at.distanceTo(f.v.pos) < 5, `${d.id} moves ${at.distanceTo(f.v.pos).toFixed(1)} m while it hovers`);
    within(f.v.pos.y - y, -15, 25, `${d.id} height after the stop`);
    assert.ok(heliReadout(f.v).hover);
  }
});

test('the nose follows the ring, at speed in a bank and in the hover on the spot', () => {
  for (const d of ALL) {
    const f = flight(d, { agl: 200, speed: 60 }), y = f.v.pos.y;
    let bank = 0;
    f.ring(-6, 90);
    f.fly(16, () => { bank = Math.max(bank, tiltOf(f.v)); });
    within(headingOf(f.v) / DEG, 80, 100, `${d.id} heading`);
    within(bank / DEG, 25, 62, `${d.id} bank`);
    within(f.v.pos.y - y, -20, 20, `${d.id} height in the turn`);
    const g = flight(d, { agl: 30 });
    g.ring(0, 170);
    g.fly(8);
    within(headingOf(g.v) / DEG, 160, 180, `${d.id} heading in the hover`);
    assert.ok(Math.hypot(g.v.pos.x, g.v.pos.z) < 8);
  }
});

test('slides sideways and backs up slowly, and stops when the key is let go', () => {
  for (const d of ALL) {
    const f = flight(d, { agl: 30 });
    f.i.roll = 1;
    f.fly(7);
    const [low, top, back] = d.rotor!.coaxial ? [70, 100, 90] : [40, 75, 70];
    within(-f.v.vel.x * 3.6, low!, top!, `${d.id} to the right`);
    f.i.roll = 0;
    f.fly(8);
    within(flat(f.v), 0, 1.5, `${d.id} after the key`);
    const g = flight(d, { agl: 30 });
    g.ring(12);
    g.fly(15);
    within(-g.v.vel.z * 3.6, 20, back!, `${d.id} backwards`);
  }
});

test('comes down softly on the down key, on flat ground and on a slope', () => {
  for (const d of ALL) for (const rise of [0, 0.1]) {
    const f = flight(d, { agl: 40 }, { height: (_x, z) => z * rise });
    f.i.throttle = 0;
    f.fly(25);
    assert.ok(!f.crashed && f.v.grounded && f.v.vel.length() < 0.3, `${d.id} on a slope of ${rise}`);
    assert.ok(f.sink < 2, `${d.id} meets the ground at ${f.sink.toFixed(1)} m/s`);
  }
});

test('without engines it glides down and lands, except from the heights where the real one cannot', () => {
  for (const d of ALL) for (const [agl, speed] of [[5, 0], [10, 0], [300, 0], [30, 50], [100, 50], [200, 65]] as const) {
    const f = flight(d, { agl, speed });
    f.ring(speed ? -4 : 0);
    f.fly(1);
    lose(f.v, d, 'engine');
    f.fly(60);
    assert.ok(!f.crashed && f.v.grounded, `${d.id} from ${agl} m at ${speed} m/s`);
    assert.ok(f.sink < (speed ? 4 : 8.5), `${d.id} from ${agl} m at ${speed} m/s: ${f.sink.toFixed(1)} m/s`);
  }
});

test('a lost tail rotor turns it round in the hover, but it still flies fast', () => {
  for (const d of TAILED) {
    const f = flight(d, { agl: 60 });
    lose(f.v, d, 'tail_rotor');
    f.fly(4);
    assert.ok(Math.abs(f.v.angVel.y) > 1, `${d.id} turns with ${f.v.angVel.y.toFixed(2)} rad/s`);
    const g = flight(d, { agl: 60, speed: 60 });
    g.ring(-6);
    lose(g.v, d, 'tail_rotor');
    g.fly(10);
    assert.ok(!g.crashed && Math.abs(g.v.angVel.y) < 0.4 && flat(g.v) > 45, `${d.id} at speed`);
  }
});

test('a blade that meets a wall breaks, and then it falls', () => {
  for (const d of ALL) {
    const wall = { id: 1, kind: 'house', x: 0, y: -5, z: 60, yaw: 0, scale: 1, half: [30, 40, 2], crushT: 1e9, solid: true, hp: 1e9 } as never;
    const f = flight(d, { agl: 25 }, { props: [wall] });
    f.ring(-7);
    f.fly(25);
    assert.ok(rotorGone(f.v, d) && f.crashed, `${d.id} went through`);
    const g = flight(d, { agl: 25 }, { props: [wall] });
    g.fly(10);
    assert.ok(!rotorGone(g.v, d), `${d.id} breaks beside nothing`);
  }
});

test('a rotor that broke on the ground runs down although the engines still work', () => {
  for (const d of ALL) {
    const f = flight(d);
    f.fly(1);
    breakRotor(f.v, d);
    f.fly(6);
    assert.ok(f.v.rpm < 0.05, `${d.id} still turns at ${f.v.rpm}`);
  }
});

test('the up arrow flies ahead and the down arrow back, against the habit of the planes', () => {
  const press = (id: string) => { const c = neutralInput(); new RotorHands().read({ axis: (p, n) => (p === id ? 1 : n === id ? -1 : 0) }, new Vector3(0, 0, 1), false, c); return c.pitch; };
  assert.ok(press('noseUp') < 0 && press('noseDown') > 0);
});

test('keeps clear of rising ground by itself', () => {
  for (const d of ALL) {
    const f = flight(d, { agl: 15, speed: 45 }, { height: (_x, z) => Math.max(0, Math.min(120, (z - 300) * 0.16)) });
    f.ring(-5);
    f.fly(30);
    assert.ok(!f.crashed && !f.v.grounded, `${d.id} flew into the hill`);
  }
});

test('survives wild hands without a broken number', () => {
  for (const d of ALL) for (const hz of [30, 60, 144]) {
    const rng = new Rng(5), f = flight(d, { agl: 400 }, {}, hz);
    for (let n = 0; n < 40; n++) {
      Object.assign(f.i, { throttle: rng.range(0, 1), pitch: rng.range(-1, 1), roll: rng.range(-1, 1), yaw: rng.chance(0.5) ? rng.range(-1, 1) : 0, brake: rng.chance(0.3) });
      f.ring(rng.range(-89, 89), rng.range(-180, 180));
      f.fly(1.5);
      assert.ok(finite(f.v), `${d.id} at ${hz} Hz`);
      assert.ok(noseOf(f.v).y > -0.95 && tiltOf(f.v) < 100 * DEG, `${d.id} turned over`);
    }
  }
});

test('the gun under the nose hits what the ring lies on, also in flight', async () => {
  const map = await createMap('valley', 7);
  for (const d of ALL.filter((x) => x.rotor!.chin)) for (const speed of [0, 50]) {
    const sim = new MatchSim({ era: d.era, map, weather: fixedWeather('clear', 12), seed: 1, warmupS: 0, stakes: stakesFor('valley', 1, 0) });
    sim.addPlayer('p', 'P', false, 'blue');
    sim.world.players.get('p')!.sp = 9000;
    assert.equal(sim.spawn('p', d.id, { point: 1 }), null);
    const v = sim.world.vehicles.get(sim.world.players.get('p')!.vehicleId!)!, i = Object.assign(neutralInput(), { throttle: 0.5 });
    v.pos.set(0, map.height(0, 900) + 90, 900);
    v.vel.set(speed, 0, 0);
    v.quat.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
    v.grounded = false;
    v.rpm = 1;
    const ahead = d.rotor!.chin!.yaw[0] < 30, at = ahead ? new Vector3(600, 0, 860) : new Vector3(120, 0, 500), miss: number[] = [];
    at.y = map.height(at.x, at.z);
    for (let k = 0; k < 7 * 60; k++) {
      i.aim.copy(at).sub(v.pos).normalize();
      i.yaw = ahead ? 0 : 1e-6;
      i.fire = k > 90 && k < 150;
      sim.setInput('p', i);
      sim.step(1 / 60);
      for (const e of sim.drainEvents()) if (e.t === 'impact') miss.push(Math.hypot(e.pos[0] - at.x, e.pos[2] - at.z));
    }
    miss.sort((a, b) => a - b);
    assert.ok(miss.length > 5 && miss[miss.length >> 1] < 9, `${d.id} at ${speed} m/s: ${miss.length} hits, middle one ${miss[miss.length >> 1]?.toFixed(1)} m off`);
  }
});

test('the gun under the nose takes the range of the aircraft it leads, not of the ground behind', async () => {
  const map = await createMap('valley', 7);
  for (const d of ALL.filter((x) => x.rotor!.chin)) {
    const sim = new MatchSim({ era: d.era, map, weather: fixedWeather('clear', 12), seed: 1, warmupS: 0, stakes: stakesFor('valley', 1, 0) });
    const [a, b] = (['blue', 'red'] as const).map((team) => {
      sim.addPlayer(team, team, false, team);
      sim.world.players.get(team)!.sp = 9000;
      assert.equal(sim.spawn(team, d.id, { point: 1 }), null);
      return sim.world.vehicles.get(sim.world.players.get(team)!.vehicleId!)!;
    }), i = Object.assign(neutralInput(), { throttle: 0.5 }), y = map.height(0, 300) + 40, high: number[] = [], passed = new Set<number>();
    for (let k = 0; k < 210; k++) {
      a.pos.set(0, y, 300); a.vel.set(0, 0, 0); a.quat.identity(); a.grounded = false; a.rpm = 1;
      b.pos.set(-44 + (25 * k) / 60, y, 800); b.vel.set(25, 0, 0); b.grounded = false; b.rpm = 1;
      i.aim.copy(b.pos).addScaledVector(b.vel, 0.62).sub(a.pos).normalize();
      i.fire = k > 60;
      sim.setInput('blue', i);
      sim.step(1 / 60);
      for (const s of sim.world.shells.values()) if (s.ownerId === a.id && s.pos.z > 788 && !passed.has(s.id)) { passed.add(s.id); high.push(Math.abs(s.pos.y - b.pos.y)); }
    }
    high.sort((p, q) => p - q);
    assert.ok(high.length > 4 && high[high.length >> 1] < 3, `${d.id}: ${high.length} rounds, middle one ${high[high.length >> 1]?.toFixed(1)} m high or low`);
  }
});

test('starts at the front line and is served there, each country with its own', async () => {
  const map = await createMap('valley', 7), modern = ALL.filter((d) => d.era === 'modern');
  for (const d of modern) {
    const blocs = { blue: 'nato', red: 'russia' } as const, ours = d.nation === 'Russia' ? 'red' : 'blue';
    assert.ok(enlisted({ era: 'modern', blocs }, ours).includes(d) && !enlisted({ era: 'modern', blocs }, ours === 'red' ? 'blue' : 'red').includes(d));
    const sim = new MatchSim({ era: 'modern', map, weather: fixedWeather('clear', 12), seed: 1, warmupS: 0, stakes: stakesFor('valley', 1, 0) });
    sim.addPlayer('p', 'P', false, 'blue');
    sim.world.players.get('p')!.sp = 9000;
    assert.match(sim.spawn('p', d.id, { point: 'air' }) ?? '', /ground spawn/);
    assert.equal(sim.spawn('p', d.id, { point: 0 }), null);
    const v = sim.world.vehicles.get(sim.world.players.get('p')!.vehicleId!)!, s = map.spawns.blue.ground[0], at = v.pos.clone();
    assert.ok(v.grounded && Math.hypot(v.pos.x - s.x, v.pos.z - s.z) < 100);
    v.weapons[0].ammo[0] = 10;
    for (let k = 0; k < 40 * 60; k++) sim.step(1 / 60);
    assert.ok(v.alive && at.distanceTo(v.pos) < 1.5, `${d.id} rolls ${at.distanceTo(v.pos).toFixed(1)} m on its own`);
    assert.equal(v.weapons[0].ammo[0], d.weapons[0].ammo[0].count);
  }
});
