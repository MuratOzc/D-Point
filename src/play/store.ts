import type { RadioMode } from '../sound/radio/index.ts';
import { hideSwears } from '../core/swears.ts';
import type { BattleSize, BotFill, LobbyInfo } from '../core/types/lobby.ts';
import type { Era, MapId, Team, VehicleId } from '../core/types/ids.ts';
import type { HitReport } from '../core/types/hits.ts';
import type { Spam } from '../core/types/input.ts';
import type { Dress, Paints, VehicleLook } from '../core/types/state.ts';
import type { VehicleDef } from '../core/types/vehicles.ts';
import { cleanPaints } from '../content/paints.ts';
import { getDef, roster } from '../content/index.ts';
import { cleanDress, cleanLook } from '../content/looks.ts';
import { isMapId } from '../world/maps/list.ts';
import type { NetStatus } from '../net/client.ts';
import type { Ballot } from '../net/protocol.ts';
import { cleanGraphics, preset, type Graphics } from '../view/gpu/quality.ts';
import type { Difficulty } from '../battle/bots/index.ts';
import { SIDE_MAX } from '../battle/match/size.ts';
import { cleanMix, lightMix } from '../battle/ammo.ts';
import type { MouseState } from './input/Grip.ts';
import { applyKeys, cleanGrasps, cleanKeys, noChoice, type GraspChoice, type KeyChoice } from './input/keys.ts';
import { applyPad, cleanPad, type PadKind } from './input/pad/layout.ts';
import { isDaytime, isWeatherKind, type Daytime, type WeatherChoice } from '../world/weather.ts';
import { LANGS, detectLang, setLang, type Lang } from '../words/index.ts';

