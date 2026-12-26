import { Quaternion, Vector3 } from 'three';
import { clamp } from '../core/math.ts';
import { RADIO_MSGS } from '../core/types/input.ts';
import type { Blocs, Era, MapId, Team, VehicleId, V3 } from '../core/types/ids.ts';
import type { BotFill, LobbyInfo } from '../core/types/lobby.ts';
import type { ControlInput, PlayerAction, SpawnOptions, Spam } from '../core/types/input.ts';
import type { FlapSetting, MatchPhase, PlayerState, VehicleState, Crater, SmokeCloud, WeaponState } from '../core/types/state.ts';
import type { HitOutcome } from '../core/types/hits.ts';
import type { ShellDef } from '../core/types/weapons.ts';
import type { SimEvent, SurfaceKind } from '../core/types/events.ts';
import type { WeatherPlan } from '../core/types/weather.ts';
import { AIR_IDS, GROUND_IDS, getDef, roster } from '../content/index.ts';
import { cleanLook } from '../content/looks.ts';
import { isMapId } from '../world/maps/list.ts';
import { eraIndices, freshParts, setEraSpent } from '../battle/damage/index.ts';
import { isStore, neutralInput } from '../battle/match/index.ts';
import type { BotTask } from '../battle/bots/index.ts';
import { readIds, writeIds } from './ids.ts';
import { fromSteps, readSteps, toSteps, writeSteps, type Steps } from './poses.ts';
import type { Wish } from './sides.ts';
import { ByteReader, ByteWriter, TIME_HZ } from './wire.ts';

export const PROTOCOL = 12;
export const SNAP_HZ = 30;
export const INPUT_HZ = 30;
export const RESUME_S = 30;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 24;
export const MAX_CLIENT_BYTES = 4096;
export const NAME_LEN = 18;
export const LOBBY_NAME_LEN = 32;
export const CHAT_LEN = 160;
export const NO_SLOT = 255;

export type ClientMsg =
  | { t: 'hello'; v: number; data: number; name: string; who: string | null }
  | { t: 'name'; name: string }
  | { t: 'list' }
  | { t: 'join'; lobby: string; token: string | null; side: Wish; by: string | null }
  | { t: 'create'; name: string; era: Era; sleds?: boolean; countries?: boolean; max: number; map: MapId | null; private: boolean; bots: BotFill }
  | { t: 'side'; side: Wish }
  | { t: 'kick'; player: string }
  | { t: 'vote'; map: MapId }
  | { t: 'leave' }
  | { t: 'ready'; match: number }
  | { t: 'spawn'; req: number; def: VehicleId; opts: SpawnOptions }
  | { t: 'take'; req: number; vehicle: number }
  | { t: 'act'; a: PlayerAction }
  | { t: 'crush'; ids: number[] };

export interface LobbySeat { id: string; name: string; host: boolean; private: boolean; origin: string | null; me: string; max: number; bots: BotFill; side: Team; note?: string; }
export interface OfferWire { id: number; rounds: number; fuel?: number; task: BotTask; site?: string; }
export interface Ballot { maps: MapId[]; votes: number[]; mine: MapId | null; }
export type PlayerWire = Partial<PlayerState> & { id: string };
export type Changes<T> = { [K in keyof T]?: T[K] | null };
export type StatChange = Changes<Omit<StatWire, 'own'>> & { id: number; own?: Changes<NonNullable<StatWire['own']>> };
export interface WorldWire {
  tickets: [number, number];
  clock: number;
  phase: MatchPhase;
  winner: Team | null;
  end: 'tickets' | 'nuke' | 'time' | null;
  zones: [control: number, owner: Team | null, blueIn: number, redIn: number][];
}
export interface StatWire {
  id: number;
  alive: boolean;
  diedAt: number;
  cause: VehicleState['deathCause'];
  fire: number;
  mods: number[];
  aw: number;
  spot: number;
  inv: number;
  crew?: number[];
  era?: number[];
  stores?: [weapon: number, ammo: number[], muzzle: number][];
  tow?: [number, number, V3, V3];
  own?: {
    weapons: { ammo: number[]; loaded: number; next: number; ready: number; total: number; mag: number; muzzle: number; salvo?: number }[];
    repair: [kind: VehicleState['repair']['kind'], until: number, total: number];
    fpe: number; smoke: number; flares: number;
    fuel?: number;
    service?: [number, number, number, number];
    range: number | null;
    lock: [number, number] | null;
  };
}
export interface VehicleWire {
  id: number; slot: number; def: VehicleId; player: string; name: string; team: Team; born: number; gear: boolean; flaps?: [at: number, set: FlapSetting];
  look?: [number, string | null];
  pose: PoseArray;
  stat: StatWire;
  wheel?: { throttle: number; steer: number; brake: boolean; aim: V3; lagS: number };
}
export type PoseArray = number[];
export type ShellRef = number | ShellDef;
export interface ShellWire { id: number; ref: ShellRef; owner: number; team: Team; pos: V3; vel: V3; age: number; target: number | null; }

