import { Vector3 } from 'three';
import type { Blocs, Era, MapId, Team, VehicleId } from '../core/types/ids.ts';
import type { ControlInput, PlayerAction, SpawnOptions } from '../core/types/input.ts';
import type { PlayerState, WorldState } from '../core/types/state.ts';
import type { SimEvent } from '../core/types/events.ts';
import type { WeatherPlan } from '../core/types/weather.ts';
import { news, record } from '../world/props/heft.ts';
import { spawnError } from '../battle/match/spawn.ts';
import { sideShut } from '../battle/match/seats.ts';
import type { GameMap } from '../world/map.ts';
import { blankWeather, stepWeather, weatherAt } from '../world/weather.ts';
import { unpackIds } from './ids.ts';
import type { Steps } from './poses.ts';
import { S_BREAK, ShellTable, applyChange, applyStat, buildVehicle, copyPose, decodeBreaks, decodeSnapshot, newPose, unpackEvent, type FxRecord, type PlayerWire, type Changes, type ServerMsg, type StatWire, type VehicleWire, type WorldWire } from './protocol.ts';
import { Track } from './track.ts';
import { NetSession, type MatchMsg, type NetLink } from './link.ts';
import { now, Timing } from './timing.ts';
import { Timeline } from './timeline.ts';
import { SeenShells } from './seen-shells.ts';
import { OwnVehicle } from './own-vehicle.ts';

type InitMsg = Extract<ServerMsg, { t: 'init' }>;

const SPAWN_WAIT_S = 6;
const blankWorld = (m: { era: Era; sleds?: boolean; groundOnly?: boolean; places?: number; blocs?: Blocs; map: MapId; weather: WeatherPlan; stake: number; lastsS: number }): WorldState => ({
  time: 0, era: m.era, ...(m.sleds && { sleds: true }), ...(m.blocs && { blocs: m.blocs }), ...(m.groundOnly && { groundOnly: true }), ...(m.places && { places: m.places }), sidesUntil: 0, mapId: m.map, weatherPlan: m.weather, weather: weatherAt(m.weather, 0, blankWeather()), phase: 'warmup', tickets: { blue: 1000, red: 1000 }, stake: m.stake, winner: null, endReason: null, clock: 0, lastsS: m.lastsS,
  zones: [], players: new Map(), vehicles: new Map(), shells: new Map(), smokes: [], craters: [], destroyed: new Set(), burning: new Map(),
});

export class OnlineSession extends NetSession {
  readonly world: WorldState;
  readonly map: GameMap;
  readonly localPlayerId: string;
  readonly match: number;
  superseded = false;
  private readonly link: NetLink;
  private readonly timing = new Timing();
  private readonly timeline: Timeline;
  private readonly shells: SeenShells;
  private readonly own: OwnVehicle;
  private table = new ShellTable();
  private ready = false;
  private readonly tracks = new Map<number, Track>();
  private readonly slots = new Map<number, number>();
  private readonly bases = new Map<number, Steps>();
  private readonly stats = new Map<number, StatWire>();
  private spawnReq = 0;
  private spawnAt = 0;
  private watching: number | null = null;

  constructor(map: GameMap, m: MatchMsg, link: NetLink) {
    super();
    this.map = map;
    this.localPlayerId = m.me;
    this.match = m.match;
    this.link = link;
    this.world = blankWorld(m);
    map.bind?.(this.world.destroyed);
    this.timeline = new Timeline(this.world, map, this.timing);
    this.shells = new SeenShells(this.world, map, this.timing, this.timeline);
    this.own = new OwnVehicle(this.world, map, this.timing, this.timeline, this.tracks, link);
    this.timeline.onSkip = () => { this.shells.skip(); };
  }

