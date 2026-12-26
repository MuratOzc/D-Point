import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import type { Climate } from '../../src/core/types/ids.ts';
import type { SimEvent } from '../../src/core/types/events.ts';
import type { WeatherNow, WeatherPlan } from '../../src/core/types/weather.ts';
import type { WorldState } from '../../src/core/types/state.ts';
import { blankWeather, chosenWeather, daylight, dustAt, extinction, fixedWeather, frontPast, nextWeather, planWeather, sightRange, stepWeather, sunAt, thermalRange, wallLeft, weatherAt, weatherFrom, weatherKinds } from '../../src/world/weather.ts';
import { fallOf } from '../../src/view/env/sky/clouds.ts';
import { cloudShape } from '../../src/view/env/sky/cloudscape.ts';
import { blankLook, lookAt } from '../../src/view/env/sky/look.ts';
import { L, PROBE_H, PROBE_W, readLight } from '../../src/view/env/sky/probe.ts';

const CLIMATES: Climate[] = ['temperate', 'coastal', 'arid', 'snow'];
const at = (p: WeatherPlan, t: number) => weatherAt(p, t, blankWeather());
const each = (fn: (p: WeatherPlan, c: Climate) => void, seeds = 24): void => { for (const c of CLIMATES) for (let s = 1; s <= seeds; s++) fn(planWeather(c, s * 7919), c); };
const world = (p: WeatherPlan) => ({ weatherPlan: p, weather: blankWeather(), time: 0 }) as unknown as WorldState;

test('the same plan gives the same weather, in any order and after a trip over the network', () => {
  each((p) => {
    const copy = JSON.parse(JSON.stringify(p)) as WeatherPlan;
    const forward = [0, 200, 611.3, 1300].map((t) => at(p, t));
    assert.deepEqual([1300, 611.3, 200, 0].map((t) => at(copy, t)).reverse(), forward);
  }, 6);
  assert.deepEqual(planWeather('temperate', 5), planWeather('temperate', 5));
});

test('nothing in the weather ever steps', () => {
  const most = { fog: 0.02, clouds: 0.02, storm: 0.02, rain: 0.03, snow: 0.02, dust: 0.03, lightning: 0.03, wet: 0.05, puddles: 0.02, cover: 0.01, hour: 0.01, sunElevDeg: 0.1 };
  each((p) => {
    let a = at(p, 0);
    for (let t = 0.5; t < 1500; t += 0.5) {
      const b = at(p, t);
      for (const [k, limit] of Object.entries(most) as [keyof typeof most, number][]) assert.ok(Math.abs(b[k] - a[k]) <= limit, `${p.name} ${k} at ${t}: ${a[k]} to ${b[k]}`);
      const wind = Math.hypot(b.wind[0] - a.wind[0], b.wind[1] - a.wind[1]), moved = Math.hypot(b.drift[0] - a.drift[0], b.drift[1] - a.drift[1]);
      assert.ok(wind < 2.6, `${p.name} wind at ${t}: ${wind}`);
      assert.ok(Math.abs(moved - Math.hypot(...b.wind) * 0.5) < 2.4, `${p.name} drift follows the wind at ${t}`);
      a = b;
    }
  }, 3);
});

test('neither do the look of the picture and the shape of the clouds', () => {
  const flat = (p: WeatherPlan, c: Climate, t: number) => {
    const w = at(p, t), l = lookAt(w, blankLook()), s = cloudShape(w, c), g = l.grade;
    return [l.turbidity, Math.log(l.haze[0]), 1 / l.haze[1] / 1000, Math.log(l.mist[0] + 1e-4), 1 / l.mist[1] / 100, l.deck, l.white, l.shafts, l.cirrus, g.slope, g.power, g.sat, g.warm, ...g.tint, s.cover, s.sheet, s.tower, s.rain, s.base / 1000, s.depth / 1000];
  };
  each((p, c) => {
    let a = flat(p, c, 0);
    for (let t = 0.5; t < 1300; t += 0.5) {
      const b = flat(p, c, t);
      b.forEach((v, i) => assert.ok(Number.isFinite(v) && Math.abs(v - a[i]) < 0.08, `${p.name} value ${i} at ${t}: ${a[i]} to ${v}`));
      a = b;
    }
  }, 4);
});

test('light is a finite number in every weather, even read from a sky that is still black', () => {
  const black = new Float32Array(PROBE_W * PROBE_H * 4), grey = black.map(() => 0.02), out = new Float32Array(L.size);
  each((p, c) => {
    for (let t = 0; t < 1300; t += 26) {
      const w = at(p, t), e = (w.sunElevDeg * Math.PI) / 180, sun = new Vector3(Math.cos(e), Math.sin(e), 0);
      for (const [px, name] of [[black, 'black'], [grey, 'grey']] as const) {
        readLight(px, sun, lookAt(w, blankLook()), w.dust, c === 'snow' ? 1 : w.cover, w.clouds, 1.3, 3, out);
        assert.ok(out.every((v) => Number.isFinite(v)) && out[L.gain] > 0 && out[L.gain] < 2000, `${p.name} at ${t}, ${name}: gain ${out[L.gain]}`);
      }
    }
  }, 4);
});