export type ServerMsg =
  | { t: 'hi'; v: number }
  | { t: 'refuse'; reason: string; fatal: boolean }
  | { t: 'lobbies'; list: LobbyInfo[] }
  | { t: 'lobby'; l: LobbySeat }
  | { t: 'ballot'; b: Ballot }
  | { t: 'match'; match: number; lobby: string; me: string; token: string; map: MapId; seed: number; era: Era; sleds?: boolean; blocs?: Blocs; weather: WeatherPlan; stake: number; lastsS: number; resumed: boolean }
  | {
    t: 'init'; at: number; match: number; world: WorldWire; players: PlayerWire[]; vehicles: VehicleWire[]; shells: ShellWire[];
    smokes: SmokeCloud[]; craters: Crater[]; destroyed: string; burning: [number, number][]; defs: [number, ShellDef][];
  }
  | { t: 'w'; at: number; w: Changes<WorldWire> }
  | { t: 'p'; at: number; list: PlayerWire[]; gone?: string[] }
  | { t: 'v+'; at: number; v: VehicleWire }
  | { t: 'v-'; at: number; ids: number[] }
  | { t: 'driver'; at: number; id: number; player: string; name: string }
  | { t: 'offer'; list: OfferWire[] | null }
  | { t: 's'; at: number; list: StatChange[] }
  | { t: 'ev'; at: number; e: unknown[] }
  | { t: 'def'; list: [number, ShellDef][] }
  | { t: 'spawnFail'; req: number; reason: string }
  | { t: 'fix'; n: number; id: number; pose: PoseArray; hard: boolean }
  | { t: 'wait'; what: Spam; s: number }
  | { t: 'left' };

const shells: ShellDef[] = [], shellIndex = new Map<ShellDef, number>();
let hash = 2166136261;
for (const era of ['ww2', 'modern'] as const) {
  for (const d of roster(era)) {
    const all = d.weapons.flatMap((w) => w.ammo.map((a) => a.shell));
    if (d.kind === 'air') for (const t of d.turrets ?? []) all.push(t.shell);
    for (const s of all) if (!shellIndex.has(s)) { shellIndex.set(s, shells.length); shells.push(s); }
    const key = [d.id, d.crew.length, ...d.modules.map((m) => m.id), ...d.weapons.flatMap((w) => [w.id, w.kind, ...w.ammo.flatMap((a) => [a.count, a.shell.id, a.shell.type])])].join();
    for (const c of key) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619) >>> 0;
  }
}
/** Fingerprint of the roster; client and server must agree or indices would be wrong. Literal ids only: computed numbers differ in the last bit between engines. */
export const DATA_HASH = hash;

export const DYNAMIC_REF = 0x8000;
export class ShellTable {
  readonly dynamic = new Map<number, ShellDef>();
  private readonly ids = new Map<string, number>();
  onNew: ((ref: number, def: ShellDef) => void) | null = null;
  ref(def: ShellDef): number {
    const i = shellIndex.get(def);
    if (i !== undefined) return i;
    const key = JSON.stringify(def);
    let r = this.ids.get(key);
    if (r === undefined) {
      const same = shells.findIndex((s) => s.id === def.id && JSON.stringify(s) === key);
      r = same >= 0 ? same : DYNAMIC_REF + this.dynamic.size;
      this.ids.set(key, r);
      if (same < 0) { this.dynamic.set(r, def); this.onNew?.(r, def); }
    }
    return r;
  }
  add(ref: number, def: ShellDef) { this.dynamic.set(ref, def); }
  get(ref: number): ShellDef | null { return (ref >= DYNAMIC_REF ? this.dynamic.get(ref) : shells[ref]) ?? null; }
}

const JUNK = /[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Zl}\p{Zp}\u115f\u1160\u3164\uffa0]/gu;
export const cleanText = (v: unknown, max: number): string => {
  if (typeof v !== 'string') return '';
  const s = v.slice(0, max * 8).normalize('NFKC').replace(/[\r\n\t]/g, ' ').replace(JUNK, '').replace(/\p{M}{3,}/gu, '').replace(/\s+/g, ' ').trim();
  return [...s].slice(0, max).join('').trim();
};
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const int = (v: unknown, a: number, b: number) => (typeof v === 'number' && Number.isInteger(v) && v >= a && v <= b ? v : null);
const num = (v: unknown, a: number, b: number) => (typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b ? v : null);
const RADIO = new Set<string>(RADIO_MSGS);
const VEHICLES = new Set<string>([...GROUND_IDS.ww2, ...GROUND_IDS.modern, ...AIR_IDS.ww2, ...AIR_IDS.modern]);
export const CRUSH_MAX = 64;
const LOBBY_ID = /^[\w-]{1,24}$/, PLAYER_ID = /^p\d{1,9}$/;
export interface InviteLink { lobby: string; by: string | null; }
export function invitedTo(search: string): InviteLink | null {
  const q = new URLSearchParams(search), lobby = q.get('join'), by = q.get('by');
  return lobby && LOBBY_ID.test(lobby) ? { lobby, by: by && PLAYER_ID.test(by) ? by : null } : null;
}
export const inviteQuery = (l: InviteLink): string => `/?join=${l.lobby}${l.by ? `&by=${l.by}` : ''}`;
const wish = (v: unknown): Wish => (v === 'blue' || v === 'red' ? v : 'auto');
const FILLS: readonly BotFill[] = ['off', 'easy', 'mixed', 'hard'];
const BARE = new Set(['repair', 'extinguish', 'smoke', 'range', 'flares', 'gear', 'flaps', 'tow', 'lock', 'bail']);

