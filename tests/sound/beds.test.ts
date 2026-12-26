import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLACE_SOUNDS, bedLevels, type Bed, type Place } from '../../src/sound/beds.ts';
import type { MapId } from '../../src/core/types/ids.ts';
import type { WeatherKind } from '../../src/core/types/weather.ts';
import { MAPS, mapInfo } from '../../src/world/maps/list.ts';
import { blankWeather, fixedWeather, weatherAt, weatherKinds } from '../../src/world/weather.ts';

const place = (map: MapId, o: Partial<Place> = {}): Place => ({ map, high: 0, calm: 1, forest: 0.4, water: Infinity, flow: 0, battle: true, ...o });
const sky = (map: MapId, kind: WeatherKind, hour = 12) => weatherAt(fixedWeather(kind, hour, mapInfo(map).climate), 0, blankWeather());
const loud = (l: Record<Bed, number>) => (Object.keys(l) as Bed[]).filter((k) => l[k] > -60).sort((a, b) => l[b] - l[a]);
test('every bed a map can reach in its own weather is among the sounds it loads', () => {
  for (const m of MAPS) for (const k of weatherKinds(m.climate)) {
    for (const hour of [6, 12, 18]) for (const b of loud(bedLevels(place(m.id, { water: 20, flow: 1 }), sky(m.id, k, hour)))) assert.ok(PLACE_SOUNDS[m.id].includes(b), `${m.id} in ${k} needs ${b}`);
  }
});
test('the weather leads the beds', () => {
  assert.equal(loud(bedLevels(place('snow'), sky('snow', 'blizzard')))[0], 'amb_blizzard');
  assert.equal(loud(bedLevels(place('desert'), sky('desert', 'dust')))[0], 'amb_dust');
  assert.equal(loud(bedLevels(place('coast', { water: 10 }), sky('coast', 'clear')))[0], 'amb_surf');
  assert.ok(loud(bedLevels(place('valley'), sky('valley', 'storm'))).slice(0, 2).includes('amb_downpour'));
});
test('birds sing by day, fall silent after a shot and in the rain; crickets take the evening', () => {
  const at = (o: Partial<Place>, k: WeatherKind, h: number) => bedLevels(place('valley', o), sky('valley', k, h));
  assert.ok(at({}, 'clear', 9).amb_birds > -52);
  assert.ok(at({ calm: 0 }, 'clear', 9).amb_birds < -70);
  assert.ok(at({}, 'rain', 9).amb_birds < -60);
  assert.ok(at({}, 'clear', 18.6).amb_crickets > -56 && at({}, 'clear', 12).amb_crickets < -70);
});
test('beds stay behind the battle', () => {
  for (const m of MAPS) for (const k of ['clear', 'storm', 'blizzard', 'dust'] as const) {
    const sum = 10 * Math.log10(Object.values(bedLevels(place(m.id, { water: 10, flow: 1 }), sky(m.id, k))).reduce((n, l) => n + 10 ** (l / 10), 0));
    assert.ok(sum < -29, `${m.id} ${k} ${sum}`);
  }
});