  get initialised(): boolean { return this.ready; }
  get clock() { return this.timing.clock; }
  get rtt() { return this.timing.rtt; }
  get corrections() { return this.own.corrections; }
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
        this.timeline.schedule(m.at, () => { for (const g of gone) this.dropVehicle(g.id, g.track); });
        break;
      }
      case 's': {
        const later: StatWire[] = [];
        for (const c of m.list) {
          const was = this.stats.get(c.id);
          if (!was) continue;
          const s = applyChange(was, c);
          this.stats.set(c.id, s);
          if (s.id === this.ownId) this.own.stat(s); else later.push(s);
        }
        if (later.length) this.timeline.schedule(m.at, () => { for (const s of later) { const v = w.vehicles.get(s.id); if (v) applyStat(v, s, m.at); } });
        break;
      }
      case 'ev':
        for (const raw of m.e) {
          const e = unpackEvent(raw, this.table);
          if (!e || (e.t === 'reloaded' && e.vehicleId === this.ownId)) continue;
          const answer = this.own.answer(e);
          if (answer === 'old') continue;
          if (answer === 'last' || this.immediate(e)) this.timeline.apply(e); else this.timeline.schedule(m.at, () => this.timeline.apply(e));
        }
        break;
      case 'driver': this.timeline.schedule(m.at, () => { const v = w.vehicles.get(m.id); if (v) Object.assign(v, { playerId: m.player, name: m.name }); }); break;
      case 'offer': this.offers = m.list; break;
      case 'spawnFail':
        if (m.req !== this.spawnReq) break;
        this.spawning = false;
        this.refused = m.reason;
        this.timeline.events.push({ t: 'notice', to: this.localPlayerId, text: m.reason, tone: 'bad' });
        break;
      case 'fix': if (m.id === this.ownId) this.own.correct(m); break;
    }
  }
  bytes(b: ArrayBuffer) {
    if (!this.ready) return;
    if (new Uint8Array(b, 0, 1)[0] !== S_BREAK) { this.snapshot(b); return; }
    const { time, list } = decodeBreaks(b);
    this.timeline.schedule(time, () => { for (const e of list) this.timeline.apply(e); });
  }
  private snapshot(b: ArrayBuffer) {
    const s = decodeSnapshot(b, this.table, this.bases);
    this.timing.hear(s);
    this.own.hear(s.echo, s.time);
    for (const { slot, at, pose } of s.vehicles) {
      const id = this.slots.get(slot);
      if (id !== undefined && !(id === this.ownId && this.own.alive)) this.tracks.get(id)?.push(at, pose);
    }
    const mine = s.fx.filter((f) => f.r.k === 'gone' && this.shells.isOwn(f.r.id)).map((f) => f.at);
    for (const f of s.fx) {
      const r = f.r;
      if ((r.k === 'shell' || r.k === 'shot') && r.ownerId === this.ownId) this.ownFire(r, f.at);
      else if ((r.k === 'gone' || r.k === 'guide') && this.shells.isOwn(r.id)) this.shells.fx(r, f.at, true);
      else if (r.k === 'event' && (mine.some((t) => Math.abs(t - f.at) < 0.005) || this.involves(r.e))) this.timeline.events.push(r.e);
      else this.timeline.schedule(f.at, () => this.shells.fx(r, f.at, false));
    }
  }
  private get ownId(): number { return this.world.players.get(this.localPlayerId)?.vehicleId ?? -1; }

  private init(m: InitMsg) {
    const w = this.world;
    this.table = new ShellTable();
    for (const [r, d] of m.defs) this.table.add(r, d);
    this.timeline.forget();
    this.tracks.clear();
    this.slots.clear();
    this.shells.forget();
    this.own.stop();
    this.spawning = this.reconnecting = false;
    this.offers = null;
    this.timing.restart(m.at);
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
    this.own.forgetProps();
    if (this.ready) this.timeline.overlook(fallen, pits, whole.length > 0);
    if (m.chat?.length) this.timeline.events.push({ t: 'chatSync', list: m.chat });
    w.burning = new Map(m.burning);
    this.ready = true;
    if (this.watching !== null) this.watch(this.watching);
    for (const v of m.vehicles) this.addVehicle(v, m.at, true);
    for (const s of m.shells) {
      const def = typeof s.ref === 'number' ? this.table.get(s.ref) : s.ref;
      if (def) w.shells.set(s.id, { id: s.id, def, ownerId: s.owner, team: s.team, pos: new Vector3(...s.pos), vel: new Vector3(...s.vel), age: s.age, dist: 0, targetId: s.target });
    }
  }
  watch(vehicleId: number | null) {
    this.watching = vehicleId;
    if (this.ready && !this.superseded) this.link.send({ t: 'ride', vehicle: vehicleId });
  }
  private applyWorld(s: Changes<WorldWire>) {
    const w = this.world;
    if (s.tickets) [w.tickets.blue, w.tickets.red] = s.tickets;
    w.clock = s.clock ?? w.clock; w.phase = s.phase ?? w.phase; w.sidesUntil = s.sides ?? w.sidesUntil;
    if (s.winner !== undefined) w.winner = s.winner;
    if (s.end !== undefined) w.endReason = s.end;
    s.zones?.forEach((z, i) => { const t = w.zones[i]; if (t) [t.control, t.owner, t.blueIn, t.redIn] = z; });
  }
  private applyPlayers(list: PlayerWire[], gone: string[] = []) {
    const all = this.world.players;
    for (const p of list) {
      const have = all.get(p.id);
      if (have) Object.assign(have, p);
      else all.set(p.id, { name: '', team: 'blue', bot: false, vehicleId: null, sp: 0, score: 0, kills: 0, airKills: 0, assists: 0, deaths: 0, captures: 0, respawnAt: 0, artilleryAt: 0, nukeReady: false, nukeUsed: false, ping: 0, ...p } satisfies PlayerState);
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
      if (instant) w.vehicles.set(v.id, v); else this.timeline.schedule(at, () => w.vehicles.set(v.id, v));
      return;
    }
    w.vehicles.set(v.id, v);
    const p = w.players.get(this.localPlayerId);
    if (!v.alive || !p) return;
    p.vehicleId = v.id;
    this.spawning = false;
    this.own.start(v, wire, at);
  }
  private dropVehicle(id: number, track: Track | undefined) {
    this.world.vehicles.delete(id);
    if (this.tracks.get(id) === track) this.tracks.delete(id);
    if (this.own.id === id) this.own.stop();
  }
  private ownFire(r: Extract<FxRecord, { k: 'shell' | 'shot' }>, at: number) {
    const known = this.own.claim(r, at);
    if (known) {
      if (r.k === 'shell') this.shells.confirm(r, known.localId);
      return;
    }
    if (r.k === 'shell') this.shells.own(r.id);
    if (r.weapon !== null && this.own.justFired(r.weapon)) return;
    this.shells.fx(r, at, true);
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
  private immediate(e: SimEvent) {
    return this.involves(e) || !(e.t === 'hit' || e.t === 'kill' || e.t === 'track' || e.t === 'smoke' || e.t === 'spawn' || e.t === 'crater' || e.t === 'artillery' || (e.t === 'reward' && e.fall));
  }

  update(dt: number) {
    if (!this.ready) return;
    const w = this.world, c = this.clock;
    const went = this.timing.frame(dt);
    const was = w.time;
    w.time = c.server;
    stepWeather(w, was, w.time - was < 1 ? (e) => { this.timeline.events.push(e); } : null);
    this.timeline.run(c.render);
    w.clock = Math.max(0, w.clock - dt);
    for (let left = dt; left > 0; left -= 0.1) this.shells.step(Math.min(left, 0.1), this.ownId);
    for (const [id, t] of this.tracks) {
      const v = w.vehicles.get(id);
      if (!v || (id === this.ownId && this.own.alive)) continue;
      const { spread, gEffect } = v;
      t.sample(c.render, dt, v);
      v.spread = spread;
      v.gEffect = gEffect;
      if (v.fire > 0) v.fire += dt;
    }
    w.smokes = w.smokes.filter((s) => w.time - s.bornAt < s.lifeS);
    this.own.update(dt, went, this.reconnecting);
    if (this.spawning && now() - this.spawnAt > SPAWN_WAIT_S) this.spawning = false;
  }

  drainEvents() { return this.timeline.drain(); }
  setInput(input: ControlInput) { this.own.input = input; }
  act(a: PlayerAction) {
    this.link.send({ t: 'act', a });
    const no = this.own.act(a);
    if (no) this.notice(no, 'bad');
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
  chooseSide(side: Team) {
    const me = this.world.players.get(this.localPlayerId), why = !me || this.reconnecting ? 'Reconnecting to the server' : sideShut(this.world, me, side);
    if (!why) this.link.send({ t: 'side', side });
    return why;
  }
  here() { this.link.send({ t: 'here', match: this.match }); }
  vote(map: MapId) { this.link.send({ t: 'vote', map }); }
  take(vehicleId: number): string | null {
    if (this.reconnecting || !this.ready) return 'Reconnecting to the server';
    if (this.spawning) return 'Deploying';
    this.spawning = true;
    this.spawnAt = now();
    this.refused = null;
    this.link.send({ t: 'take', req: ++this.spawnReq, vehicle: vehicleId });
    return null;
  }
  notice(text: string, tone: 'info' | 'good' | 'bad') { this.timeline.events.push({ t: 'notice', to: this.localPlayerId, text, tone }); }
  dispose() { if (!this.superseded) this.link.leave(); this.superseded = true; this.ready = false; }
}