export function parseAction(v: unknown): PlayerAction | null {
  const a = obj(v);
  if (!a || typeof a.type !== 'string') return null;
  if (BARE.has(a.type)) return { type: a.type } as PlayerAction;
  switch (a.type) {
    case 'selectWeapon': { const weapon = int(a.weapon, 0, 31); return weapon === null ? null : { type: 'selectWeapon', weapon }; }
    case 'salvo': { const weapon = int(a.weapon, 0, 31), count = int(a.count, 1, 200); return weapon === null || count === null ? null : { type: 'salvo', weapon, count }; }
    case 'selectAmmo': { const weapon = int(a.weapon, 0, 31), ammo = int(a.ammo, 0, 15); return weapon === null || ammo === null ? null : { type: 'selectAmmo', weapon, ammo }; }
    case 'scout': { const targetId = int(a.targetId, 0, 1e9); return targetId === null ? null : { type: 'scout', targetId }; }
    case 'artillery': case 'ping': { const x = num(a.x, -2e4, 2e4), z = num(a.z, -2e4, 2e4); return x === null || z === null ? null : { type: a.type, x, z }; }
    case 'radio': return typeof a.msg === 'string' && RADIO.has(a.msg) ? ({ type: 'radio', msg: a.msg } as PlayerAction) : null;
    case 'chat': { const text = cleanText(a.text, CHAT_LEN); return text ? { type: 'chat', text, teamOnly: a.teamOnly === true } : null; }
    default: return null;
  }
}
export function parseClientMsg(raw: string): ClientMsg | null {
  let j: unknown;
  try { j = JSON.parse(raw); } catch { return null; }
  const m = obj(j);
  if (!m) return null;
  switch (m.t) {
    case 'hello': return { t: 'hello', v: int(m.v, 0, 1e6) ?? -1, data: num(m.data, 0, 2 ** 32) ?? -1, name: cleanText(m.name, NAME_LEN), who: typeof m.who === 'string' && /^[\w-]{16,40}$/.test(m.who) ? m.who : null };
    case 'name': return { t: 'name', name: cleanText(m.name, NAME_LEN) };
    case 'list': return { t: 'list' };
    case 'leave': return { t: 'leave' };
    case 'join': {
      if (typeof m.lobby !== 'string' || !LOBBY_ID.test(m.lobby)) return null;
      return { t: 'join', lobby: m.lobby, token: typeof m.token === 'string' && /^[\w-]{16,64}$/.test(m.token) ? m.token : null, side: wish(m.side), by: typeof m.by === 'string' && PLAYER_ID.test(m.by) ? m.by : null };
    }
    case 'create': {
      if ((m.era !== 'ww2' && m.era !== 'modern') || (m.map !== null && !isMapId(m.map))) return null;
      const max = num(m.max, -1e6, 1e6);
      return max === null ? null : { t: 'create', name: cleanText(m.name, LOBBY_NAME_LEN), era: m.sleds === true ? 'ww2' : m.era, ...(m.sleds === true && { sleds: true }), ...(m.countries === true && { countries: true }), max: clamp(Math.round(max), MIN_PLAYERS, MAX_PLAYERS), map: m.map, private: m.private === true, bots: FILLS.includes(m.bots as BotFill) ? (m.bots as BotFill) : 'mixed' };
    }
    case 'side': return { t: 'side', side: wish(m.side) };
    case 'take': { const req = int(m.req, 0, 1e9), vehicle = int(m.vehicle, 1, 2 ** 24); return req === null || vehicle === null ? null : { t: 'take', req, vehicle }; }
    case 'kick': return typeof m.player === 'string' && PLAYER_ID.test(m.player) ? { t: 'kick', player: m.player } : null;
    case 'vote': return isMapId(m.map) ? { t: 'vote', map: m.map } : null;
    case 'ready': { const match = int(m.match, 0, 1e9); return match === null ? null : { t: 'ready', match }; }
    case 'spawn': {
      const o = obj(m.opts), req = int(m.req, 0, 1e9);
      if (!o || req === null || typeof m.def !== 'string' || !VEHICLES.has(m.def)) return null;
      const point = o.point === 'air' || o.point === 'runway' ? o.point : int(o.point, 0, 2);
      const ammo = Array.isArray(o.ammo) && o.ammo.length <= 8 ? o.ammo.map((n) => int(n, 0, 1e5)) : undefined;
      if (point === null || (o.ammo !== undefined && !ammo) || ammo?.includes(null)) return null;
      return { t: 'spawn', req, def: m.def as VehicleId, opts: { point, ...(ammo ? { ammo: ammo as number[] } : {}), ...(o.stores === 'guns' ? { stores: 'guns' } : {}), ...(o.nuke === true ? { nuke: true } : {}), ...(o.look ? { look: cleanLook(o.look, getDef(m.def as VehicleId).kind) } : {}) } };
    }
    case 'act': { const a = parseAction(m.a); return a && { t: 'act', a }; }
    case 'crush': {
      const ids = Array.isArray(m.ids) && m.ids.length <= CRUSH_MAX ? m.ids.map((n) => int(n, 0, 1e6)) : [];
      return ids.length && !ids.includes(null) ? { t: 'crush', ids: ids as number[] } : null;
    }
    default: return null;
  }
}

