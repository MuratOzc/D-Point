import { DEG, Rng, clamp, lerp, smooth } from '../core/math.ts';
import type { Climate } from '../core/types/ids.ts';
import type { SimEvent } from '../core/types/events.ts';
import type { WeatherKey, WeatherKind, WeatherNow, WeatherPlan } from '../core/types/weather.ts';
import type { WorldState } from '../core/types/state.ts';

type Channel = Exclude<keyof WeatherKey, 't'>;
const CHANNELS: readonly Channel[] = ['clouds', 'storm', 'rain', 'snow', 'fog', 'dust', 'lightning', 'wind', 'dirDeg'];
type Air = Record<Exclude<Channel, 'dirDeg'>, number>;

export const WEATHER_KINDS: readonly WeatherKind[] = ['clear', 'fair', 'overcast', 'rain', 'storm', 'fog', 'snow', 'blizzard', 'dust'];
const AIR: Record<WeatherKind, Air> = {
  clear: { clouds: 0.14, storm: 0, rain: 0, snow: 0, fog: 0.06, dust: 0, lightning: 0, wind: 3 },
  fair: { clouds: 0.42, storm: 0.1, rain: 0, snow: 0, fog: 0.1, dust: 0, lightning: 0, wind: 4 },
  overcast: { clouds: 0.88, storm: 0.4, rain: 0, snow: 0, fog: 0.22, dust: 0, lightning: 0, wind: 6 },
  rain: { clouds: 0.95, storm: 0.6, rain: 0.6, snow: 0, fog: 0.4, dust: 0, lightning: 0, wind: 8 },
  storm: { clouds: 1, storm: 1, rain: 1, snow: 0, fog: 0.5, dust: 0, lightning: 1, wind: 15 },
  fog: { clouds: 0.45, storm: 0, rain: 0, snow: 0, fog: 0.96, dust: 0, lightning: 0, wind: 1.2 },
  snow: { clouds: 0.94, storm: 0.35, rain: 0, snow: 0.55, fog: 0.42, dust: 0, lightning: 0, wind: 4 },
  blizzard: { clouds: 1, storm: 0.6, rain: 0, snow: 1, fog: 0.75, dust: 0, lightning: 0, wind: 17 },
  dust: { clouds: 0.25, storm: 0.15, rain: 0, snow: 0, fog: 0.25, dust: 1, lightning: 0, wind: 15 },
};

const SUN: Record<Climate, [lat: number, decl: number]> = { temperate: [47, 14], arid: [31, 10], snow: [60, -8], coastal: [41, 12] };
const CAN: Record<Climate, readonly WeatherKind[]> = {
  temperate: ['clear', 'fair', 'overcast', 'rain', 'storm', 'fog'],
  coastal: ['clear', 'fair', 'overcast', 'rain', 'storm', 'fog'],
  arid: ['clear', 'fair', 'overcast', 'dust'],
  snow: ['clear', 'fair', 'overcast', 'snow', 'blizzard', 'fog'],
};
export const weatherKinds = (c: Climate): readonly WeatherKind[] => CAN[c];
export const canSnow = (c: Climate): boolean => c === 'snow';

export function daylight(c: Climate): [rise: number, set: number] {
  const [lat, decl] = SUN[c], h = Math.acos(-Math.tan(lat * DEG) * Math.tan(decl * DEG)) / DEG / 15;
  return [12 - h, 12 + h];
}
export function sunAt(c: Climate, hour: number): { elevDeg: number; azimDeg: number } {
  const [lat, decl] = SUN[c], p = lat * DEG, d = decl * DEG, h = (hour - 12) * 15 * DEG;
  const y = Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(h);
  const east = -Math.cos(d) * Math.sin(h), north = Math.sin(d) * Math.cos(p) - Math.cos(d) * Math.sin(p) * Math.cos(h);
  return { elevDeg: Math.asin(clamp(y, -1, 1)) / DEG, azimDeg: (Math.atan2(east, north) / DEG + 360) % 360 };
}

