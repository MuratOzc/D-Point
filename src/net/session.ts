import { Quaternion, Vector3 } from 'three';
import { clamp } from '../core/math.ts';
import type { Blocs, Era, MapId, VehicleId } from '../core/types/ids.ts';
import type { ControlInput, PlayerAction, SpawnOptions } from '../core/types/input.ts';
import type { Crater, PlayerState, ShellState, VehicleState, WorldState } from '../core/types/state.ts';
import type { GameSession } from '../battle/session.ts';
import type { GroundDef } from '../core/types/vehicles.ts';
import type { MapProp } from '../world/types.ts';
import type { SimEvent } from '../core/types/events.ts';
import type { WeatherPlan } from '../core/types/weather.ts';
import { getDef } from '../content/index.ts';
import { heave } from '../battle/ground/heave.ts';
import { heftOf, news, record } from '../world/props/heft.ts';
import { stepShell } from '../battle/ballistics.ts';
import { probeArmor, setEraSpent, sweepVehicle } from '../battle/damage/index.ts';
import { TICK, neutralInput } from '../battle/match/index.ts';
import { isSecondary, isStore } from '../battle/match/fire.ts';
import { spawnError } from '../battle/match/spawn.ts';
import { shove } from '../battle/match/structures.ts';
import type { GameMap } from '../world/map.ts';
import { blankWeather, stepWeather, weatherAt } from '../world/weather.ts';
import { NetClock } from './clock.ts';
import { unpackIds } from './ids.ts';
import { indicated, pressFlaps } from '../battle/air/flaps.ts';
import type { Steps } from './poses.ts';
import { Predictor, type PredictedShot } from './predict.ts';
import {
  CRUSH_MAX, INPUT_HZ, S_BREAK, ShellTable, applyChange, applyPoseArray, applyStat, applyWeapon, buildVehicle, copyPose, decodeBreaks, decodeSnapshot, encodeInput, newPose, unpackEvent,
  type ClientMsg, type FxRecord, type OfferWire, type PlayerWire, type Changes, type Pose, type ServerMsg, type StatWire, type VehicleWire, type WorldWire,
} from './protocol.ts';
import { Track } from './track.ts';
import { STAMP_HZ } from './wire.ts';

export abstract class NetSession implements GameSession {
  readonly mode = 'online';
  abstract readonly world: WorldState;
  abstract readonly map: GameMap;
  abstract readonly localPlayerId: string;
  onRestart: ((next: Promise<NetSession>) => void) | null = null;
  onLost: ((reason: string) => void) | null = null;
  spawning = false;
  reconnecting = false;
  offers: OfferWire[] | null = null;
  refused: string | null = null;
  abstract take(vehicleId: number): string | null;
  abstract update(dt: number): void;
  abstract drainEvents(): SimEvent[];
  abstract setInput(input: ControlInput): void;
  abstract act(action: PlayerAction): void;
  abstract spawn(defId: VehicleId, opts: SpawnOptions): string | null;
  abstract dispose(): void;
}

type InitMsg = Extract<ServerMsg, { t: 'init' }>;
export type MatchMsg = Extract<ServerMsg, { t: 'match' }>;
export interface NetLink {
  send(m: ClientMsg): void;
  sendBytes(b: Uint8Array<ArrayBuffer>): void;
  leave(): void;
}

const SEND_TICKS = Math.round(1 / TICK / INPUT_HZ), CRUSH_TICKS = 6;
const CONFIRM_S = 1;
const SPAWN_WAIT_S = 6, SNAP_M = 6, MAX_SHELL_S = 75, CATCH_UP_S = 0.5;
const now = () => performance.now() / 1000;
const rounds = (w: { ammo: number[] }) => w.ammo.reduce((n, x) => n + x, 0);
const blankWorld = (m: { era: Era; sleds?: boolean; blocs?: Blocs; map: MapId; seed: number; weather: WeatherPlan; stake: number; lastsS: number }): WorldState => ({
  time: 0, era: m.era, ...(m.sleds && { sleds: true }), ...(m.blocs && { blocs: m.blocs }), mapId: m.map, mapSeed: m.seed, weatherPlan: m.weather, weather: weatherAt(m.weather, 0, blankWeather()), phase: 'warmup', tickets: { blue: 1000, red: 1000 }, stake: m.stake, winner: null, endReason: null, clock: 0, lastsS: m.lastsS,
  zones: [], players: new Map(), vehicles: new Map(), shells: new Map(), smokes: [], craters: [], destroyed: new Set(), burning: new Map(),
});
const _a = new Vector3(), _b = new Vector3(), _d = new Vector3(), _q = new Quaternion();