export type Screen = 'menu' | 'solo' | 'online' | 'hangar' | 'loading' | 'deploy' | 'battle' | 'results';
export type TeamPalette = 'standard' | 'wide';
export interface Settings {
  master: number; engines: number; combat: number; ui: number;
  sensitivity: number; sightSensitivity: number; invertPitch: boolean;
  graphics: Graphics; fov: number; hitcam: boolean; killCam: boolean; showFps: boolean;
  teamColours: TeamPalette; tips: boolean; language: Lang;
  fullScreen: boolean;
  radioVoices: RadioMode;
  shake: number;
  keys: KeyChoice;
  grasps: GraspChoice;
  reverse: 'nose' | 'car';
  cleanWords: boolean;
  /** Whether reports on how the game runs may be sent. 'ask' until the player has chosen. */
  reports: 'ask' | 'yes' | 'off';
  padSensitivity: number; padSightSensitivity: number; padInvert: boolean; padInvertPitch: boolean; rumble: number;
  padKeys: KeyChoice; padGrasps: GraspChoice;
}
export interface SoloSetup { map: MapId; era: Era; sleds?: boolean; home?: MapId; countries?: boolean; difficulty: Difficulty; own: number; foes: number; weather: WeatherChoice; daytime: Daytime; }
export interface VehicleLoad { mix?: number[]; last?: number[]; stores?: 'guns' | 'full'; }
export type Loads = Partial<Record<VehicleId, VehicleLoad>>;
export interface ClientState {
  screen: Screen;
  callsign: string;
  settings: Settings;
  solo: SoloSetup;
  look: Dress;
  paints: Paints;
  loads: Loads;
  escOpen: boolean;
  mouse: MouseState;
  pad: PadKind | null;
  touch: boolean;
  scoreboard: boolean;
  mapMode: 'off' | 'map' | 'artillery';
  loading: { label: string; f: number } | null;
  changing: { f: number; held: boolean } | null;
  eased: string | null;
  slow: number | null;
  battlefield: MapId;
  netStatus: NetStatus;
  lobbies: LobbyInfo[];
  lobby: { id: string; name: string; host: boolean; private: boolean; invite: string; team: Team | 'auto'; max: number; size?: BattleSize; bots: BotFill } | null;
  ballot: Ballot | null;
  waits: Partial<Record<Spam, number>>;
  toast: string | null;
  dusk: boolean;
  pictureLost: boolean;
  mending: boolean;
  hangarOut: boolean;
  hangars: number;
  drilling: VehicleId | null;
  rehearsal: boolean;
  lastDeath: HitReport | null;
  filmed: boolean;
  fps: number;
}
const KEY = 'hulldown.v1';
const defaults: ClientState = {
  screen: 'menu', callsign: '', escOpen: false, mouse: 'free', pad: null, touch: false, scoreboard: false, mapMode: 'off', loading: null, changing: null, eased: null, slow: null, battlefield: 'valley', netStatus: 'offline', lobbies: [], lobby: null, ballot: null, waits: {}, toast: null, dusk: false, pictureLost: false, mending: false, hangarOut: false, hangars: 0, drilling: null, rehearsal: false, lastDeath: null, filmed: false, fps: 0,
  settings: { master: 0.45, engines: 0.5, combat: 0.8, ui: 0.6, sensitivity: 1, sightSensitivity: 1, invertPitch: false, graphics: { ...preset('high'), preset: 'auto' }, fov: 62, hitcam: true, killCam: true, showFps: false, teamColours: 'standard', tips: true, language: detectLang(), fullScreen: false, radioVoices: 'all', shake: 1, keys: noChoice(), grasps: {}, reverse: 'nose', cleanWords: true, reports: 'ask', padSensitivity: 1, padSightSensitivity: 1, padInvert: false, padInvertPitch: false, rumble: 1, padKeys: noChoice(), padGrasps: {} },
  solo: { map: 'valley', era: 'ww2', difficulty: 'regular', own: 12, foes: 12, weather: 'changing', daytime: 'afternoon', countries: true },
  look: { foliage: 0, decal: null },
  paints: {},
  loads: {},
};
const LIMITS: Partial<Record<keyof Settings, readonly [number, number]>> = { master: [0, 1], engines: [0, 1], combat: [0, 1], ui: [0, 1], sensitivity: [0.2, 3], sightSensitivity: [0.2, 3], fov: [50, 90], shake: [0, 1], padSensitivity: [0.2, 3], padSightSensitivity: [0.2, 3], rumble: [0, 1] };
/** 'on' must not come back for reports: browsers still hold it from players who agreed to send less. */
const CHOICES: Partial<Record<keyof Settings, readonly string[]>> = { teamColours: ['standard', 'wide'], language: LANGS, radioVoices: ['all', 'team', 'off'], reverse: ['nose', 'car'], reports: ['ask', 'yes', 'off'] };
export function cleanSettings(raw: unknown): Settings {
  const s = (typeof raw === 'object' && raw ? raw : {}) as Record<string, unknown>, out: Record<string, unknown> = { ...defaults.settings };
  for (const key of Object.keys(out) as (keyof Settings)[]) {
    if (key === 'graphics') { out.graphics = cleanGraphics(s.graphics, s.quality); continue; }
    if (key === 'keys') { out.keys = cleanKeys(s.keys); continue; }
    if (key === 'grasps' || key === 'padGrasps') { out[key] = cleanGrasps(s[key]); continue; }
    if (key === 'padKeys') { out.padKeys = cleanPad(s.padKeys); continue; }
    const v = s[key], lim = LIMITS[key], list = CHOICES[key];
    if (typeof v !== typeof out[key] || (lim && !Number.isFinite(v)) || (list && !list.includes(v as string))) continue;
    out[key] = lim ? Math.min(lim[1], Math.max(lim[0], v as number)) : v;
  }
  return out as unknown as Settings;
}
export function cleanSolo(raw: (Partial<SoloSetup> & { botsPerTeam?: number }) | undefined): SoloSetup {
  const { botsPerTeam = defaults.solo.own, ...given } = raw ?? {}, s = { ...defaults.solo, own: botsPerTeam, foes: botsPerTeam, ...given };
  const size = (n: number, least: number) => (Number.isFinite(n) ? Math.min(SIDE_MAX, Math.max(least, Math.round(n))) : defaults.solo.own);
  return { ...s, own: size(s.own, 1), foes: size(s.foes, 0), map: s.sleds && isMapId(s.home) ? s.home : isMapId(s.map) ? s.map : defaults.solo.map, sleds: false, countries: s.countries !== false, weather: isWeatherKind(s.weather) ? s.weather : 'changing', daytime: isDaytime(s.daytime) ? s.daytime : defaults.solo.daytime };
}
export function cleanLoads(raw: unknown): Loads {
  const out: Loads = {}, r = (typeof raw === 'object' && raw ? raw : {}) as Record<string, Partial<VehicleLoad> | null>;
  for (const { id } of [...roster('ww2'), ...roster('modern')]) {
    const l = r[id];
    if (!l || typeof l !== 'object') continue;
    const def = getDef(id), mix = cleanMix(def, l.mix), last = cleanMix(def, l.last);
    out[id] = { ...(mix && { mix }), ...(last && { last }), ...((l.stores === 'guns' || l.stores === 'full') && { stores: l.stores }) };
  }
  return out;
}
export function dropLightLoads(loads: Loads): Loads {
  return Object.fromEntries(Object.entries(loads).map(([id, { mix, ...rest }]) => {
    const def = getDef(id as VehicleId), light = def.kind === 'ground' && mix?.join() === lightMix(def).join();
    return [id, { ...rest, ...(mix && !light && { mix }) }];
  }));
}
export const KEYS_REV = 2;
export function dropOldKeys(settings: Settings, rev: unknown): Settings {
  return rev === KEYS_REV ? settings : { ...settings, keys: noChoice(), grasps: {}, padKeys: noChoice(), padGrasps: {} };
}
function load(): ClientState {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<ClientState> & { fullLoads?: boolean; keysRev?: number }, loads = cleanLoads(s.loads);
    return { ...defaults, callsign: typeof s.callsign === 'string' ? s.callsign : '', settings: dropOldKeys(cleanSettings(s.settings), s.keysRev), solo: cleanSolo(s.solo), look: cleanDress(s.look, 'ground'), paints: cleanPaints(s.paints, [...roster('ww2'), ...roster('modern')].map((d) => d.id)), loads: s.fullLoads ? loads : dropLightLoads(loads) };
  } catch { return { ...defaults }; }
}
let state = load();
const applyHands = ({ keys, grasps, padKeys, padGrasps, language }: Settings) => { setLang(language); applyKeys(keys, grasps); applyPad(padKeys, padGrasps); };
applyHands(state.settings);
const subs = new Set<() => void>();
export const store = {
  get: (): ClientState => state,
  set(patch: Partial<ClientState>): void {
    state = { ...state, ...patch };
    if (patch.settings) applyHands(patch.settings);
    if ('callsign' in patch || 'settings' in patch || 'solo' in patch || 'look' in patch || 'paints' in patch || 'loads' in patch) {
      try { localStorage.setItem(KEY, JSON.stringify({ callsign: state.callsign, settings: state.settings, solo: state.solo, look: state.look, paints: state.paints, loads: state.loads, fullLoads: true, keysRev: KEYS_REV })); } catch { }
    }
    for (const f of subs) f();
  },
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
};
export const lookOf = (def: VehicleDef): VehicleLook => cleanLook({ ...state.look, paint: state.paints[def.id] }, def);
export const shown = (text: string): string => (state.settings.cleanWords ? hideSwears(text) : text);
export const waitS = (what: Spam): number => Math.max(0, Math.ceil(((state.waits[what] ?? 0) - performance.now()) / 1000));
export const startWait = (what: Spam, s: number): void => { store.set({ waits: { ...state.waits, [what]: performance.now() + s * 1000 } }); };