type Beat = [minute: number, kind: WeatherKind, change?: Partial<Air> & { turn?: number }];
interface Story { name: string; hours: [number, number]; ground?: WeatherPlan['ground']; wall?: number; beats: Beat[]; }

const THUNDER: Story = {
  name: 'Afternoon thunderstorm', hours: [15, 18.75],
  beats: [
    [0, 'fair'], [2.2, 'fair', { clouds: 0.55, storm: 0.35, wind: 5 }], [4.2, 'overcast', { clouds: 0.8, storm: 0.75, wind: 8, turn: 15 }], [5.6, 'rain', { clouds: 0.95, storm: 0.95, rain: 0.25, lightning: 0.45, wind: 13, turn: 40 }],
    [6.8, 'storm', { turn: 55 }], [9, 'storm', { rain: 0.9, wind: 13, turn: 65 }], [10.6, 'rain', { storm: 0.7, rain: 0.45, lightning: 0.35, wind: 9, turn: 70 }], [12, 'overcast', { clouds: 0.72, storm: 0.4, rain: 0.05, fog: 0.24, wind: 6, turn: 75 }],
    [13.6, 'fair', { clouds: 0.5, storm: 0.22, fog: 0.17, turn: 80 }], [17, 'fair', { clouds: 0.34, fog: 0.16, wind: 3.5, turn: 80 }], [22, 'clear', { clouds: 0.24, fog: 0.17, turn: 82 }],
  ],
};
const STORIES: Record<Climate, Story[]> = {
  temperate: [
    THUNDER,
    { name: 'Morning mist to noon', hours: [5.6, 11.8], ground: [0.25, 0, 0], beats: [[0, 'fog', { fog: 0.86 }], [2, 'fog', { fog: 0.74, clouds: 0.36 }], [4.5, 'clear', { fog: 0.4, clouds: 0.22, wind: 2 }], [7.5, 'fair', { clouds: 0.3 }], [11, 'fair', { clouds: 0.5, storm: 0.25 }], [15, 'fair', { clouds: 0.62, storm: 0.38, wind: 6, turn: 20 }], [21, 'fair', { clouds: 0.45, wind: 5, turn: 25 }]] },
    { name: 'Rain clearing by noon', hours: [7.2, 12.6], ground: [0.9, 0.55, 0], beats: [[0, 'rain'], [2.5, 'rain', { rain: 0.85, storm: 0.7, wind: 10 }], [5, 'rain', { rain: 0.35 }], [6.8, 'overcast', { clouds: 0.8, turn: 30 }], [9, 'fair', { clouds: 0.6, storm: 0.35, fog: 0.16, turn: 45 }], [13, 'fair', { turn: 50 }], [20, 'clear', { clouds: 0.26, turn: 55 }]] },
    { name: 'Showers and sun', hours: [12.5, 17.8], ground: [0.3, 0.1, 0], beats: [[0, 'fair', { clouds: 0.55, storm: 0.35 }], [2.6, 'overcast', { clouds: 0.78, storm: 0.6, wind: 9 }], [3.8, 'rain', { clouds: 0.86, storm: 0.7, rain: 0.8, wind: 11, turn: 15 }], [5.6, 'fair', { clouds: 0.56, storm: 0.4, rain: 0.06, turn: 20 }], [8.4, 'fair', { clouds: 0.5, storm: 0.35 }], [10.4, 'rain', { clouds: 0.9, storm: 0.85, rain: 0.9, lightning: 0.4, wind: 12, turn: 35 }], [12.8, 'fair', { clouds: 0.58, storm: 0.4, rain: 0.05, turn: 40 }], [17, 'fair', { clouds: 0.36, turn: 45 }], [22, 'fair', { clouds: 0.3, turn: 45 }]] },
    { name: 'Grey day, golden evening', hours: [14.6, 18.8], beats: [[0, 'overcast'], [4, 'overcast', { clouds: 0.94, storm: 0.5, wind: 7 }], [7, 'overcast', { clouds: 0.8, storm: 0.35, turn: 20 }], [10, 'fair', { clouds: 0.58, storm: 0.25, turn: 30 }], [14, 'fair', { clouds: 0.4, turn: 35 }], [21, 'fair', { clouds: 0.3, fog: 0.17, wind: 3, turn: 35 }]] },
  ],
  coastal: [
    { name: 'Sea fog burning off', hours: [6, 12], ground: [0.3, 0, 0], beats: [[0, 'fog', { fog: 0.9, clouds: 0.3 }], [2.6, 'fog', { fog: 0.8 }], [5, 'clear', { fog: 0.42 }], [8, 'clear', { fog: 0.12, wind: 5 }], [13, 'fair', { clouds: 0.36, wind: 7, turn: 40 }], [21, 'fair', { wind: 8, turn: 50 }]] },
    { ...THUNDER, name: 'Squall line from the sea', hours: [15.6, 18.45] },
    { name: 'Clear day into sunset', hours: [14.2, 18.5], beats: [[0, 'clear', { wind: 6 }], [5, 'fair', { clouds: 0.34, wind: 7 }], [10, 'fair', { clouds: 0.5, storm: 0.2, wind: 8, turn: 20 }], [15, 'fair', { clouds: 0.4, wind: 5, turn: 30 }], [21, 'fair', { clouds: 0.32, fog: 0.16, wind: 3, turn: 40 }]] },
    { name: 'Showers from the sea', hours: [9, 14.5], ground: [0.4, 0.15, 0], beats: [[0, 'overcast', { clouds: 0.76, wind: 9 }], [3, 'rain', { rain: 0.75, wind: 12, turn: 10 }], [5.4, 'fair', { clouds: 0.55, storm: 0.35, wind: 9, turn: 20 }], [9.5, 'fair', { clouds: 0.6, storm: 0.45, wind: 9 }], [11.5, 'rain', { clouds: 0.88, storm: 0.7, rain: 0.7, wind: 13, turn: 30 }], [13.8, 'fair', { clouds: 0.5, turn: 40 }], [21, 'clear', { clouds: 0.22, wind: 6, turn: 50 }]] },
  ],
  arid: [
    { name: 'Dust wall before sunset', hours: [14, 17.9], wall: 6.8, beats: [[0, 'clear', { clouds: 0.18, wind: 4 }], [3.5, 'fair', { clouds: 0.3, storm: 0.2, wind: 5 }], [6, 'fair', { clouds: 0.34, storm: 0.3, dust: 1, wind: 8, turn: 20 }], [7.4, 'dust', { wind: 18, turn: 25 }], [10, 'dust', { dust: 0.85, wind: 13, turn: 30 }], [12.2, 'dust', { dust: 0.38, wind: 8, turn: 32 }], [14.5, 'fair', { dust: 0.12, fog: 0.16, wind: 5, turn: 35 }], [21, 'clear', { dust: 0.04, fog: 0.15, turn: 35 }]] },
    { name: 'Dawn to white noon', hours: [5.9, 12.2], beats: [[0, 'clear', { fog: 0.22, wind: 2 }], [5, 'clear', { fog: 0.12 }], [10, 'clear', { clouds: 0.2, wind: 5 }], [15, 'fair', { clouds: 0.34, dust: 0.04, wind: 7, turn: 20 }], [21, 'fair', { clouds: 0.3, dust: 0.05, wind: 7, turn: 25 }]] },
    { name: 'Hot wind with veils of dust', hours: [12.4, 17.3], beats: [[0, 'fair', { dust: 0.1, fog: 0.16, wind: 8 }], [3.2, 'fair', { dust: 0.16, fog: 0.16, wind: 10, turn: 8 }], [5.6, 'dust', { dust: 0.62, clouds: 0.3, wind: 14, turn: 15 }], [7.4, 'dust', { dust: 0.5, clouds: 0.34, wind: 13, turn: 20 }], [9.8, 'fair', { dust: 0.13, fog: 0.16, wind: 9, turn: 24 }], [12, 'fair', { dust: 0.15, fog: 0.16, wind: 10, turn: 28 }], [14.2, 'dust', { dust: 0.8, wind: 16, turn: 36 }], [15.8, 'dust', { dust: 0.66, wind: 13, turn: 40 }], [18.6, 'fair', { dust: 0.12, fog: 0.16, wind: 7, turn: 44 }], [22, 'clear', { dust: 0.05, fog: 0.15, wind: 5, turn: 46 }]] },
  ],
  snow: [
    { name: 'Squall over the pass', hours: [10.2, 15.6], ground: [0, 0, 0.7], beats: [[0, 'fair', { clouds: 0.4 }], [2.6, 'overcast', { clouds: 0.8, storm: 0.4, wind: 7 }], [4.4, 'snow', { turn: 25 }], [6, 'blizzard', { wind: 16, turn: 40 }], [8.4, 'blizzard', { snow: 0.9, fog: 0.68, wind: 14, turn: 45 }], [10.2, 'snow', { snow: 0.35, turn: 50 }], [12.2, 'fair', { clouds: 0.6, storm: 0.25, fog: 0.2, turn: 55 }], [16, 'fair', { clouds: 0.36, turn: 60 }], [21, 'clear', { clouds: 0.2, turn: 60 }]] },
    { name: 'Freezing fog to sun', hours: [7.5, 12.4], ground: [0, 0, 0.8], beats: [[0, 'fog', { fog: 0.88 }], [2.8, 'fog', { fog: 0.78, clouds: 0.3 }], [5.4, 'clear', { fog: 0.4 }], [9, 'clear', { wind: 4 }], [14, 'fair', { wind: 6, turn: 30 }], [21, 'overcast', { clouds: 0.72, storm: 0.3, turn: 50 }]] },
    { name: 'Snowfall into a red dusk', hours: [12.2, 16.55], ground: [0, 0, 0.55], beats: [[0, 'snow', { snow: 0.3 }], [3.5, 'snow', { snow: 0.7, fog: 0.5 }], [7, 'snow', { snow: 0.45 }], [9.2, 'overcast', { clouds: 0.78, snow: 0.08, turn: 25 }], [12, 'fair', { clouds: 0.56, turn: 40 }], [16, 'fair', { clouds: 0.38, fog: 0.16, turn: 45 }], [21, 'fair', { clouds: 0.3, fog: 0.18, wind: 3, turn: 45 }]] },
  ],
};