interface Guided { pos: Vector3; vel: Vector3; at: number; own: boolean; }

export class OnlineSession extends NetSession {
  readonly world: WorldState;
  readonly map: GameMap;
  readonly localPlayerId: string;
  readonly match: number;
  readonly clock = new NetClock();
  superseded = false;
  corrections = 0;
  rtt = 0;
  /** Server time of the own poses minus `pace`. The clock may be off by half a second after the server stalled; two hulls that meet need the very dates the server gave them. */
  private lead: number | null = null;
  private heard = 0;
  private readonly link: NetLink;
  private table = new ShellTable();
  private ready = false;
  private events: SimEvent[] = [];
  private timeline: { at: number; run: () => void }[] = [];
  private readonly tracks = new Map<number, Track>();
  private readonly slots = new Map<number, number>();
  private readonly bases = new Map<number, Steps>();
  private readonly stats = new Map<number, StatWire>();

  private input: ControlInput = neutralInput();
  private own: Predictor | null = null;
  private ownAlive = false;
  private acc = 0;
  private ticks = 0;
  private framed = 0;
  /** Motion must run on this and not on the wall clock, or work done before `update` makes it uneven. */
  private pace = 0;
  private fix = 0;
  private fate: 'crash' | 'breakup' | 'drowned' | null = null;
  private readonly offset = new Vector3();
  private readonly turnOff = new Quaternion();
  private readonly shots: PredictedShot[] = [];
  private lastShot = -1;
  private holdFire = 0;
  private sawFire = { main: false, second: false };
  private weaponHold: number[] = [];
  /** Until then a higher count of rounds is from before the shot; believing it would let a held trigger fire twice. */
  private spentUntil: number[] = [];
  private weaponStat: { stat: StatWire; done: boolean[] } | null = null;
  private readonly alias = new Map<number, number>();
  private readonly guided = new Map<number, Guided>();
  private spawnReq = 0;
  private spawnAt = 0;
  private ranDown: number[] = [];
  private readonly shoved = new Map<number, { left: number; until: number }>();
  private unseen: Extract<SimEvent, { t: 'ruins' }> | null = null;

  constructor(map: GameMap, m: MatchMsg, link: NetLink) {
    super();
    this.map = map;
    this.localPlayerId = m.me;
    this.match = m.match;
    this.link = link;
    this.world = blankWorld(m);
    map.bind?.(this.world.destroyed);
  }

