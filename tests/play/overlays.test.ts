import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import type { AirDef } from '../../src/core/types/vehicles.ts';
import type { Climate } from '../../src/core/types/ids.ts';
import type { WorldState } from '../../src/core/types/state.ts';
import { getDef } from '../../src/content/index.ts';
import { dropCall, windDrift } from '../../src/play/hud/drift.ts';
import { glare } from '../../src/play/hud/glare.ts';
import { clockText, forecast, inWords, sightText } from '../../src/play/hud/sky.ts';
import { stepShell } from '../../src/battle/ballistics.ts';
import { blankWeather, fixedWeather, planWeather, weatherAt } from '../../src/world/weather.ts';

const world = (plan: ReturnType<typeof planWeather>, time: number) => ({ time, weatherPlan: plan, weather: weatherAt(plan, time, blankWeather()) }) as unknown as WorldState;
const bomb = (getDef('p51d') as AirDef).weapons.find((w) => w.kind === 'bombs')!.ammo[0].shell;

test('the clock never shows 60 minutes or 24 hours', () => {
  assert.equal(clockText(15.75), '15:45');
  assert.equal(clockText(6.999), '07:00');
  assert.equal(clockText(23.9999), '00:00');
});

test('every forecast comes true at the time it names, in all climates', () => {
  let told = 0;
  for (const climate of ['temperate', 'coastal', 'arid', 'snow'] as Climate[]) for (let seed = 1; seed <= 12; seed++) {
    const plan = planWeather(climate, seed);
    for (let t = 0; t < 1200; t += 60) {
      const w = world(plan, t), next = forecast(w);
      if (!next) continue;
      told++;
      assert.ok(next.inS > 0 && next.inS <= 300);
      assert.notEqual(weatherAt(plan, t + next.inS, blankWeather()).kind, w.weather.kind, `${climate} ${seed} at ${t}: ${next.text}`);
    }
  }
  assert.ok(told > 50, `only ${told} forecasts`);
});

test('weather that stays has no forecast, and sight is named only when it is short', () => {
  assert.equal(forecast(world(fixedWeather('storm', 14), 100)), null);
  assert.equal(sightText(world(fixedWeather('clear', 12), 0), { x: 0, z: 0 }), null);
  assert.match(sightText(world(fixedWeather('fog', 8), 0), { x: 0, z: 0 })!, /^Visibility \d+ m$/);
  assert.equal(inWords(20), 'in 20 s');
  assert.equal(inWords(170), 'in 3 min');
});

test('the wind marker lies where a bomb really lands', () => {
  for (const wind of [[12, 0], [0, -15], [-6, 9]] as [number, number][]) {
    const vel = new Vector3(20, -60, 110), d = windDrift(bomb, vel, 900, wind), p = new Vector3(0, 900, 0), u = vel.clone(), last = new Vector3();
    for (let t = 0; p.y > 0; t += 1 / 240) { last.copy(p); stepShell(p, u, bomb, t, 1 / 240, wind); }
    last.lerp(p, last.y / (last.y - p.y));
    assert.ok(Math.hypot(d.hitX + d.x - last.x, d.hitZ + d.z - last.z) < 1.5, `off by ${Math.hypot(d.hitX + d.x - last.x, d.hitZ + d.z - last.z).toFixed(2)} m`);
    assert.ok(d.x * wind[0] + d.z * wind[1] > 0, 'downwind');
  }
  const calm = windDrift(bomb, new Vector3(0, 0, 120), 600, [0, 0]);
  assert.equal(Math.hypot(calm.x, calm.z), 0);
});

test('the drop call counts down to the mark and names the side', () => {
  assert.deepEqual(dropCall(300, 12, 100), { s: 3, now: false, side: 12 });
  assert.equal(dropCall(20, 0, 100).now, true);
  assert.equal(dropCall(-200, 0, 100).now, false);
});

test('lettering gets its backing over sunlit snow and sand, not at night or in a dark storm', () => {
  const at = (climate: Climate, kind: Parameters<typeof fixedWeather>[0], hour = 12) => glare(weatherAt(fixedWeather(kind, hour, climate), 60, blankWeather()), climate);
  assert.ok(at('snow', 'clear') > 0.8);
  assert.ok(at('arid', 'clear') > 0.7);
  assert.ok(at('temperate', 'clear') < 0.3);
  assert.ok(at('temperate', 'storm') < at('temperate', 'fog'));
  assert.equal(glare({ ...blankWeather(), sunElevDeg: -8, cover: 1 }, 'snow'), 0);
});