export const C_INPUT = 1, S_SNAP = 2, S_BREAK = 3;
export interface Pose {
  pos: Vector3; quat: Quaternion; vel: Vector3; angVel: Vector3;
  turretYaw: number; gunPitch: number; trackL: number; trackR: number; rpm: number; gear: number; grounded: boolean;
  throttle: number; afterburner: boolean; gLoad: number; aoa: number; stick: Vector3; gearDown: boolean; flaps?: number; flapsSet?: FlapSetting; gEffect: number; spread: number;
}
export const newPose = (): Pose => ({
  pos: new Vector3(), quat: new Quaternion(), vel: new Vector3(), angVel: new Vector3(), turretYaw: 0, gunPitch: 0, trackL: 0, trackR: 0, rpm: 0, gear: 0,
  grounded: true, throttle: 0, afterburner: false, gLoad: 1, aoa: 0, stick: new Vector3(), gearDown: false, gEffect: 0, spread: 0,
});
export const copyPose = <T extends Pose>(to: T, a: Pose): T => {
  to.pos.copy(a.pos); to.quat.copy(a.quat); to.vel.copy(a.vel); to.angVel.copy(a.angVel); to.stick.copy(a.stick);
  to.turretYaw = a.turretYaw; to.gunPitch = a.gunPitch; to.trackL = a.trackL; to.trackR = a.trackR; to.rpm = a.rpm; to.gear = a.gear; to.grounded = a.grounded;
  to.throttle = a.throttle; to.afterburner = a.afterburner; to.gLoad = a.gLoad; to.aoa = a.aoa; to.gearDown = a.gearDown; to.flaps = a.flaps; to.flapsSet = a.flapsSet; to.gEffect = a.gEffect; to.spread = a.spread;
  return to;
};
export interface InputPacket {
  fix: number;
  vehicle: number;
  view: number;
  stamp: number;
  input: ControlInput;
  pose: Pose;
  fate: Fate;
  shot: boolean;
}
export type Fate = 'crash' | 'breakup' | 'drowned' | null;
const FATES: Fate[] = [null, 'crash', 'breakup', 'drowned'];
const cw = new ByteWriter();
export function encodeInput(k: InputPacket, air: boolean): Uint8Array<ArrayBuffer> {
  const w = cw.reset(), i = k.input;
  w.u8(C_INPUT);
  w.u8(k.fix);
  w.u24(k.vehicle);
  w.time(Math.max(0, k.view));
  w.u24(k.stamp & 0xffffff);
  w.u8((i.fire ? 1 : 0) | (i.fireSecondary ? 2 : 0) | (i.brake ? 4 : 0) | (i.freeLook ? 8 : 0) | (FATES.indexOf(k.fate) << 4) | (k.shot ? 64 : 0));
  w.i8(i.throttle * 100); w.i8(i.steer * 127);
  w.i16(i.aim.x * 32767); w.i16(i.aim.y * 32767); w.i16(i.aim.z * 32767);
  w.i8(i.pitch * 127); w.i8(i.roll * 127); w.i8(i.yaw * 127);
  w.u16(i.zeroM);
  w.u8(clamp(k.pose.spread, 0, 25) * 10);
  w.i8(k.pose.gEffect * 127);
  writeSteps(w, toSteps(k.pose, air));
  w.align();
  return w.finish();
}
export function decodeInput(b: ArrayBuffer | Uint8Array): (InputPacket & { air: boolean }) | null {
  try {
    const r = new ByteReader(b);
    if (r.u8() !== C_INPUT) return null;
    const fix = r.u8(), vehicle = r.u24(), view = r.time(), stamp = r.u24(), f = r.u8(), input = neutralInput(), pose = newPose();
    input.fire = (f & 1) !== 0; input.fireSecondary = (f & 2) !== 0; input.brake = (f & 4) !== 0; input.freeLook = (f & 8) !== 0;
    input.throttle = clamp(r.i8() / 100, -1, 1.1); input.steer = clamp(r.i8() / 127, -1, 1);
    input.aim.set(r.i16(), r.i16(), r.i16());
    if (input.aim.lengthSq() < 1) input.aim.set(0, 0, 1);
    input.aim.normalize();
    input.pitch = r.i8() / 127; input.roll = r.i8() / 127; input.yaw = r.i8() / 127;
    input.zeroM = Math.min(r.u16(), 5000);
    pose.spread = r.u8() / 10;
    pose.gEffect = r.i8() / 127;
    const air = fromSteps(readSteps(r, 0), pose);
    return r.left === 0 && f < 128 ? { fix, vehicle, view, stamp, input, pose, fate: FATES[(f >> 4) & 3]!, shot: (f & 64) !== 0, air } : null;
  } catch { return null; }
}
export const poseArray = (v: Pose): PoseArray => [...v.pos.toArray(), ...v.quat.toArray(), ...v.vel.toArray(), v.turretYaw, v.gunPitch, v.throttle].map((x) => Math.round(x * 1e5) / 1e5);
export function applyPoseArray(v: Pose, a: PoseArray): void {
  v.pos.fromArray(a, 0); v.quat.fromArray(a, 3).normalize(); v.vel.fromArray(a, 7);
  v.turretYaw = a[10]; v.gunPitch = a[11]; v.throttle = a[12];
}