  get initialised(): boolean { return this.ready; }
  receive(m: ServerMsg) {
    if (m.t === 'init') { this.init(m); return; }
    if (!this.ready) return;
    const w = this.world;
    switch (m.t) {
      case 'w': this.applyWorld(m.w); break;
      case 'p': this.applyPlayers(m.list, m.gone); break;
      case 'def': for (const [r, d] of m.list) this.table.add(r, d); break;
      case 'v+': this.addVehicle(m.v, m.at); break;
      case 'v-': {
        const gone = m.ids.map((id) => ({ id, track: this.tracks.get(id) }));
        this.schedule(m.at, () => { for (const g of gone) this.dropVehicle(g.id, g.track); });
        break;
      }
      case 's': {
        const later: StatWire[] = [];
        for (const c of m.list) {
          const was = this.stats.get(c.id);
          if (!was) continue;
          const s = applyChange(was, c);
          this.stats.set(c.id, s);
          if (s.id === this.ownId) this.ownStat(s); else later.push(s);
        }
        if (later.length) this.schedule(m.at, () => { for (const s of later) { const v = w.vehicles.get(s.id); if (v) applyStat(v, s, m.at); } });
        break;
      }
      case 'ev':
        for (const raw of m.e) {
          const e = unpackEvent(raw, this.table);
          if (!e || (e.t === 'reloaded' && e.vehicleId === this.ownId)) continue;
          if (this.outdated(e)) continue;
          if (this.immediate(e)) this.apply(e); else this.schedule(m.at, () => this.apply(e));
        }
        break;
      case 'driver': this.schedule(m.at, () => { const v = w.vehicles.get(m.id); if (v) Object.assign(v, { playerId: m.player, name: m.name }); }); break;
      case 'offer': this.offers = m.list; break;
      case 'spawnFail':
        if (m.req !== this.spawnReq) break;
        this.spawning = false;
        this.refused = m.reason;
        this.events.push({ t: 'notice', to: this.localPlayerId, text: m.reason, tone: 'bad' });
        break;
      case 'fix': if (m.id === this.ownId) this.correct(m); break;
    }
  }
  bytes(b: ArrayBuffer) {
    if (!this.ready) return;
    if (new Uint8Array(b, 0, 1)[0] !== S_BREAK) { this.snapshot(b); return; }
    const { time, list } = decodeBreaks(b);
    this.schedule(time, () => { for (const e of list) this.apply(e); });
  }
  private snapshot(b: ArrayBuffer) {
    const s = decodeSnapshot(b, this.table, this.bases);
    // Packets read right after a stall (map upload, hidden tab) say nothing about the network.
    if (now() - this.framed < 0.3 || !this.clock.started) this.clock.packet(now(), s.time);
    if (s.echo && now() - this.framed < 0.3) {
      const trip = ((now() * STAMP_HZ - s.echo.stamp) & 0xffffff) / STAMP_HZ - s.echo.heldMs / 1000;
      if (trip > 0 && trip < 5) {
        this.rtt = this.rtt ? this.rtt + (trip - this.rtt) * 0.1 : trip;
      }
    }
    this.heard = s.time;
    if (s.echo) this.lead = s.echo.dated - this.pace + ((this.pace * STAMP_HZ - s.echo.stamp) & 0xffffff) / STAMP_HZ;
    for (const { slot, at, pose } of s.vehicles) {
      const id = this.slots.get(slot);
      if (id !== undefined && !(id === this.ownId && this.ownAlive)) this.tracks.get(id)?.push(at, pose);
    }
    const mine = s.fx.filter((f) => f.r.k === 'gone' && this.alias.has(f.r.id)).map((f) => f.at);
    for (const f of s.fx) {
      const r = f.r;
      if ((r.k === 'shell' || r.k === 'shot') && r.ownerId === this.ownId) this.ownFire(r, f.at);
      else if ((r.k === 'gone' || r.k === 'guide') && this.alias.has(r.id)) this.fx(r, f.at, true);
      else if (r.k === 'event' && (mine.some((t) => Math.abs(t - f.at) < 0.005) || this.involves(r.e))) this.events.push(r.e);
      else this.schedule(f.at, () => this.fx(r, f.at, false));
    }
  }
  private get ownId(): number { return this.world.players.get(this.localPlayerId)?.vehicleId ?? -1; }

  private init(m: InitMsg) {
    const w = this.world;
    this.table = new ShellTable();
    for (const [r, d] of m.defs) this.table.add(r, d);
    this.timeline = [];
    this.tracks.clear();
    this.slots.clear();
    this.alias.clear();
    this.guided.clear();
    this.shots.length = 0;
    this.stopOwn();
    this.spawning = this.reconnecting = false;
    this.offers = null;
    this.clock.reset();
    this.clock.packet(now(), m.at);
    this.lead = null;
    this.heard = m.at;
    w.time = m.at;
    stepWeather(w, w.time, null);
    w.zones = this.map.zones.map((z) => ({ id: z.id, x: z.x, z: z.z, radius: z.radius, control: 0, owner: null, blueIn: 0, redIn: 0 }));
    this.applyWorld(m.world);
    w.players.clear();
    w.vehicles.clear();
    w.shells.clear();
    this.applyPlayers(m.players);
    w.smokes = m.smokes.map((s) => ({ ...s, pos: new Vector3(s.pos.x, s.pos.y, s.pos.z) }));
    const pits = news(m.craters, w.craters), broken = new Set(unpackIds(m.destroyed)), fallen = [...broken].filter((id) => !w.destroyed.has(id)), whole = [...w.destroyed].filter((id) => !broken.has(id));
    for (const c of pits) { record(w.craters, c); this.map.applyCrater(c); }
    for (const id of fallen) w.destroyed.add(id);
    for (const id of whole) w.destroyed.delete(id);
    this.ranDown = [];
    this.shoved.clear();
    if (this.ready) this.overlook(fallen, pits, whole.length > 0);
    w.burning = new Map(m.burning);
    this.ready = true;
    for (const v of m.vehicles) this.addVehicle(v, m.at, true);
    for (const s of m.shells) {
      const def = typeof s.ref === 'number' ? this.table.get(s.ref) : s.ref;
      if (def) w.shells.set(s.id, { id: s.id, def, ownerId: s.owner, team: s.team, pos: new Vector3(...s.pos), vel: new Vector3(...s.vel), age: s.age, dist: 0, targetId: s.target });
    }
  }
  private applyWorld(s: Changes<WorldWire>) {
    const w = this.world;
    if (s.tickets) [w.tickets.blue, w.tickets.red] = s.tickets;
    w.clock = s.clock ?? w.clock; w.phase = s.phase ?? w.phase;
    if (s.winner !== undefined) w.winner = s.winner;
    if (s.end !== undefined) w.endReason = s.end;
    s.zones?.forEach((z, i) => { const t = w.zones[i]; if (t) [t.control, t.owner, t.blueIn, t.redIn] = z; });
  }
  private applyPlayers(list: PlayerWire[], gone: string[] = []) {
    const all = this.world.players;
    for (const p of list) {
      const have = all.get(p.id);
      if (have) Object.assign(have, p);
      else all.set(p.id, { name: '', team: 'blue', bot: false, vehicleId: null, sp: 0, score: 0, kills: 0, airKills: 0, assists: 0, deaths: 0, captures: 0, sorties: 0, respawnAt: 0, artilleryAt: 0, nukeReady: false, nukeUsed: false, ping: 0, ...p } satisfies PlayerState);
    }
    for (const id of gone) all.delete(id);
  }

