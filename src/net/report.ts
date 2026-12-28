import type { MapId } from '../core/types/ids.ts';
import type { WeatherKind } from '../core/types/weather.ts';
import { isMapId } from '../world/maps/list.ts';
import { isWeatherKind } from '../world/weather.ts';

export const REPORT_DAYS = 90;
export const BROWSERS = ['chrome', 'edge', 'firefox', 'safari', 'opera', 'samsung', 'other'] as const;
export const SYSTEMS = ['windows', 'mac', 'linux', 'android', 'ios', 'other'] as const;
export const REPORT_ENDS = ['over', 'left', 'cut', 'loading', 'menu'] as const;
const STEPS = ['phone', 'low', 'medium', 'high', 'ultra'] as const, CHOICES = ['auto', 'set', 'custom'] as const, MODES = ['solo', 'online', 'drill'] as const;
export const FAULTS_MAX = 4, FAULT_LEN = 200;

export interface Device { card: string; browser: (typeof BROWSERS)[number]; system: (typeof SYSTEMS)[number]; phone: boolean; threads: number | null; }
/** How well the game ran for somebody. It must never say who that was. */
export interface Report extends Device {
  version: string;
  end: (typeof REPORT_ENDS)[number];
  map: MapId | null;
  mode: (typeof MODES)[number] | null;
  weather: WeatherKind | null;
  vehicles: number | null;
  quality: (typeof STEPS)[number];
  choice: (typeof CHOICES)[number];
  cap: number;
  /** Millions of pixels: the window and what is drawn of it. */
  window: number; drawn: number;
  minutes: number;
  fps: number | null;
  /** Frames a second in the slowest hundredth of the frames. */
  low: number | null;
  freezes: number;
  workMs: number | null; gpuMs: number | null;
  loadS: number | null;
  lost: number;
  faults: string[];
}

const oneOf = <T extends string>(list: readonly T[], v: unknown): T | undefined => list.find((x) => x === v);
const number = (v: unknown, max: number, digits = 0): number | undefined => (typeof v === 'number' && v >= 0 && v <= max ? Number(v.toFixed(digits)) : undefined);
const orNull = <T>(v: unknown, read: (v: unknown) => T | undefined): T | null | undefined => (v === null ? null : read(v));
const address = /\b\d{1,3}(\.\d{1,3}){3}\b|\b[\da-f]{0,4}(:[\da-f]{0,4}){3,7}\b/gi;
/** Links are cut to the file: an invitation names a lobby. */
export const plainFault = (s: string): string => s.replace(/\bhttps?:\/\/[^\s/]+(\/[^\s?#:)]*)?(\?[^\s:)]*)?(#[^\s:)]*)?/g, (_, path?: string) => path?.split('/').at(-1) || '(page)').replace(address, '(address)').replace(/\s+/g, ' ').trim().slice(0, FAULT_LEN);

export function cleanReport(raw: unknown): Report | null {
  if (typeof raw !== 'object' || !raw || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>, words = (v: unknown, like: RegExp) => (typeof v === 'string' && like.test(v) ? v : undefined);
  const out: { [K in keyof Report]: Report[K] | undefined } = {
    version: words(r.version, /^[\w .+-]{1,40}$/), card: words(r.card, /^[\w -]{2,40}$/), browser: oneOf(BROWSERS, r.browser), system: oneOf(SYSTEMS, r.system), phone: typeof r.phone === 'boolean' ? r.phone : undefined, threads: orNull(r.threads ?? null, (v) => number(v, 1024)),
    end: oneOf(REPORT_ENDS, r.end), map: orNull(r.map, (v) => (isMapId(v) ? v : undefined)), mode: orNull(r.mode, (v) => oneOf(MODES, v)), weather: orNull(r.weather, (v) => (isWeatherKind(v) ? v : undefined)), vehicles: orNull(r.vehicles, (v) => number(v, 200)),
    quality: oneOf(STEPS, r.quality), choice: oneOf(CHOICES, r.choice), cap: number(r.cap, 1000), window: number(r.window, 100, 1), drawn: number(r.drawn, 100, 1),
    minutes: number(r.minutes, 1440), fps: orNull(r.fps, (v) => number(v, 1000)), low: orNull(r.low, (v) => number(v, 1000)), freezes: number(r.freezes, 1e5), workMs: orNull(r.workMs, (v) => number(v, 5000, 1)), gpuMs: orNull(r.gpuMs, (v) => number(v, 5000, 1)), loadS: orNull(r.loadS, (v) => number(v, 3600)),
    lost: number(r.lost, 1000), faults: Array.isArray(r.faults) && r.faults.length <= FAULTS_MAX && r.faults.every((f) => typeof f === 'string') ? r.faults.map(plainFault) : undefined,
  };
  return Object.values(out).includes(undefined) ? null : out as Report;
}
