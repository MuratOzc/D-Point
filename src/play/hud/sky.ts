import type { WeatherKind } from '../../core/types/weather.ts';
import type { WorldState } from '../../core/types/state.ts';
import { blankWeather, dustAt, sightRange, weatherAt } from '../../world/weather.ts';
import { phrase, told } from '../../words/index.ts';

export const SKY: Record<WeatherKind, string> = { clear: 'Clear', fair: 'Some cloud', overcast: 'Overcast', rain: 'Rain', storm: 'Thunderstorm', fog: 'Fog', snow: 'Snow', blizzard: 'Blizzard', dust: 'Dust storm' };
const ROUGH = new Set<WeatherKind>(['rain', 'storm', 'fog', 'snow', 'blizzard', 'dust']);
const LOOK_S = 300, STEP_S = 10, then = blankWeather();

export const clockText = (hour: number): string => { const m = Math.round(hour * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
export interface Change { text: string; inS: number; }
export function forecast(w: WorldState): Change | null {
  const now = w.weather.kind;
  for (let s = STEP_S; s <= LOOK_S; s += STEP_S) {
    const kind = weatherAt(w.weatherPlan, w.time + s, then).kind;
    if (kind === now || (!ROUGH.has(kind) && !ROUGH.has(now)) || weatherAt(w.weatherPlan, w.time + s + 30, then).kind === now) continue;
    return { text: ROUGH.has(kind) ? told(SKY[kind]) : phrase`${told(SKY[now])} ends`, inS: s };
  }
  return null;
}
export const inWords = (s: number): string => (s < 50 ? phrase`in ${Math.round(s / 10) * 10} s` : phrase`in ${Math.max(1, Math.round(s / 60))} min`);

export class Sky {
  private at = -1e9;
  private seed = NaN;
  soon: Change | null = null;
  tick(w: WorldState) {
    if (Math.abs(w.time - this.at) < 5 && this.seed === w.weatherPlan.seed) return;
    this.at = w.time;
    this.seed = w.weatherPlan.seed;
    this.soon = forecast(w);
  }
}
export const sightText = (w: WorldState, at: { x: number; z: number }): string | null => { const m = sightRange(w.weather, dustAt(w.weatherPlan, w.weather, at.x, at.z)); return m > 2500 ? null : phrase`Visibility ${Math.round(m / 50) * 50} m`; };