const SURFACES: (SurfaceKind | 'air')[] = ['dirt', 'grass', 'rock', 'sand', 'road', 'water', 'wood', 'concrete', 'metal', 'air', 'snow', 'brick', 'glass', 'ice'];
const OUTCOMES: HitOutcome[] = ['ricochet', 'nopen', 'pen', 'kill', 'splash', 'external'];
const enum0 = <T>(list: T[], v: T) => Math.max(0, list.indexOf(v));

export type FxRecord =
  | { k: 'shell'; id: number; def: ShellDef; ownerId: number; team: Team; weapon: number | null; pos: Vector3; vel: Vector3; age: number }
  | { k: 'shot'; ownerId: number; weapon: number; def: ShellDef; pos: V3; dir: V3 }
  | { k: 'gone'; id: number }
  | { k: 'guide'; id: number; pos: Vector3; vel: Vector3; targetId: number }
  | { k: 'event'; e: Extract<SimEvent, { t: 'impact' | 'armorHit' | 'explosion' | 'flare' }> };
const FX = { shell: 1, shot: 2, gone: 3, guide: 4, impact: 5, armorHit: 6, explosion: 7, flare: 8 };
const at3 = (p: V3) => ({ x: p[0], y: p[1], z: p[2] });
const SHELL_V = 12;

export function encodeFx(r: FxRecord, table: ShellTable): Uint8Array<ArrayBuffer> {
  const w = new ByteWriter();
  switch (r.k) {
    case 'shell':
      w.u8(FX.shell); w.u24(r.id); w.u16(table.ref(r.def)); w.u24(Math.max(0, r.ownerId)); w.u8((r.team === 'blue' ? 1 : 0) | (r.weapon === null ? 0 : 2 | (r.weapon << 2)));
      w.position(r.pos); w.velocity(r.vel, SHELL_V); w.u8(r.age * 1000);
      break;
    case 'shot': w.u8(FX.shot); w.u24(r.ownerId); w.u8(r.weapon); w.u16(table.ref(r.def)); w.position(at3(r.pos)); w.dir8(...r.dir); break;
    case 'gone': w.u8(FX.gone); w.u24(r.id); break;
    case 'guide': w.u8(FX.guide); w.u24(r.id); w.position(r.pos); w.velocity(r.vel, SHELL_V); w.u24(Math.max(0, r.targetId)); break;
    case 'event': {
      const e = r.e;
      w.u8(FX[e.t]);
      w.position(at3(e.pos));
      if (e.t === 'impact') { w.dir8(...e.normal); w.dir8(...e.dir); w.u16(table.ref(e.shell)); w.u8(enum0(SURFACES, e.surface)); }
      else if (e.t === 'armorHit') { w.dir8(...e.normal); w.dir8(...e.dir); w.u16(table.ref(e.shell)); w.u8(enum0(OUTCOMES, e.outcome)); w.u24(e.victimId); w.u8(e.hull ? 1 : 0); for (const x of e.hull ?? []) w.i16(x * 1000); }
      else if (e.t === 'explosion') { w.f32(e.tntKg); w.u8(enum0(SURFACES, e.surface)); }
      else { w.velocity(at3(e.vel)); w.u24(e.vehicleId); }
    }
  }
  return w.finish();
}
function readFx(r: ByteReader, table: ShellTable): FxRecord | null {
  const kind = r.u8();
  if (kind === FX.shell) {
    const id = r.u24(), def = table.get(r.u16()), ownerId = r.u24(), f = r.u8(), pos = r.position(new Vector3()), vel = r.velocity(new Vector3(), SHELL_V), age = r.u8() / 1000;
    return def && { k: 'shell', id, def, ownerId, team: f & 1 ? 'blue' : 'red', weapon: f & 2 ? f >> 2 : null, pos, vel, age };
  }
  if (kind === FX.shot) {
    const ownerId = r.u24(), weapon = r.u8(), def = table.get(r.u16()), p = r.position(new Vector3()), dir = r.dir8();
    return def && { k: 'shot', ownerId, weapon, def, pos: [p.x, p.y, p.z], dir };
  }
  if (kind === FX.gone) return { k: 'gone', id: r.u24() };
  if (kind === FX.guide) return { k: 'guide', id: r.u24(), pos: r.position(new Vector3()), vel: r.velocity(new Vector3(), SHELL_V), targetId: r.u24() };
  const p = r.position(new Vector3()), pos: V3 = [p.x, p.y, p.z];
  if (kind === FX.impact) {
    const normal = r.dir8(), dir = r.dir8(), shell = table.get(r.u16()), surface = SURFACES[r.u8()] as SurfaceKind;
    return shell && { k: 'event', e: { t: 'impact', pos, normal, dir, shell, surface } };
  }
  if (kind === FX.armorHit) {
    const normal = r.dir8(), dir = r.dir8(), shell = table.get(r.u16()), outcome = OUTCOMES[r.u8()], victimId = r.u24(), hull: V3 | undefined = r.u8() ? [r.i16() / 1000, r.i16() / 1000, r.i16() / 1000] : undefined;
    return shell && { k: 'event', e: { t: 'armorHit', pos, normal, dir, shell, outcome, victimId, hull } };
  }
  if (kind === FX.explosion) return { k: 'event', e: { t: 'explosion', pos, tntKg: r.f32(), surface: SURFACES[r.u8()] } };
  if (kind === FX.flare) { const v = r.velocity(new Vector3()); return { k: 'event', e: { t: 'flare', pos, vel: [v.x, v.y, v.z], vehicleId: r.u24() } }; }
  throw new RangeError('unknown fx record');
}