const LENGTH_S = 21 * 60;
const short = (v: number) => Math.round(v * 1000) / 1000;
const WALL_MS = 17;
export function planWeather(climate: Climate, seed: number): WeatherPlan {
  const rng = new Rng(seed ^ 0x51ed270b), s = rng.pick(STORIES[climate]), bearing = rng.range(200, 330), pace = rng.range(0.92, 1.1), side = rng.chance(0.8) ? 1 : -1;
  const [rise, set] = daylight(climate), move = rng.range(-0.25, 0.25), hour = (h: number) => short(clamp(h + move, rise + 0.3, set - 0.22));
  let turn = 0;
  const keys = s.beats.map(([min, kind, o = {}], i): WeatherKey => {
    turn = o.turn ?? turn;
    const a = { ...AIR[kind], ...o }, vary = (v: number, k: number) => (v > 0.02 && v < 0.98 ? clamp(v * rng.range(1 - k, 1 + k), 0, 1) : v);
    const k: WeatherKey = {
      t: i ? min * 60 * pace : 0, clouds: vary(a.clouds, 0.06), storm: vary(a.storm, 0.08), rain: vary(a.rain, 0.1), snow: vary(a.snow, 0.1), fog: vary(a.fog, 0.04), dust: a.dust, lightning: a.lightning,
      wind: a.wind * rng.range(0.9, 1.12), dirDeg: bearing + 180 + turn * side,
    };
    for (const c of ['t', ...CHANNELS] as const) k[c] = short(k[c]);
    return k;
  });
  return { name: s.name, climate, seed, start: 0, hours: [hour(s.hours[0]), hour(s.hours[1])], lengthS: LENGTH_S, ground: s.ground ?? [0, 0, 0], wallAt: s.wall === undefined ? null : short(s.wall * 60 * pace), keys };
}
const NAMES: Record<WeatherKind, string> = { clear: 'Clear', fair: 'Fair', overcast: 'Overcast', rain: 'Rain', storm: 'Thunderstorm', fog: 'Fog', snow: 'Snowfall', blizzard: 'Blizzard', dust: 'Dust storm' };
export function fixedWeather(kind: WeatherKind, hour: number, climate: Climate = 'temperate', seed = 1): WeatherPlan {
  const [rise, set] = daylight(climate), h = clamp(hour, rise + 0.25, set - 0.22), a = AIR[kind], wet = a.rain > 0 ? 1 : 0;
  return {
    name: NAMES[kind], climate, seed, start: 0, hours: [h, h], lengthS: LENGTH_S, ground: [wet, a.rain, climate === 'snow' || a.snow > 0 ? 0.8 : 0], wallAt: a.dust > 0 ? -900 : null,
    keys: [{ t: 0, ...a, dirDeg: 60 + ((seed * 47) % 90) }],
  };
}
export const nextWeather = (p: WeatherPlan, seed: number): WeatherPlan => (p.keys.length === 1 ? p : planWeather(p.climate, seed));