  private addVehicle(wire: VehicleWire, at: number, instant = false) {
    const w = this.world, v = buildVehicle(wire, at), mine = wire.player === this.localPlayerId;
    for (const [s, id] of this.slots) if (id === v.id) this.slots.delete(s);
    this.slots.set(wire.slot, v.id);
    this.stats.set(v.id, wire.stat);
    const track = new Track(), pose = copyPose(newPose(), v);
    track.push(at, pose);
    this.tracks.set(v.id, track);
    if (!mine) {
      if (instant) w.vehicles.set(v.id, v); else this.schedule(at, () => w.vehicles.set(v.id, v));
      return;
    }
    w.vehicles.set(v.id, v);
    const p = w.players.get(this.localPlayerId);
    if (!v.alive || !p) return;
    p.vehicleId = v.id;
    this.spawning = false;
    this.fix = 0;
    this.fate = null;
    this.offset.set(0, 0, 0);
    this.turnOff.identity();
    this.acc = 0;
    this.shots.length = 0;
    this.weaponHold = v.weapons.map(() => 0);
    this.spentUntil = v.weapons.map(() => 0);
    this.weaponStat = null;
    this.own = new Predictor(v, w, this.map, (id) => this.tracks.get(id)?.last);
    this.ownAlive = true;
    if (wire.wheel) this.overtake(this.own, wire.wheel, at);
  }
  private overtake(own: Predictor, w: NonNullable<VehicleWire['wheel']>, at: number) {
    const mine = this.input;
    this.acc = Math.min(1, (now() - this.framed > 0.1 ? this.clock.server : this.clock.latest()) - at + Math.max(this.rtt, w.lagS));
    this.input = { ...neutralInput(), throttle: w.throttle, steer: w.steer, brake: w.brake, aim: new Vector3(...w.aim) };
    while (this.acc >= TICK && !this.fate) { this.acc -= TICK; this.tickOwn(own); }
    this.input = mine;
  }
  private dropVehicle(id: number, track: Track | undefined) {
    this.world.vehicles.delete(id);
    if (this.tracks.get(id) === track) this.tracks.delete(id);
    if (this.own?.body.id === id) this.stopOwn();
  }
  private stopOwn() { this.own = null; this.ownAlive = false; this.weaponStat = null; this.holdFire = 0; }
  private ownStat(s: StatWire) {
    const own = this.own, me = this.world.vehicles.get(s.id);
    if (!own) { if (me) applyStat(me, s, this.world.time); return; }
    applyStat(own.body, s, this.world.time, true);
    if (me) setEraSpent(me, s.era ?? []);
    this.weaponStat = { stat: s, done: own.body.weapons.map(() => false) };
    if (s.alive) return;
    if (me) {
      this.mirror(own, me, 1);
      applyStat(me, s, this.world.time);
      const t = this.tracks.get(s.id);
      t?.clear();
      t?.push(this.clock.render, copyPose(newPose(), me));
      t?.adopt(me.pos);
    }
    this.stopOwn();
  }
  private syncWeapons(own: Predictor) {
    const ws = this.weaponStat, t = this.world.time;
    if (!ws?.stat.own) return;
    ws.stat.own.weapons.forEach((sw, i) => {
      const st = own.body.weapons[i];
      if (!st || ws.done[i] || t < (this.weaponHold[i] ?? 0) || (t < (this.spentUntil[i] ?? 0) && rounds(sw) > rounds(st))) return;
      ws.done[i] = true;
      applyWeapon(st, sw, this.clock.server + this.rtt);
    });
    if (t >= Math.max(0, ...this.weaponHold)) own.body.activeWeapon = ws.stat.aw;
  }
  private hold(i: number) {
    this.weaponHold[i] = this.world.time + this.rtt + 0.25;
    if (this.weaponStat) this.weaponStat.done[i] = false;
  }
  private correct(m: Extract<ServerMsg, { t: 'fix' }>) {
    const own = this.own;
    this.fix = m.n;
    this.corrections++;
    if (!own) return;
    own.pose(this.acc / TICK, this.tmp);
    this.tmp.pos.add(this.offset);
    applyPoseArray(own.body, m.pose);
    copyPose(own.prev, own.body);
    this.offset.copy(this.tmp.pos).sub(own.body.pos);
    if (m.hard || this.offset.length() > SNAP_M) this.offset.set(0, 0, 0);
    this.fate = null;
  }
  private readonly tmp = newPose();