const vw = new ByteWriter(), AGO_MAX = 32767;
export const stepsOf = (v: Pose, air: boolean, time: number, ago: number): Steps => toSteps(v, air, Math.round(time * TIME_HZ) - clamp(Math.round(ago * TIME_HZ), -AGO_MAX, AGO_MAX));
export function encodeVehicle(slot: number, time: number, now: Steps, base: Steps | null): Uint8Array<ArrayBuffer> {
  const w = vw.reset(), ago = Math.round(time * TIME_HZ) - now.at;
  w.u8(slot);
  w.bits(ago ? 1 : 0, 1);
  if (ago) w.bits(ago, 16);
  writeSteps(w, now, base);
  w.align();
  return w.finish();
}
export interface TimedFx { ago: number; bytes: Uint8Array; }
const sw = new ByteWriter();
export interface Echo { stamp: number; heldMs: number; dated: number; }
export function encodeSnapshot(time: number, vehicles: Uint8Array[], fx: TimedFx[], echo: Echo | null = null): Uint8Array<ArrayBuffer> {
  const w = sw.reset();
  w.u8(S_SNAP);
  w.time(time);
  w.u8(echo ? 1 : 0);
  if (echo) { w.u24(echo.stamp); w.u8(echo.heldMs); w.time(Math.max(0, echo.dated)); }
  w.u8(vehicles.length);
  for (const v of vehicles) w.bytes(v);
  w.u16(fx.length);
  for (const f of fx) { w.u8(f.ago); w.bytes(f.bytes); }
  return w.finish();
}
export interface Snapshot { time: number; echo: Echo | null; vehicles: { slot: number; at: number; pose: Pose }[]; fx: { at: number; r: FxRecord }[]; }
/** `bases` holds the last pose of every slot and must see each snapshot of the connection once, in order. */
export function decodeSnapshot(b: ArrayBuffer | Uint8Array, table: ShellTable, bases: Map<number, Steps>): Snapshot {
  const r = new ByteReader(b);
  if (r.u8() !== S_SNAP) throw new RangeError('not a snapshot');
  const time = r.time(), echo = r.u8() ? { stamp: r.u24(), heldMs: r.u8(), dated: r.time() } : null, vehicles: Snapshot['vehicles'] = [], fx: Snapshot['fx'] = [];
  for (let n = r.u8(); n > 0; n--) {
    const slot = r.u8(), ago = r.bits(1) ? (r.bits(16) << 16) >> 16 : 0, now = readSteps(r, Math.round(time * TIME_HZ) - ago, bases.get(slot)), pose = newPose();
    r.align();
    bases.set(slot, now);
    fromSteps(now, pose);
    vehicles.push({ slot, at: now.at / TIME_HZ, pose });
  }
  for (let n = r.u16(); n > 0; n--) { const ago = r.u8(), rec = readFx(r, table); if (rec) fx.push({ at: time - ago / 60, r: rec }); }
  return { time, echo, vehicles, fx };
}