const STEP = 1, SPAN = 2400;
interface Strike { t: number; x: number; z: number; power: number; }
interface Track { slope: Record<Channel, Float64Array>; wet: Float32Array; puddles: Float32Array; cover: Float32Array; dx: Float64Array; dz: Float64Array; strikes: Strike[]; }
const tracks = new WeakMap<WeatherPlan, Track>();

function slopes(k: WeatherKey[], c: Channel): Float64Array {
  const n = k.length, m = new Float64Array(n), d = (i: number) => (k[i + 1][c] - k[i][c]) / (k[i + 1].t - k[i].t);
  for (let i = 1; i < n - 1; i++) {
    const a = d(i - 1), b = d(i), u = k[i].t - k[i - 1].t, v = k[i + 1].t - k[i].t;
    m[i] = a * b <= 0 ? 0 : (3 * (u + v)) / ((2 * v + u) / a + (v + 2 * u) / b);
  }
  return m;
}
function read(p: WeatherPlan, tr: Pick<Track, 'slope'>, c: Channel, t: number) {
  const k = p.keys, n = k.length;
  if (t <= k[0].t) return k[0][c];
  if (t >= k[n - 1].t) return k[n - 1][c];
  let i = 0;
  while (k[i + 1].t < t) i++;
  const a = k[i], b = k[i + 1], h = b.t - a.t, u = (t - a.t) / h, w = 1 - u, m = tr.slope[c];
  return a[c] * (1 + 2 * u) * w * w + b[c] * u * u * (3 - 2 * u) + h * (m[i] * u * w * w - m[i + 1] * u * u * w);
}
const gust = (t: number, seed: number) => {
  const o = seed % 977;
  return 0.45 * Math.sin(t * 0.137 + o) + 0.3 * Math.sin(t * 0.391 + o * 1.7) + 0.17 * Math.sin(t * 0.93 + o * 2.3) + 0.08 * Math.sin(t * 2.1 + o * 3.1);
};
function windAt(p: WeatherPlan, tr: Pick<Track, 'slope'>, t: number, out: [number, number]) {
  const w = read(p, tr, 'wind', t), rough = 0.12 + 0.3 * smooth(6, 16, w);
  const v = w * (1 + rough * gust(t, p.seed)), a = (read(p, tr, 'dirDeg', t) + 7 * Math.sin(t * 0.021 + p.seed)) * DEG;
  out[0] = Math.sin(a) * v;
  out[1] = -Math.cos(a) * v;
}
function trackOf(p: WeatherPlan): Track {
  const have = tracks.get(p);
  if (have) return have;
  const n = SPAN / STEP + 1, slope = Object.fromEntries(CHANNELS.map((c) => [c, slopes(p.keys, c)])) as Track['slope'], rng = new Rng(p.seed ^ 0x3c6ef372), v: [number, number] = [0, 0];
  const tr: Track = { slope, wet: new Float32Array(n), puddles: new Float32Array(n), cover: new Float32Array(n), dx: new Float64Array(n), dz: new Float64Array(n), strikes: [] };
  let [wet, puddles, cover] = p.ground, x = 0, z = 0, next = 0;
  for (let i = 0; i < n; i++) {
    const t = i * STEP;
    tr.wet[i] = wet; tr.puddles[i] = puddles; tr.cover[i] = cover; tr.dx[i] = x; tr.dz[i] = z;
    const rain = read(p, tr, 'rain', t), snow = read(p, tr, 'snow', t), sun = 1 - read(p, tr, 'clouds', t), bolt = read(p, tr, 'lightning', t);
    wet += rain > 0.02 ? (1 - wet) * (rain / 28) * STEP : -wet * ((0.35 + 0.65 * sun) / 330) * STEP;
    puddles = clamp(puddles + (rain * (0.6 - puddles) / 110 - (0.3 + 0.7 * sun) / 900) * STEP, 0, 1);
    cover = clamp(cover + (snow / 420 - (p.climate === 'snow' ? 0 : 1 / 300)) * STEP, 0, 1);
    windAt(p, tr, t + STEP / 2, v);
    x += v[0] * STEP;
    z += v[1] * STEP;
    if (bolt > 0.03 && (next -= bolt * STEP) <= 0) {
      const a = rng.range(0, Math.PI * 2), d = 500 + 6500 * rng.next() ** 1.25;
      tr.strikes.push({ t: t + rng.next() * STEP, x: Math.sin(a) * d, z: Math.cos(a) * d, power: rng.range(0.25, 1) });
      next = rng.chance(0.25) ? rng.range(0.6, 2) : rng.range(4, 15);
    }
  }
  tracks.set(p, tr);
  return tr;
}
const at = (a: Float32Array | Float64Array, t: number) => {
  const f = clamp(t / STEP, 0, a.length - 1.001), i = Math.floor(f);
  return lerp(a[i], a[i + 1], f - i);
};
const course = (x: number) => { const k = 9; return (1 - Math.log1p(Math.exp(k * (1 - x))) / k - (1 - Math.log1p(Math.exp(k)) / k)) / (Math.log1p(Math.exp(k)) / k); };