  private ownFire(r: Extract<FxRecord, { k: 'shell' | 'shot' }>, at: number) {
    const i = this.shots.findIndex((s) => (r.weapon === null ? s.shell === r.def.id : s.weapon === r.weapon)), known = i >= 0 ? this.shots[i] : null;
    if (known) {
      this.shots.splice(i, 1);
      if (!known.auto) this.holdFire = 0;
      if (r.k !== 'shell') return;
      this.alias.set(r.id, known.localId);
      const s = this.world.shells.get(known.localId);
      if (!s) return;
      const lead = Math.max(0, s.age - r.age);
      s.def = r.def;
      s.pos.copy(r.pos);
      s.vel.copy(r.vel);
      for (let left = lead, age = r.age; left > 1e-4;) { const h = Math.min(TICK, left); stepShell(s.pos, s.vel, s.def, age, h, this.world.weather.wind); left -= h; age += h; }
      if (this.isGuided(s)) this.guided.set(known.localId, { pos: s.pos.clone(), vel: s.vel.clone(), at: this.world.time, own: true });
      return;
    }
    if (r.k === 'shell') this.alias.set(r.id, r.id);
    if (r.weapon !== null && this.world.time - this.lastShot < this.rtt + 0.4 && this.own?.isAuto(r.weapon)) return;
    this.fx(r, at, true);
  }
  private isGuided(s: ShellState) { return s.def.guidance !== undefined && s.def.guidance.kind !== 'none'; }
  private fx(r: FxRecord, at: number, own: boolean) {
    const w = this.world;
    switch (r.k) {
      case 'shell': {
        const pos = r.pos.clone(), vel = r.vel.clone();
        if (r.weapon !== null) {
          const m = _a.copy(vel).multiplyScalar(-r.age).add(pos), d = _d.copy(vel).normalize();
          this.events.push({ t: 'shot', vehicleId: r.ownerId, weapon: r.weapon, shell: r.def, pos: [m.x, m.y, m.z], dir: [d.x, d.y, d.z] });
        }
        const s: ShellState = { id: r.id, def: r.def, ownerId: r.ownerId, team: r.team, pos, vel, age: r.age, dist: 0, targetId: null };
        const late = clamp((own ? this.clock.server : this.clock.render) - at, 0, 0.3);
        if (late > 0) { stepShell(pos, vel, r.def, s.age, late, this.world.weather.wind); s.age += late; }
        w.shells.set(r.id, s);
        break;
      }
      case 'shot': this.events.push({ t: 'shot', vehicleId: r.ownerId, weapon: r.weapon, shell: r.def, pos: r.pos, dir: r.dir }); break;
      case 'gone': {
        const id = this.alias.get(r.id) ?? r.id;
        w.shells.delete(id);
        this.guided.delete(id);
        this.alias.delete(r.id);
        break;
      }
      case 'guide': {
        const id = this.alias.get(r.id) ?? r.id, s = w.shells.get(id);
        if (!s) break;
        s.targetId = r.targetId || null;
        this.guided.set(id, { pos: r.pos, vel: r.vel, at, own });
        break;
      }
      case 'event': this.events.push(r.e); break;
    }
  }
  private stepShells(dt: number) {
    const w = this.world, mine = this.ownId;
    for (const s of w.shells.values()) {
      const g = this.guided.get(s.id);
      _a.copy(s.pos);
      if (g) {
        const target = (g.own ? this.clock.server + this.rtt : this.clock.render) - g.at;
        s.vel.copy(g.vel);
        s.pos.addScaledVector(g.vel, dt);
        _b.copy(g.pos).addScaledVector(g.vel, clamp(target, 0, 0.5));
        if (_b.distanceTo(s.pos) > 60) s.pos.copy(_b); else s.pos.lerp(_b, 1 - Math.exp(-9 * dt));
      } else stepShell(s.pos, s.vel, s.def, s.age, dt, this.world.weather.wind);
      s.age += dt;
      s.dist += _a.distanceTo(s.pos);
      if (s.age > MAX_SHELL_S || Math.abs(s.pos.x) > 20000 || Math.abs(s.pos.z) > 20000 || (s.ownerId === mine && this.blocked(_a, s))) { w.shells.delete(s.id); this.guided.delete(s.id); }
    }
  }
  private blocked(from: Vector3, s: ShellState) {
    const dir = _d.copy(s.pos).sub(from), len = dir.length();
    if (len < 1e-4 || s.dist < 3) return false;
    dir.multiplyScalar(1 / len);
    if (this.map.raycastTerrain(from, dir, len) >= 0 || this.map.raycastProps(from, dir, len, this.world.destroyed, true)) return true;
    for (const v of this.world.vehicles.values()) {
      if (v.id === s.ownerId) continue;
      const def = getDef(v.defId), t = sweepVehicle(v, def, from, s.pos);
      if (t < 0) continue;
      _q.copy(v.quat).invert();
      const o = _b.copy(from).addScaledVector(dir, t).sub(v.pos).applyQuaternion(_q).toArray(), d = dir.clone().applyQuaternion(_q).toArray();
      if (probeArmor(def, v.turretYaw, v.gunPitch, o, d, s.def, s.dist)) return true;
    }
    return false;
  }