type PropEvent = Extract<SimEvent, { t: 'prop' }>;
const BREAK_SPEED = 8;
export function encodeBreaks(time: number, list: PropEvent[]): Uint8Array<ArrayBuffer> {
  const groups = new Map<string, { dir: V3; ids: number[] }>();
  for (const e of list) {
    const l = Math.hypot(...e.dir) || 1, key = `${e.dir.map((v) => Math.round((v / l) * 127)).join()},${Math.round(l * BREAK_SPEED)}`, g = groups.get(key);
    if (g) g.ids.push(e.propId); else groups.set(key, { dir: e.dir, ids: [e.propId] });
  }
  const w = new ByteWriter();
  w.u8(S_BREAK);
  w.time(time);
  w.varint(groups.size);
  for (const { dir: [x, y, z], ids } of groups.values()) {
    const l = Math.hypot(x, y, z) || 1;
    w.dir8(x / l, y / l, z / l);
    w.u8(Math.min(255, Math.round(l * BREAK_SPEED)));
    writeIds(w, ids);
  }
  return w.finish();
}
export function decodeBreaks(b: ArrayBuffer | Uint8Array): { time: number; list: PropEvent[] } {
  const r = new ByteReader(b), list: PropEvent[] = [];
  if (r.u8() !== S_BREAK) throw new RangeError('not a break message');
  const time = r.time();
  for (let n = r.varint(); n > 0; n--) {
    const u = r.dir8(), l = r.u8() / BREAK_SPEED, dir: V3 = [u[0] * l, u[1] * l, u[2] * l];
    for (const propId of readIds(r)) list.push({ t: 'prop', propId, dir });
  }
  return { time, list };
}

export const compact = (v: unknown): unknown => {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : 0;
  if (Array.isArray(v)) return v.map(compact);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, compact(x)]));
  return v;
};
export const packEvent = (e: SimEvent, table: ShellTable): unknown => compact('shell' in e && e.shell ? { ...e, shell: table.ref(e.shell) } : e);
export const unpackEvent = (e: unknown, table: ShellTable): SimEvent | null => {
  const o = e as { shell?: number };
  if (typeof o.shell !== 'number') return e as SimEvent;
  const shell = table.get(o.shell);
  return shell && ({ ...o, shell } as unknown as SimEvent);
};

function alike(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (!Array.isArray(a) || !Array.isArray(b)) return JSON.stringify(a) === JSON.stringify(b);
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (!alike(a[i], b[i])) return false;
  return true;
}
export function changes<T extends object>(was: T, now: T): Changes<T> | null {
  let out: Changes<T> | null = null;
  for (const k in now) if (!alike(was[k] ?? null, now[k] ?? null)) (out ??= {} as Changes<T>)[k] = now[k] ?? null;
  for (const k in was) if (!(k in now) && was[k] !== undefined) (out ??= {} as Changes<T>)[k] = null;
  return out;
}
export function statChange(was: StatWire, now: StatWire): StatChange | null {
  const { own: a, ...x } = was, { own: b, ...y } = now, all = changes(x, y), own = a && b && changes(a, b);
  return all || own ? { ...all, id: now.id, ...(own && { own }) } : null;
}
export const applyChange = (s: StatWire, c: StatChange): StatWire => ({ ...s, ...c, own: s.own && { ...s.own, ...c.own } }) as StatWire;