test('every value stays in its range and the sun stays up', () => {
  each((p, c) => {
    const [rise, set] = daylight(c);
    for (let t = 0; t < 2000; t += 20) {
      const w = at(p, t);
      for (const k of ['fog', 'clouds', 'storm', 'rain', 'snow', 'dust', 'wet', 'puddles', 'cover', 'lightning'] as const) assert.ok(w[k] >= 0 && w[k] <= 1, `${p.name} ${k} ${w[k]}`);
      assert.ok(w.hour > rise && w.hour < set && w.sunElevDeg > 1.5, `${p.name} at ${t}: ${w.hour} h, sun ${w.sunElevDeg}`);
      assert.ok((w.snow === 0 || c === 'snow') && (w.rain === 0 || c !== 'snow') && (w.dust < 0.02 || c === 'arid'), `${c} at ${t}: snow ${w.snow}, rain ${w.rain}, dust ${w.dust}`);
    }
  });
});

test('a battle of changing weather really changes', () => {
  each((p) => {
    const list = Array.from({ length: 64 }, (_, i) => at(p, i * 20)), range = (f: (w: WeatherNow) => number) => Math.max(...list.map(f)) - Math.min(...list.map(f));
    assert.ok(range((w) => w.hour) > 2, p.name);
    assert.ok(range((w) => w.clouds) + range((w) => w.fog) + range((w) => w.dust) > 0.15, p.name);
  });
  const storm = planWeather('temperate', 9), kinds = new Set(Array.from({ length: 126 }, (_, i) => at(storm, i * 10).kind));
  assert.equal(storm.name, 'Afternoon thunderstorm');
  assert.ok(kinds.has('fair') && kinds.has('storm'));
  assert.ok(at(storm, 760).wet > 0.8 && at(storm, 760).rain < 0.1, 'the ground is still wet when the rain is over');
});

test('someone who joins late sees the same weather and hears the same thunder', () => {
  const p = { ...planWeather('temperate', 9), start: 40 }, run = (from: number): [WeatherNow, SimEvent[]] => {
    const w = world(JSON.parse(JSON.stringify(p))), heard: SimEvent[] = [];
    for (let t = from; t < 700; t += 1 / 60) { const was = w.time; w.time = t; if (was > 0) stepWeather(w, was, (e) => heard.push(e)); }
    return [{ ...w.weather }, heard];
  };
  const [early, all] = run(300), [late, some] = run(500);
  assert.ok(all.length > 10, `${all.length} strikes`);
  assert.ok(Math.abs(early.clouds - late.clouds) < 1e-3 && Math.abs(early.drift[0] - late.drift[0]) < 1);
  assert.deepEqual(some, all.slice(-some.length));
});

test('a plan is small enough for one message', () => { each((p) => assert.ok(JSON.stringify(p).length < 2600, `${p.name} ${JSON.stringify(p).length}`)); });

test('sight shrinks with the weather, and thermal sights lose less', () => {
  const far = (k: string) => sightRange(at(weatherFrom(k, 'temperate', 1), 0));
  assert.ok(far('clear@12') > 12000);
  assert.ok(far('storm@17') > 1200 && far('storm@17') < 3000);
  assert.ok(far('fog@8') > 250 && far('fog@8') < 800);
  each((p) => { for (let t = 0; t < 1300; t += 65) { const w = at(p, t); assert.ok(thermalRange(w) >= sightRange(w) * 0.999 && sightRange(w) > 200, `${p.name} at ${t}: ${sightRange(w)}`); assert.ok(extinction(w) > 0); } }, 6);
});

test('a dust wall reaches the upwind side of the map first and dims the sight there first', () => {
  const p = planWeather('arid', 7), a = (p.keys.at(-1)!.dirDeg * Math.PI) / 180, up = [-1500 * Math.sin(a), 1500 * Math.cos(a)] as const;
  assert.equal(p.name, 'Dust wall before sunset');
  const seen = (x: number, z: number) => { for (let t = 0; t < 1300; t += 1) if (dustAt(p, at(p, t), x, z) > 0.3) return t; return NaN; };
  const early = seen(...up), late = seen(-up[0], -up[1]);
  assert.ok(late - early > 60 && late - early < 200, `${early} and ${late}`);
  const w = at(p, early + 20);
  assert.ok(Math.abs(frontPast(p, w, ...up) - w.front - 1500) < 1e-6);
  assert.ok(sightRange(w, dustAt(p, w, ...up)) < sightRange(w, dustAt(p, w, -up[0], -up[1])) / 2);
  assert.equal(dustAt(p, w, 0, 0), w.dust);
});