  private schedule(at: number, run: () => void) {
    if (now() - this.framed > 1) this.catchUp();
    const q = this.timeline;
    let i = q.length;
    while (i > 0 && q[i - 1].at > at) i--;
    q.splice(i, 0, { at, run });
  }
  private catchUp() {
    for (const x of this.timeline) x.run();
    this.overlook(this.events.flatMap((e) => (e.t === 'prop' ? [e.propId] : [])), this.events.flatMap((e) => (e.t === 'crater' ? [e.crater] : [])));
    this.timeline = [];
    this.world.shells.clear();
    this.guided.clear();
    this.events = this.events.filter((e) => e.t === 'chat' || e.t === 'phase' || e.t === 'nuke').slice(-20);
  }
  private overlook(props: number[], craters: Crater[], redraw = false) {
    if (!props.length && !craters.length && !redraw) return;
    const u = (this.unseen ??= { t: 'ruins', props: [], craters: [], redraw: false });
    for (const id of props) u.props.push(id);
    u.craters.push(...craters);
    u.redraw ||= redraw;
  }
  private involves(e: SimEvent) {
    const id = this.ownId;
    if (id < 0) return false;
    switch (e.t) {
      case 'hit': return e.report.shooterId === id || e.report.victimId === id;
      case 'kill': return e.killerId === id || e.victimId === id;
      case 'armorHit': return e.victimId === id;
      case 'track': case 'smoke': case 'flare': case 'spawn': return e.vehicleId === id;
      default: return false;
    }
  }
  private outdated(e: SimEvent) {
    const id = e.t === 'crater' ? e.crater.shift?.id : undefined, s = id === undefined ? undefined : this.shoved.get(id);
    if (!s) return false;
    s.left--;
    if (s.left > 0 && this.world.time < s.until) return true;
    this.shoved.delete(id!);
    return false;
  }
  private shoveOwn(own: Predictor, p: MapProp) {
    const w = this.world, h = heave(own.body, own.def as GroundDef, this.map, w.destroyed, p, () => true);
    if (!this.ranDown.includes(p.id)) {
      this.ranDown.push(p.id);
      this.shoved.set(p.id, { left: (this.shoved.get(p.id)?.left ?? 0) + 1, until: w.time + this.rtt + 1.5 });
    }
    for (const crater of h?.moves ?? []) this.apply({ t: 'crater', crater });
    for (const id of h?.broken ?? []) if (!w.destroyed.has(id)) this.apply({ t: 'prop', propId: id, dir: [0, 0, 0] });
  }
  private immediate(e: SimEvent) {
    return this.involves(e) || !(e.t === 'hit' || e.t === 'kill' || e.t === 'track' || e.t === 'smoke' || e.t === 'spawn' || e.t === 'crater' || e.t === 'artillery' || (e.t === 'reward' && e.fall));
  }
  private apply(e: SimEvent) {
    const w = this.world;
    if (e.t === 'crater') { record(w.craters, e.crater); this.map.applyCrater(e.crater); }
    if (e.t === 'prop') { if (w.destroyed.has(e.propId)) return; w.destroyed.add(e.propId); w.burning.delete(e.propId); }
    if (e.t === 'burn') { if (w.destroyed.has(e.propId)) return; w.burning.set(e.propId, e.until); }
    if (e.t === 'smoke') { e = { ...e, cloud: { ...e.cloud, pos: new Vector3(e.cloud.pos.x, e.cloud.pos.y, e.cloud.pos.z) } }; w.smokes.push(e.cloud); }
    this.events.push(e);
  }