const r2 = (v: number) => Math.round(v * 100) / 100;
const spot = ([x, y, z]: V3): V3 => [r2(x), r2(y), r2(z)];
const step = (v: number) => Math.floor(v * 50 + 1e-6) / 50;
const rough = (m: { hp: number; max: number }) => (m.max > 0 ? Math.round((Math.ceil((m.hp / m.max) * 4) / 4) * m.max * 10) / 10 : m.hp);
export function statOf(v: VehicleState, time: number, audience: 'own' | 'ally' | 'enemy'): StatWire {
  const s: StatWire = {
    id: v.id, alive: v.alive, diedAt: r2(v.diedAt), cause: v.deathCause, fire: v.fire > 0 ? 1 : 0, mods: v.modules.map((m) => (audience === 'enemy' ? rough(m) : Math.round(m.hp * 10) / 10)),
    aw: v.activeWeapon, spot: v.spottedUntil > time ? r2(v.spottedUntil) : 0, inv: v.invulnerableUntil > time ? r2(v.invulnerableUntil) : 0,
  };
  if (audience !== 'enemy') s.crew = v.crew.map((c) => r2(c.hp));
  const era = eraIndices(v), def = getDef(v.defId);
  if (era.length) s.era = era;
  if (v.tow) s.tow = [v.tow.otherId, r2(v.tow.lengthM), spot(v.tow.mine), spot(v.tow.theirs)];
  if (audience !== 'own' && (def.kind === 'air' || def.weapons.some((w) => w.byHandS))) s.stores = def.weapons.flatMap((w, i) => (isStore(w) ? [[i, w.byHandS ? [v.weapons[i]!.magazine] : [...v.weapons[i]!.ammo], v.weapons[i]!.muzzle] as [number, number[], number]] : []));
  if (audience === 'own') {
    s.own = {
      weapons: v.weapons.map((w) => ({ ammo: [...w.ammo], loaded: w.loaded, next: w.next, ready: w.reload > 0 ? Math.round((time + w.reload) * 20) / 20 : 0, total: r2(w.reloadTotal), mag: w.magazine, muzzle: w.muzzle, ...(w.salvo ? { salvo: w.salvo } : {}) })),
      repair: [v.repair.kind, v.repair.kind === 'none' ? 0 : Math.round((time + v.repair.left) * 10) / 10, r2(v.repair.total)],
      fpe: v.fpe, smoke: v.smoke, flares: v.flares, range: v.rangeM === null ? null : Math.round(v.rangeM),
      lock: v.lock ? [v.lock.targetId, r2(v.lock.progress)] : null,
      ...(v.fuel !== undefined ? { fuel: r2(v.fuel) } : {}),
      ...(v.service ? { service: [step(v.service.repair), step(v.service.rearm), step(v.service.fuel), Math.ceil(v.service.left)] as [number, number, number, number] } : {}),
    };
  }
  return s;
}
export const vehicleWire = (v: VehicleState, slot: number, time: number, audience: 'own' | 'ally' | 'enemy'): VehicleWire => ({
  id: v.id, slot, def: v.defId, player: v.playerId, name: v.name, team: v.team, born: r2(v.bornAt), gear: v.gearDown, ...(v.flaps !== undefined && { flaps: [r2(v.flaps), v.flapsSet ?? 0] as [number, FlapSetting] }), pose: poseArray(v), stat: statOf(v, time, audience),
  ...(v.look && (v.look.foliage || v.look.decal) ? { look: [v.look.foliage, v.look.decal] } : {}),
});
export function applyStat(v: VehicleState, s: StatWire, time: number, skipWeapons = false): void {
  v.alive = s.alive; v.diedAt = s.diedAt; v.deathCause = s.cause;
  v.fire = s.fire ? Math.max(v.fire, 0.01) : 0;
  s.mods.forEach((hp, i) => { const m = v.modules[i]; if (m) m.hp = hp; });
  s.crew?.forEach((hp, i) => { const c = v.crew[i]; if (c) c.hp = hp; });
  v.spottedUntil = s.spot; v.invulnerableUntil = s.inv;
  setEraSpent(v, s.era ?? []);
  if (!s.tow) v.tow = null;
  else if (v.tow?.otherId !== s.tow[0] || v.tow.lengthM !== s.tow[1]) v.tow = { otherId: s.tow[0], lengthM: s.tow[1], mine: s.tow[2], theirs: s.tow[3] };
  for (const [i, ammo, muzzle] of s.stores ?? []) { const t = v.weapons[i]; if (!t) continue; t.ammo = [...ammo]; t.muzzle = muzzle; if (getDef(v.defId).weapons[i].byHandS) t.magazine = ammo[0]; }
  if (!s.own || !skipWeapons) v.activeWeapon = s.aw;
  if (!s.own) return;
  const o = s.own;
  v.repair = { kind: o.repair[0], left: Math.max(0, o.repair[1] - time), total: o.repair[2] };
  v.fpe = o.fpe; v.smoke = o.smoke; v.flares = o.flares; v.rangeM = o.range; v.lock = o.lock ? { targetId: o.lock[0], progress: o.lock[1] } : null;
  v.fuel = o.fuel;
  v.service = o.service ? { repair: o.service[0], rearm: o.service[1], fuel: o.service[2], left: o.service[3] } : null;
  if (!skipWeapons) o.weapons.forEach((w, i) => { const t = v.weapons[i]; if (t) applyWeapon(t, w, time); });
}
export function applyWeapon(t: WeaponState, w: NonNullable<StatWire['own']>['weapons'][number], time: number): void {
  t.ammo = [...w.ammo]; t.loaded = w.loaded; t.next = w.next; t.reload = w.ready ? Math.max(0, w.ready - time) : 0; t.reloadTotal = w.total; t.magazine = w.mag; t.muzzle = w.muzzle; t.salvo = w.salvo;
}
export function buildVehicle(w: VehicleWire, time: number): VehicleState {
  const def = getDef(w.def);
  const v: VehicleState = {
    id: w.id, defId: w.def, look: cleanLook(w.look && { foliage: w.look[0], decal: w.look[1] }, def.kind), playerId: w.player, name: w.name, bot: false, team: w.team, bornAt: w.born, alive: true, diedAt: 0, deathCause: null,
    ...newPose(), weapons: def.weapons.map((d) => ({ ammo: d.ammo.map((a) => a.count), loaded: 0, next: 0, reload: 0, reloadTotal: d.reloadS, magazine: d.magazine ?? 1, muzzle: 0 })),
    activeWeapon: 0, ...freshParts(def), fire: 0,
    repair: { kind: 'none', left: 0, total: 0 }, fpe: 0, smoke: 0, flares: 0, rangeM: null, lock: null, spottedUntil: 0, invulnerableUntil: 0,
  };
  applyPoseArray(v, w.pose);
  v.gearDown = w.gear;
  if (w.flaps) [v.flaps, v.flapsSet] = w.flaps;
  applyStat(v, w.stat, time);
  return v;
}