test('it never rains in the desert, and nothing there is ever wet', () => {
  const dry = (p: WeatherPlan) => { for (let t = 0; t < 2000; t += 10) { const w = at(p, t); assert.ok(w.rain + w.wet + w.puddles + w.lightning === 0, `${p.name} at ${t}: rain ${w.rain}, wet ${w.wet}, puddles ${w.puddles}`); } };
  const names = new Set<string>();
  for (let s = 1; s <= 60; s++) { const p = planWeather('arid', s * 7919); names.add(p.name); dry(p); }
  assert.equal(names.size, 3);
  for (const k of ['clear', 'fair', 'overcast', 'rain', 'storm', 'dust'] as const) { dry(chosenWeather(k, 'afternoon', 'arid', 3)); dry(weatherFrom(`${k}@15`, 'arid', 3)); }
  assert.ok(!weatherKinds('arid').some((k) => k === 'rain' || k === 'storm'));
});

test('the drawn dust wall and the rain curtains come and go without a step, seen from any place', () => {
  const eye = (p: WeatherPlan, t: number, x: number, z: number) => { const w = at(p, t); w.dust = dustAt(p, w, x, z); return w; };
  each((p, c) => {
    const a = (p.keys.at(-1)!.dirDeg * Math.PI) / 180;
    for (const far of c === 'arid' ? [0, -1500, 1500, 5300] : [0]) {
      let was: number[] | null = null;
      for (let t = 0; t < 1500; t += 0.5) {
        const now = fallOf(p, eye(p, t, far * Math.sin(a), -far * Math.cos(a)));
        now.forEach((v, i) => assert.ok(v >= 0 && v <= 1 && (!was || Math.abs(v - was[i]!) < 0.03), `${p.name}, ${far} m along the wind, part ${i} at ${t}: ${was?.[i]} to ${v}`));
        was = now;
      }
    }
  }, 9);
});

test('a dust storm thins out over minutes, inside and for those who see it from outside', () => {
  let storms = 0;
  for (let s = 1; s <= 24; s++) {
    const p = planWeather('arid', s * 7919), sight = Array.from({ length: 1500 }, (_, t) => sightRange(at(p, t)));
    for (let t = 0; t < 1470; t++) assert.ok(sight[t + 30] < sight[t] * 1.8, `${p.name}: sight from ${sight[t].toFixed(0)} to ${sight[t + 30].toFixed(0)} m within 30 s at ${t}`);
    const thick = sight.findLastIndex((m) => m < 1450);
    if (thick < 0) continue;
    storms++;
    assert.ok(sight.findIndex((m, t) => t > thick && m > 5000) - thick > 75, `${p.name}: clear within ${sight.findIndex((m, t) => t > thick && m > 5000) - thick} s`);
    if (p.wallAt === null) continue;
    const body = Array.from({ length: 1500 }, (_, t) => wallLeft(p, at(p, t)));
    assert.ok(body.findIndex((v) => v < 0.2) - body.findIndex((v) => v < 0.8) > 75);
  }
  assert.ok(storms > 8, `${storms} storms`);
});

test('fixed weather keeps its kind and hour while wind and clouds move on', () => {
  for (const c of CLIMATES) for (const k of weatherKinds(c)) {
    const p = fixedWeather(k, 14, c, 3), a = at(p, 0), b = at(p, 1200);
    assert.equal(a.kind, k);
    assert.equal(b.kind, k);
    assert.equal(a.hour, b.hour);
    assert.ok(Math.hypot(b.drift[0] - a.drift[0], b.drift[1] - a.drift[1]) > 500);
  }
  const fixed = fixedWeather('rain', 9);
  assert.equal(nextWeather(fixed, 77), fixed);
  assert.notDeepEqual(nextWeather(planWeather('arid', 1), 2), planWeather('arid', 1));
});

test('a choice the map does not know falls back to changing weather', () => {
  assert.equal(chosenWeather('dust', 'noon', 'temperate', 4).keys.length > 1, true);
  assert.equal(at(chosenWeather('dust', 'noon', 'arid', 4), 0).kind, 'dust');
  const [rise] = daylight('snow');
  assert.ok(chosenWeather('clear', 'dawn', 'snow', 1).hours[0] < rise + 1);
});

test('the sun rises in the east, stands in the south at noon and sets in the west', () => {
  for (const c of CLIMATES) {
    const [rise, set] = daylight(c), a = sunAt(c, rise + 0.1), n = sunAt(c, 12), b = sunAt(c, set - 0.1);
    assert.ok(a.azimDeg > 45 && a.azimDeg < 135 && Math.abs(n.azimDeg - 180) < 1 && b.azimDeg > 225 && b.azimDeg < 315);
    assert.ok(n.elevDeg > a.elevDeg && n.elevDeg > b.elevDeg && a.elevDeg > 0);
  }
});