  update(dt: number) {
    if (!this.ready) return;
    const w = this.world, c = this.clock;
    const from = this.pace;
    this.framed = now();
    this.pace += dt;
    const off = this.framed - this.pace;
    // Followed gently: a picture drawn a little late must not make the own vehicle leap.
    this.pace += Math.abs(off) > 0.25 ? off : clamp(off, -0.05 * dt, 0.05 * dt);
    c.advance(this.pace);
    const was = w.time;
    w.time = c.server;
    stepWeather(w, was, w.time - was < 1 ? (e) => { this.events.push(e); } : null);
    let n = 0;
    while (n < this.timeline.length && this.timeline[n].at <= c.render) this.timeline[n++].run();
    if (n) this.timeline.splice(0, n);
    w.clock = Math.max(0, w.clock - dt);
    for (let left = dt; left > 0; left -= 0.1) this.stepShells(Math.min(left, 0.1));
    for (const [id, t] of this.tracks) {
      const v = w.vehicles.get(id);
      if (!v || (id === this.ownId && this.ownAlive)) continue;
      const { spread, gEffect } = v;
      t.sample(c.render, dt, v);
      v.spread = spread;
      v.gEffect = gEffect;
      if (v.fire > 0) v.fire += dt;
    }
    w.smokes = w.smokes.filter((s) => w.time - s.bornAt < s.lifeS);
    this.updateOwn(dt, this.pace - from);
    if (this.spawning && now() - this.spawnAt > SPAWN_WAIT_S) this.spawning = false;
  }
  private updateOwn(dt: number, went: number) {
    const own = this.own, me = own && this.world.vehicles.get(own.body.id);
    if (!own || !me || !this.ownAlive) return;
    this.syncWeapons(own);
    // No time may be dropped here: what a stutter swallows would throw the vehicle back on every other screen.
    this.acc = clamp(this.acc + went, 0, CATCH_UP_S);
    while (this.acc >= TICK) {
      this.acc -= TICK;
      const fired = this.fate ? null : this.tickOwn(own);
      if (this.input.fire) this.sawFire.main = true;
      if (this.input.fireSecondary) this.sawFire.second = true;
      if ((++this.ticks % SEND_TICKS === 0 || fired) && !this.reconnecting) this.sendInput(own, fired);
      if (this.ranDown.length && this.ticks % CRUSH_TICKS === 0 && !this.reconnecting) this.link.send({ t: 'crush', ids: this.ranDown.splice(0, CRUSH_MAX) });
    }
    const b = own.body;
    if (b.fire > 0) b.fire += dt;
    if (b.repair.left > 0) b.repair.left = Math.max(0, b.repair.left - dt);
    this.offset.multiplyScalar(Math.exp(-9 * dt));
    this.mirror(own, me, this.acc / TICK);
    own.beside.show(this.acc / TICK);
  }
  private tickOwn(own: Predictor) {
    const w = this.world, r = own.tick(this.input, (this.lead === null ? this.clock.server + this.rtt : this.pace + this.lead) - this.acc, this.heard);
    for (const id of r.crushed) {
      if (w.destroyed.has(id)) continue;
      const p = this.map.props[id];
      if (p && heftOf(p)) { this.shoveOwn(own, p); continue; }
      this.ranDown.push(id);
      _d.copy(own.body.vel).normalize();
      this.apply({ t: 'prop', propId: id, dir: this.map.props[id]?.part ? shove(own.body) : [_d.x, _d.y, _d.z] });
    }
    const loud = r.events.filter((e) => e.t === 'shot');
    this.events.push(...r.events);
    for (const s of r.shells) {
      w.shells.set(s.id, s);
      const e = loud.shift(), weapon = e?.weapon ?? own.def.weapons.findIndex((d) => d.ammo.some((a) => a.shell.id === s.def.id));
      if (weapon < 0) continue;
      const auto = own.isAuto(weapon);
      this.shots.push({ weapon, at: w.time, localId: s.id, shell: s.def.id, auto });
      this.lastShot = w.time;
      this.hold(weapon);
      if (!auto) this.spentUntil[weapon] = w.time + this.rtt + CONFIRM_S + 0.5;
      if (!auto && own.def.kind === 'ground') this.holdFire = w.time + Math.min(this.rtt + CONFIRM_S, own.def.weapons[weapon].reloadS * 0.6);
    }
    while (this.shots.length && w.time - this.shots[0].at > this.rtt + CONFIRM_S + 0.5) this.shots.shift();
    this.fate = r.fate;
    return r.fired;
  }
  private mirror(own: Predictor, me: VehicleState, f: number) {
    const b = own.body;
    own.pose(f, me);
    me.pos.add(this.offset);
    me.activeWeapon = b.activeWeapon;
    me.weapons = b.weapons; me.crew = b.crew; me.modules = b.modules; me.repair = b.repair; me.lock = b.lock;
    me.tow = b.tow; me.fire = b.fire; me.fpe = b.fpe; me.smoke = b.smoke; me.flares = b.flares; me.rangeM = b.rangeM;
    me.spottedUntil = b.spottedUntil; me.invulnerableUntil = b.invulnerableUntil;
  }
  private sendInput(own: Predictor, fired: Pose | null) {
    const i = this.input, hold = this.world.time < this.holdFire;
    const input: ControlInput = { ...i, fire: i.fire || this.sawFire.main || hold, fireSecondary: i.fireSecondary || this.sawFire.second };
    this.sawFire.main = this.sawFire.second = false;
    this.link.sendBytes(encodeInput({ fix: this.fix, vehicle: own.body.id, view: this.clock.render, stamp: (this.pace - this.acc) * STAMP_HZ, input, pose: fired ?? own.body, fate: this.fate, shot: fired !== null }, own.def.kind === 'air'));
  }