export function frontPast(p: WeatherPlan, w: WeatherNow, x: number, z: number): number {
  const a = p.keys.at(-1)!.dirDeg * DEG;
  return w.front - x * Math.sin(a) + z * Math.cos(a);
}
export function dustAt(p: WeatherPlan, w: WeatherNow, x: number, z: number): number {
  return clamp(read(p, trackOf(p), 'dust', w.age), 0, 1) * (p.wallAt === null ? 1 : smooth(-500, 900, frontPast(p, w, x, z)));
}
export function wallLeft(p: WeatherPlan, w: WeatherNow): number {
  if (p.wallAt === null) return 0;
  const top = p.keys.reduce((a, b) => (b.dust > a.dust ? b : a));
  return clamp(read(p, trackOf(p), 'dust', Math.max(w.age, top.t)), 0, 1);
}
export const blankWeather = (): WeatherNow => ({ kind: 'clear', hour: 12, sunElevDeg: 45, sunAzimDeg: 180, fog: 0, clouds: 0, storm: 0, rain: 0, snow: 0, dust: 0, wet: 0, puddles: 0, cover: 0, lightning: 0, wind: [0, 0], drift: [0, 0], front: -1e5, age: 0 });
/** The weather of a plan at a world time. The same everywhere for the same plan, at any moment and in any order. */
export function weatherAt(p: WeatherPlan, time: number, out: WeatherNow): WeatherNow {
  const tr = trackOf(p), t = Math.max(0, time - p.start), [from, to] = p.hours;
  for (const c of ['clouds', 'storm', 'rain', 'snow', 'fog', 'lightning'] as const) out[c] = clamp(read(p, tr, c, t), 0, 1);
  out.age = t;
  out.front = p.wallAt === null ? -1e5 : (t - p.wallAt) * WALL_MS;
  out.dust = dustAt(p, out, 0, 0);
  out.hour = from + (to - from) * course(t / p.lengthS);
  const s = sunAt(p.climate, out.hour);
  out.sunElevDeg = s.elevDeg;
  out.sunAzimDeg = s.azimDeg;
  out.wet = at(tr.wet, t);
  out.puddles = at(tr.puddles, t);
  out.cover = at(tr.cover, t);
  out.drift[0] = at(tr.dx, t);
  out.drift[1] = at(tr.dz, t);
  windAt(p, tr, t, out.wind);
  out.kind = kindOf(out);
  return out;
}
function kindOf(w: WeatherNow) {
  if (w.dust > 0.35) return 'dust';
  if (w.snow > 0.08) return w.snow > 0.75 && Math.hypot(w.wind[0], w.wind[1]) > 9 ? 'blizzard' : 'snow';
  if (w.rain > 0.08) return w.lightning > 0.3 ? 'storm' : 'rain';
  if (w.fog > 0.62) return 'fog';
  return w.clouds > 0.68 ? 'overcast' : w.clouds > 0.27 ? 'fair' : 'clear';
}
export function stepWeather(w: WorldState, was: number, emit: ((e: SimEvent) => void) | null): void {
  weatherAt(w.weatherPlan, w.time, w.weather);
  if (!emit || w.weather.lightning <= 0) return;
  const s = w.weatherPlan.start;
  for (const k of trackOf(w.weatherPlan).strikes) if (k.t > was - s && k.t <= w.time - s) emit({ t: 'lightning', pos: [k.x, 0, k.z], power: k.power });
}