  drainEvents() {
    const e = this.unseen ? [this.unseen, ...this.events] : this.events;
    this.events = [];
    this.unseen = null;
    return e;
  }
  setInput(input: ControlInput) { this.input = input; }
  act(a: PlayerAction) {
    this.link.send({ t: 'act', a });
    const own = this.own;
    if (!own) return;
    if (a.type === 'selectWeapon') this.holdFire = 0;
    const w = a.type === 'selectWeapon' ? own.def.weapons[a.weapon] : undefined;
    if (a.type === 'selectWeapon' && w && (own.def.kind === 'air' ? isStore(w) : !isSecondary(own.def, w))) { own.body.activeWeapon = a.weapon; this.hold(a.weapon); }
    if (a.type === 'selectAmmo' && own.selectAmmo(a.weapon, a.ammo)) this.hold(a.weapon);
    if (a.type === 'salvo' && own.selectSalvo(a.weapon, a.count)) this.hold(a.weapon);
    if (a.type === 'flaps' && own.def.kind === 'air') { const no = pressFlaps(own.body, own.def, indicated(own.body)); if (no) this.notice(no, 'bad'); }
    if (a.type === 'gear' && own.def.kind === 'air' && !own.body.grounded) own.body.gearDown = !own.body.gearDown;
  }
  spawn(defId: VehicleId, opts: SpawnOptions) {
    if (this.reconnecting || !this.ready) return 'Reconnecting to the server';
    if (this.spawning) return 'Deploying';
    const err = spawnError(this.world, this.map, this.localPlayerId, defId, opts);
    if (err) return err;
    this.spawning = true;
    this.spawnAt = now();
    this.refused = null;
    this.link.send({ t: 'spawn', req: ++this.spawnReq, def: defId, opts });
    return null;
  }
  take(vehicleId: number): string | null {
    if (this.reconnecting || !this.ready) return 'Reconnecting to the server';
    if (this.spawning) return 'Deploying';
    this.spawning = true;
    this.spawnAt = now();
    this.refused = null;
    this.link.send({ t: 'take', req: ++this.spawnReq, vehicle: vehicleId });
    return null;
  }
  notice(text: string, tone: 'info' | 'good' | 'bad') { this.events.push({ t: 'notice', to: this.localPlayerId, text, tone }); }
  dispose() { if (!this.superseded) this.link.leave(); this.superseded = true; this.ready = false; }
}