export const extinction = (w: WeatherNow, dust = w.dust): number => 1e-4 * 60 ** w.fog + 0.7e-3 * w.rain + 2.7e-3 * w.snow + 5e-3 * dust ** 1.4;
export const sightRange = (w: WeatherNow, dust = w.dust): number => 3.6 / extinction(w, dust);
export const thermalRange = (w: WeatherNow, dust = w.dust): number => 3.6 / (1e-4 + 0.4e-4 * (60 ** w.fog - 1) + 0.6e-3 * w.rain + 1.6e-3 * w.snow + 1.8e-3 * dust ** 1.4);

export type WeatherChoice = WeatherKind | 'changing';
export const isWeatherKind = (x: unknown): x is WeatherKind => WEATHER_KINDS.includes(x as WeatherKind);
export function weatherFrom(text: string, climate: Climate, seed: number, hour = 12): WeatherPlan {
  if (text === 'golden') return fixedWeather('fair', daylight(climate)[1] - 1.5, climate, seed);
  if (text === 'dawn') return fixedWeather('fair', daylight(climate)[0] + 0.7, climate, seed);
  const [kind, h] = text.split('@');
  return isWeatherKind(kind) && CAN[climate].includes(kind) ? fixedWeather(kind, h ? Number(h) : hour, climate, seed) : planWeather(climate, seed);
}
export type Daytime = 'dawn' | 'morning' | 'noon' | 'afternoon' | 'evening';
const DAYTIMES = { dawn: 0.05, morning: 0.28, noon: 0.5, afternoon: 0.72, evening: 0.94 };
export const isDaytime = (x: unknown): x is Daytime => typeof x === 'string' && Object.hasOwn(DAYTIMES, x);
export function chosenWeather(choice: WeatherChoice, daytime: Daytime, climate: Climate, seed: number): WeatherPlan {
  const [rise, set] = daylight(climate);
  return choice !== 'changing' && CAN[climate].includes(choice) ? fixedWeather(choice, lerp(rise, set, DAYTIMES[daytime]), climate, seed) : planWeather(climate, seed);
}
