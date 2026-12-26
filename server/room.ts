import { randomBytes, randomInt } from 'node:crypto';
import { Quaternion, Vector3 } from 'three';
import type { Blocs, MapId, Team } from '../src/core/types/ids.ts';
import type { BotFill } from '../src/core/types/lobby.ts';
import type { GroundDef, VehicleDef } from '../src/core/types/vehicles.ts';
import type { PlayerState, VehicleState } from '../src/core/types/state.ts';
import type { SimEvent } from '../src/core/types/events.ts';
import type { WeatherPlan } from '../src/core/types/weather.ts';
import { DEG, clamp, wrapPi } from '../src/core/math.ts';
import { TEAMS, sideFull, sideOf, type Wish } from '../src/net/sides.ts';
import { SenderClock } from '../src/net/clock.ts';
import { packIds } from '../src/net/ids.ts';
import { sameSteps, type Steps } from '../src/net/poses.ts';
import { traded } from '../src/content/blocs.ts';
import { getDef } from '../src/content/index.ts';
import { MAPS, mapInfo } from '../src/world/maps/list.ts';
import { planWeather } from '../src/world/weather.ts';
import {
  NO_SLOT, RESUME_S, ShellTable, SNAP_HZ, changes, compact, decodeInput, encodeBreaks, encodeFx, encodeSnapshot, encodeVehicle, packEvent, poseArray, statChange, statOf, stepsOf, vehicleWire,
  type ClientMsg, type FxRecord, type OfferWire, type PlayerWire, type Pose, type ServerMsg, type StatWire, type TimedFx, type VehicleWire, type WorldWire,
} from '../src/net/protocol.ts';
import { buried } from '../src/battle/ground/collide.ts';
import { MatchSim, RESPAWN_S, TICK, neutralInput } from '../src/battle/match/index.ts';
import { BATTLE_S } from '../src/battle/match/consts.ts';
import type { Patience } from '../src/battle/match/patience.ts';
import { SIDES_LOCKED, sidesOpenS } from '../src/battle/match/seats.ts';
import { createMap } from '../src/world/map.ts';
import { Crew, levelFlight } from './crew.ts';
import { evenOut } from './friends.ts';
import { stakesOf, type RoomHost, type RoomInfo, type RoomOptions, type RoomStats, type TestOrder } from './roomTypes.ts';
import { mayShow, wouldMiss } from './sight.ts';
import { BattleLog, type BattleNote } from './stats/battle.ts';

const SNAP_TICKS = Math.round(1 / TICK / SNAP_HZ);
const STAT_TICKS = 6, PLAYER_TICKS = 15, WORLD_TICKS = 12, REFRESH_TICKS = 60;
const IDLE_S = 600, STALE_S = 0.5, MAX_LAG_MS = 400;
const FX_BACKLOG = 600;
const WALL_DEEP_M = 1, WALL_STEP_M = 1.5;
const SIGHT_TICKS = 15, SIGHT_HOLD_S = 10, KNOWN_TICKS = 60, KNOWN_FRESH_S = 2;
const EARLY_SPAWN_S = 3;
const BAN_S = 300;
const BALLOT = 3, BALLOT_TICKS = 15;
const OFFER_TICKS = 30;
const STEADY_S = 4;

const UP = new Vector3(0, 1, 0), AHEAD = new Vector3(0, 0, 1);

interface Fx { tick: number; bytes: Uint8Array; owner: number; x: number; z: number; small: boolean; }
type SpawnMsg = Extract<ClientMsg, { t: 'spawn' }>;
interface Loan { bot: string; vehicle: number; name: string; }
interface Past extends Pick<PlayerState, 'sp' | 'sorties' | 'respawnAt' | 'team' | 'fought'> { entry: boolean; loan: Loan | null; patience: Patience; }
interface Seat {
  id: string;
  team: Team;
  wish: Wish;
  friend: string | null;
  seated: boolean;
  entry: boolean;
  loan: Loan | null;
  taking: { req: number; vehicle: number; until: number } | null;
  offer: string;
  token: string;
  name: string;
  who: string;
  purse: string;
  cid: number | null;
  lostAt: number;
  activeAt: number;
  ready: boolean;
  ping: number;
  lag: number;
  inputAt: number;
  begins: boolean;
  turret: number;
  turretAt: number;
  spin: number;
  spinAt: number;
  echo: { stamp: number; at: number; dated: number } | null;
  clock: SenderClock;
  busy: boolean;
  fix: number;
  aim: { x: number; y: number; z: number };
  sent: Map<number, { tick: number; steps: Steps }>;
  stats: Map<number, StatWire>;
  players: Map<string, PlayerWire>;
  fx: Fx[];
  known: Map<number, number>;
  eye: number | null;
  early: SpawnMsg | null;
}

/** V8 knows nothing of the 100 MB of arrays that hang on a map or its building and would leave them lying about for minutes. */
const tidy = () => { (globalThis as { gc?: (o: object) => void }).gc?.({ type: 'major', execution: 'sync', flavor: 'last-resort' }); };
const shuffle = <T>(a: T[]) => {
  for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j]!, a[i]!]; }
  return a;
};

export class Room {
  readonly stats: RoomStats = { tickMs: 0, tickMaxMs: 0, ticks: 0, vehicles: 0, shells: 0, matches: 0, rejected: 0 };
  private readonly o: RoomOptions & { bots: BotFill };
  private readonly host: RoomHost;
  private readonly seats = new Map<string, Seat>();
  private readonly byCid = new Map<number, Seat>();
  sim: MatchSim | null = null;
  private table = new ShellTable();
  private match = 0;
  private stage: { map: MapId; seed: number; weather: WeatherPlan };
  private seedAt: number;
  private blocs: Blocs | undefined;
  private readonly rotation: MapId[];
  private ballot: MapId[] = [];
  private readonly votes = new Map<string, MapId>();
  private ballotDue = false;
  private hostId: string | null = null;
  private readonly bans = new Map<string, number>();
  private loading = false;
  private over = false;
  private now = 0;
  private tickNo = 0;
  private epoch = 0;
  private slots = new Map<number, number>();
  private freeSlots: number[] = [];
  private live = new Map<number, { guided: boolean; owner: number }>();
  private lastWorld: WorldWire | null = null;
  private readonly told = new Map<string, StatWire>();
  private readonly toldPlayers = new Map<string, PlayerWire>();
  private lastWorldAt = 0;
  private lastInfo = '';
  private statsDue = false;
  private playersDue = false;
  private nextPlayer = 1;
  private readonly quit = new Map<string, Past>();
  private crew: Crew | null = null;
  private offersDue = false;

  constructor(o: RoomOptions, host: RoomHost) {
    this.o = { ...o, bots: o.bots ?? 'off' };
    this.host = host;
    this.blocs = o.blocs;
    this.seedAt = randomInt(o.seeds.length);
    this.rotation = [o.first];
    this.stage = this.plan(o.map ?? o.first, 0);
  }
  get empty(): boolean { return this.seats.size === 0; }
  private readonly log = new BattleLog();
  note(): BattleNote | null { return this.sim && this.log.note(this.match, this.sim.world, this.seats.values()); }

  join(cid: number, name: string, token: string | null, ping: number, who: string, side: Wish = 'auto', by: string | null = null) {
    let seat = token ? [...this.seats.values()].find((s) => s.token === token) : undefined;
    const resumed = seat !== undefined;
    let note: string | undefined;
    if (seat) {
      if (seat.cid !== null) { this.byCid.delete(seat.cid); this.host.drop(seat.cid, 'You joined from another window'); }
    } else {
      const wait = (this.bans.get(who) ?? 0) - this.now;
      if (wait > 0) { this.host.drop(cid, `The host removed you from this lobby. You can join again in ${Math.ceil(wait / 60)} min`); return; }
      if (this.seats.size >= this.o.max) { this.host.drop(cid, 'This lobby is full'); return; }
      const purse = `${who} ${name.toLowerCase()}`, held = [...this.seats.values()].find((s) => s.cid === null && s.purse === purse);
      const old = this.sim?.world.players.get(held?.id ?? ''), was = held && old ? this.pastOf(held, old) : this.quit.get(purse);
      const place = this.place(side, by, purse, was);
      note = place.note;
      if (held) held.loan = null;
      seat = {
        id: `p${this.nextPlayer++}`, team: place.team, wish: side, friend: by, seated: false, entry: was?.entry ?? true, loan: was?.team === place.team ? was.loan : null, taking: null, offer: 'null', token: randomBytes(18).toString('base64url'), name: this.uniqueName(name), who, purse, cid, lostAt: 0, activeAt: this.now, ready: false, ping, lag: 0, inputAt: 0, begins: false, turret: 0, turretAt: 0, spin: 0, spinAt: 0, echo: null, clock: new SenderClock(), busy: false,
        fix: 0, aim: { x: 0, y: 0, z: 1 }, sent: new Map(), stats: new Map(), players: new Map(), fx: [], known: new Map(), eye: null, early: null,
      };
      this.seats.set(seat.id, seat);
      if (!this.o.official) this.hostId ??= seat.id;
      const p = this.sim?.addPlayer(seat.id, seat.name, false, seat.team, was?.patience), renamed = this.crew?.rename(seat.name);
      if (renamed) this.announce(renamed);
      if (p && was) { p.sp = Math.min(p.sp, was.sp); p.sorties = was.sorties; p.respawnAt = was.respawnAt; p.fought = was.fought; }
      this.playersDue = true;
    }
    seat.cid = cid;
    seat.busy = false;
    seat.echo = null;
    seat.ping = ping;
    seat.activeAt = this.now;
    this.byCid.set(cid, seat);
    this.describe(seat, note);
    if (this.sim || this.loading) this.invite(seat, resumed);
    else void this.startMatch();
    this.publish();
  }
  leave(cid: number, hard: boolean) {
    const seat = this.byCid.get(cid);
    if (!seat) return;
    this.byCid.delete(cid);
    seat.cid = null;
    seat.ready = false;
    seat.early = null;
    seat.lostAt = this.now;
    this.dropTaking(seat);
    if (this.crew) this.relieve(seat, this.crew);
    else this.sim?.setInput(seat.id, this.idleInput(seat));
    if (hard) this.unseat(seat);
    this.publish();
  }
  private unseat(seat: Seat) {
    const p = this.sim?.world.players.get(seat.id);
    this.dropTaking(seat);
    if (this.crew) this.relieve(seat, this.crew);
    if (p) this.quit.set(seat.purse, this.pastOf(seat, p));
    this.seats.delete(seat.id);
    this.ballotDue = this.votes.delete(seat.id) || this.ballotDue;
    this.sim?.removePlayer(seat.id);
    if (seat.id === this.hostId) this.passHost();
    this.playersDue = true;
    if (!this.seats.size) this.reset();
    this.publish();
  }
  private pastOf(s: Seat, p: PlayerState): Past { return { sp: p.sp, sorties: p.sorties, respawnAt: p.respawnAt, team: s.team, fought: p.fought, entry: s.entry, loan: s.loan, patience: this.sim!.patienceOf(p.id) }; }
  private passHost() {
    const all = [...this.seats.values()], next = all.find((s) => s.cid !== null) ?? all[0];
    this.hostId = next?.id ?? null;
    if (!next) return;
    this.describe(next);
    this.say(next, 'You are now the host of this lobby', 'good');
  }
  private describe(s: Seat, note?: string) {
    const { id, name, origin, max, bots } = this.o;
    this.tell(s, { t: 'lobby', l: { id, name, host: s.id === this.hostId, private: this.o.private, origin, me: s.id, max, bots, side: s.team, ...(note && { note }) } });
  }
  private say(s: Seat, text: string, tone: 'info' | 'good' | 'bad') { if (s.ready) this.tell(s, { t: 'ev', at: this.time, e: [{ t: 'notice', to: s.id, text, tone }] }); }
  private kick(by: Seat, id: string) {
    const s = this.seats.get(id);
    if (by.id !== this.hostId || !s || s === by) return;
    this.bans.set(s.who, this.now + BAN_S);
    if (s.cid !== null) { this.byCid.delete(s.cid); this.host.drop(s.cid, 'The host removed you from this lobby'); }
    this.unseat(s);
    for (const o of this.seats.values()) this.say(o, `The host removed ${s.name}`, 'info');
  }
  private reset() {
    if (this.blocs && this.sim?.world.phase === 'ended') this.blocs = traded(this.blocs);
    this.sim = this.crew = null;
    this.match++;
    this.stats.vehicles = this.stats.shells = 0;
    this.live.clear();
  }
  private uniqueName(name: string) {
    const base = name || 'Commander', taken = new Set([...this.seats.values()].map((s) => s.name.toLowerCase()));
    let n = base;
    for (let i = 2; taken.has(n.toLowerCase()); i++) n = `${base} ${i}`;
    return n;
  }

  private people(counts: (s: Seat) => boolean) {
    const n = { blue: 0, red: 0 };
    for (const s of this.seats.values()) if (counts(s)) n[s.team]++;
    return n;
  }
  private place(wish: Wish, by: string | null, purse: string, was?: Past): { team: Team; note?: string } {
    const friend = by === null ? undefined : this.seats.get(by), asked = friend?.team ?? (wish === 'auto' ? undefined : wish), want = asked ?? was?.team, w = this.sim?.world;
    const people = this.people((s) => s.purse !== purse || s.cid !== null), why = want ? sideFull(this.o, people, want) : null;
    if (was && w && sidesOpenS(w, was) <= 0 && (this.o.private || people[was.team] < sideOf(this.o.max))) return { team: was.team, ...(asked && asked !== was.team && { note: `${SIDES_LOCKED}. You are on ${was.team === 'blue' ? 'Blue' : 'Red'}` }) };
    if (want && !why) return { team: want };
    const d = people.blue - people.red, team = d < 0 ? 'blue' : d > 0 ? 'red' : TEAMS[randomInt(2)];
    return asked ? { team, note: `${why}. You are on ${team === 'blue' ? 'Blue' : 'Red'}` } : { team };
  }
  private chooseSide(s: Seat, wish: Wish) {
    s.wish = wish;
    const people = this.people((x) => x !== s), sim = this.sim, over = sim?.world.phase === 'ended';
    const want = wish !== 'auto' ? wish : people.blue === people.red ? s.team : people.blue < people.red ? 'blue' : 'red';
    if (want === s.team) { this.describe(s); return; }
    const why = sideFull(this.o, people, want) ?? (sim && !over ? sim.changeSide(s.id, want) : null);
    if (why) { this.describe(s, why); return; }
    s.team = want;
    s.friend = null;
    s.early = s.loan = null;
    this.dropTaking(s);
    this.playersDue = this.statsDue = this.offersDue = true;
    this.describe(s);
    this.publish();
  }

  private announce(v: VehicleState) {
    this.playersDue = this.offersDue = true;
    for (const s of this.seats.values()) if (s.ready && s.id !== v.playerId && s.known.has(v.id)) this.tell(s, { t: 'driver', at: this.time, id: v.id, player: v.playerId, name: v.name });
  }
  private dropTaking(s: Seat) {
    const m = s.taking && this.crew?.driverOf(s.taking.vehicle);
    if (m?.guest === s.id) m.guest = null;
    s.taking = null;
  }
  private relieve(s: Seat, crew: Crew) {
    const v = this.vehicleOf(s), p = this.sim!.world.players.get(s.id);
    s.seated = false;
    if (!v?.alive || !p) return;
    s.loan = { bot: crew.relieve(s.id).id, vehicle: v.id, name: getDef(v.defId).name };
    p.respawnAt = Math.max(p.respawnAt, this.time + RESPAWN_S);
    this.announce(v);
  }
  private handBack(s: Seat): [text: string, tone: 'good' | 'bad'] | null {
    const l = s.loan, crew = this.crew;
    s.loan = null;
    if (!l || !crew) return null;
    const v = this.sim!.world.vehicles.get(l.vehicle), m = crew.find(l.bot);
    if (!v?.alive) return [`Your ${l.name} was lost while you were away`, 'bad'];
    if (!m || crew.driverOf(v.id) !== m || m.guest !== null) return [`Somebody else drives your ${l.name} now`, 'bad'];
    this.handOver(s, crew, m.id, v);
    return [`You are back in your ${l.name}`, 'good'];
  }
  private handOver(s: Seat, crew: Crew, botId: string, v: VehicleState) {
    crew.give(crew.find(botId)!, s.id);
    s.seated = true;
    s.entry = false;
    s.early = s.taking = null;
    s.fix = 0;
    s.turretAt = s.spinAt = s.inputAt = this.now;
    s.spin = 20 * DEG;
    s.begins = true;
    this.statsDue = true;
    this.announce(v);
  }
  private take(s: Seat, req: number, vehicle: number) {
    const { world: w } = this.sim!, v = w.vehicles.get(vehicle), m = this.crew?.driverOf(vehicle);
    const why = !s.entry || !this.crew ? 'You can take over a vehicle only once, on joining a battle' : w.phase === 'ended' ? 'The battle is over'
      : !v?.alive ? 'That vehicle has just been lost. Choose another' : v.team !== s.team ? 'That vehicle is not on your side' : !m || (m.guest !== null && m.guest !== s.id) ? 'Somebody else has just taken it. Choose another' : null;
    if (why) { this.tell(s, { t: 'spawnFail', req, reason: why }); return; }
    this.dropTaking(s);
    m!.guest = s.id;
    s.taking = { req, vehicle, until: this.now + STEADY_S };
    this.offersDue = true;
    this.finishTaking(s, s.taking);
  }
  private finishTaking(s: Seat, t: NonNullable<Seat['taking']>) {
    const crew = this.crew!, w = this.sim!.world, v = w.vehicles.get(t.vehicle), m = crew.driverOf(t.vehicle);
    if (!v || !m) { s.taking = null; this.tell(s, { t: 'spawnFail', req: t.req, reason: 'That vehicle has just been lost. Choose another' }); return; }
    if (!crew.steady(m) && this.now < t.until) return;
    const was = v.name;
    this.handOver(s, crew, m.id, v);
    this.sync();
    this.reveal(s, v, true);
    this.say(s, `You have taken over ${was}${was.endsWith('s') ? "'" : "'s"} ${getDef(v.defId).name}`, 'good');
  }
  private wheelOf(s: Seat): VehicleWire['wheel'] {
    const i = this.sim!.inputOf(s.id)!, r = (n: number) => Math.round(n * 1000) / 1000;
    return { throttle: r(i.throttle), steer: r(i.steer), brake: i.brake, aim: [r(i.aim.x), r(i.aim.y), r(i.aim.z)], lagS: r(s.ping / 1000) };
  }
  private sendOffers() {
    this.offersDue = false;
    const list = new Map<Team, OfferWire[]>(), open = this.crew && this.sim!.world.phase !== 'ended';
    for (const s of this.seats.values()) {
      if (!s.ready) continue;
      if (open && s.entry && !list.has(s.team)) list.set(s.team, this.crew!.offers(s.team));
      const j = open && s.entry ? JSON.stringify(list.get(s.team)) : 'null';
      if (j === s.offer) continue;
      s.offer = j;
      if (s.cid !== null) this.host.send([s.cid], `{"t":"offer","list":${j}}`);
    }
  }
  private idleInput(seat: Seat) {
    const i = neutralInput(), v = this.vehicleOf(seat);
    i.brake = true;
    if (v) {
      i.aim.set(0, 0, 1).applyQuaternion(v.quat);
      if (getDef(v.defId).kind === 'air') return levelFlight(v);
    }
    return i;
  }

  private plan(map: MapId, seed: number) { return { map, seed, weather: planWeather(mapInfo(map).climate, randomInt(2 ** 31)) }; }
  private async startMatch() {
    if (this.loading) return;
    this.loading = true;
    const seed = this.o.seeds[this.seedAt % this.o.seeds.length], id = this.nextMap();
    this.match++;
    this.seedAt++;
    if (this.sim && this.blocs) this.blocs = traded(this.blocs);
    this.sim = this.crew = null;
    if (this.o.bots === 'off' && !this.o.private) for (const s of evenOut([...this.seats.values()])) this.describe(s, 'You changed sides so that both have the same number of players');
    const { weather } = this.stage = this.plan(id, seed);
    for (const s of this.seats.values()) { this.forget(s); this.invite(s, false); }
    try {
      tidy();
      const map = await createMap(id, seed);
      map.undress();
      tidy();
      const sim = new MatchSim({
        era: this.o.era, map, weather, seed: randomInt(2 ** 31), stakes: stakesOf(this.o, id), durationS: this.o.durationS, warmupS: this.o.warmupS, externalMovement: true, sleds: this.o.sleds, blocs: this.blocs,
      });
      sim.onOver = () => { this.over = true; };
      this.over = false;
      this.table = new ShellTable();
      this.table.onNew = (ref, def) => this.broadcast({ t: 'def', list: [[ref, def]] });
      this.slots = new Map();
      this.freeSlots = Array.from({ length: NO_SLOT }, (_, i) => NO_SLOT - 1 - i);
      this.live = new Map();
      this.told.clear();
      this.toldPlayers.clear();
      this.quit.clear();
      for (const s of this.seats.values()) {
        sim.addPlayer(s.id, s.name, false, s.team);
        s.seated = s.cid !== null;
        s.entry = false;
        s.loan = s.taking = null;
      }
      this.sim = sim;
      this.crew = this.o.bots === 'off' ? null : new Crew({
        sim, grade: this.o.bots, side: sideOf(this.o.max),
        people: () => { const n = { blue: 0, red: 0 }; for (const s of this.seats.values()) if (s.seated) n[sim.world.players.get(s.id)?.team ?? s.team]++; return n; },
        taken: () => new Set([...this.seats.values()].map((s) => s.name.toLowerCase())),
        watched: (v) => [...this.seats.values()].some((s) => { const me = s.ready && s.cid !== null && this.vehicleOf(s); return !!me && wouldMiss(sim.world, map, me, v); }),
      });
      this.stats.matches++;
      for (const s of this.seats.values()) if (s.ready) this.init(s);
    } finally { this.loading = false; }
    if (!this.seats.size) this.reset();
    this.publish();
  }
  private nextMap() {
    if (this.o.map) return this.o.map;
    const wish = this.favourite();
    this.ballot = [];
    this.votes.clear();
    if (wish) { const i = this.rotation.indexOf(wish); if (i >= 0) this.rotation.splice(i, 1); return wish; }
    if (!this.rotation.length) this.rotation.push(...this.others());
    return this.rotation.shift()!;
  }
  private others() { return shuffle(MAPS.map((m) => m.id).filter((id) => id !== this.stage.map)); }
  private count() { return this.ballot.map((id) => [...this.votes.values()].filter((x) => x === id).length); }
  private favourite() { const n = this.count(), most = Math.max(0, ...n); return most ? this.ballot[n.indexOf(most)] : undefined; }
  private callVote() {
    this.ballot = [...new Set([...this.rotation, ...this.others()])].slice(0, BALLOT);
    this.ballotDue = true;
  }
  private sendBallot(s: Seat) { this.tell(s, { t: 'ballot', b: { maps: this.ballot, votes: this.count(), mine: this.votes.get(s.id) ?? null } }); }
  private invite(s: Seat, resumed: boolean) {
    s.ready = false;
    this.tell(s, { t: 'match', match: this.match, lobby: this.o.id, me: s.id, token: s.token, ...this.stage, era: this.o.era, sleds: this.o.sleds, blocs: this.blocs, stake: stakesOf(this.o, this.stage.map).tickets, lastsS: this.o.durationS ?? BATTLE_S, resumed });
  }
  private forget(s: Seat) {
    s.sent.clear();
    s.stats.clear();
    s.players.clear();
    s.known.clear();
    s.early = null;
    s.offer = 'null';
    s.fx = [];
    s.fix = 0;
    s.clock = new SenderClock();
  }
  private init(s: Seat) {
    const sim = this.sim!, w = sim.world, news = this.handBack(s);
    this.forget(s);
    s.ready = false;
    this.sync();
    s.ready = true;
    const vehicles = [...w.vehicles.values()].filter((v) => this.slots.has(v.id) && this.sees(s, v)).map((v) => vehicleWire(v, this.slots.get(v.id)!, w.time, this.audience(s, v)));
    if (news?.[1] === 'good') for (const v of vehicles) if (v.player === s.id && v.stat.alive) v.wheel = this.wheelOf(s);
    for (const v of vehicles) { s.known.set(v.id, w.time + SIGHT_HOLD_S); s.stats.set(v.id, v.stat); }
    const players = [...w.players.values()].map((p) => this.playerWire(p, s));
    for (const p of players) s.players.set(p.id, p);
    this.lastWorld = null;
    this.tell(s, {
      t: 'init', at: w.time, match: this.match, world: this.worldWire(), players, vehicles,
      shells: [...w.shells.values()].map((b) => ({ id: b.id, ref: this.table.ref(b.def), owner: b.ownerId, team: b.team, pos: b.pos.toArray(), vel: b.vel.toArray(), age: b.age, target: b.targetId })),
      smokes: w.smokes.map((c) => compact(c) as typeof c), craters: w.craters.map((c) => compact(c) as typeof c), destroyed: packIds(w.destroyed), burning: [...w.burning], defs: [...this.table.dynamic],
    });
    if (news) this.say(s, ...news);
    if (this.ballot.length) this.sendBallot(s);
    this.offersDue = true;
  }

  message(cid: number, m: ClientMsg) {
    const s = this.byCid.get(cid);
    if (!s) return;
    s.activeAt = this.now;
    if (m.t === 'kick') { this.kick(s, m.player); return; }
    if (m.t === 'side') { this.chooseSide(s, m.side); return; }
    if (m.t === 'ready') {
      if (m.match !== this.match || s.ready) return;
      s.ready = true;
      if (this.sim) this.init(s);
      return;
    }
    const sim = this.sim;
    if (!sim || !s.ready) return;
    if (m.t === 'vote') { if (this.ballot.includes(m.map)) { this.votes.set(s.id, m.map); this.ballotDue = true; } }
    else if (m.t === 'spawn') {
      const wait = (sim.world.players.get(s.id)?.respawnAt ?? 0) - sim.world.time;
      if (wait > 0 && wait < EARLY_SPAWN_S) s.early = m; else this.spawn(s, sim, m);
    } else if (m.t === 'take') this.take(s, m.req, m.vehicle);
    else if (m.t === 'crush') sim.runDown(s.id, m.ids);
    else if (m.t === 'act') {
      const v = this.vehicleOf(s), a = m.a, weapons = v ? getDef(v.defId).weapons : [];
      if (a.type === 'selectWeapon' && a.weapon >= weapons.length) return;
      if (a.type === 'selectAmmo' && a.ammo >= (weapons[a.weapon]?.ammo.length ?? 0)) return;
      sim.act(s.id, a);
      this.statsDue = true;
    }
  }
  private spawn(s: Seat, sim: MatchSim, m: SpawnMsg) {
    s.early = null;
    if (s.taking) return;
    const reason = getDef(m.def).era === this.o.era ? sim.spawn(s.id, m.def, m.opts) : 'That vehicle is not available in this era';
    if (reason) { this.tell(s, { t: 'spawnFail', req: m.req, reason }); return; }
    sim.setInput(s.id, this.idleInput(s));
    s.begins = false;
    s.fix = 0;
    s.seated = true;
    s.entry = false;
    this.playersDue = this.statsDue = this.offersDue = true;
    this.sync();
  }
  input(cid: number, b: Uint8Array) {
    const s = this.byCid.get(cid), sim = this.sim;
    if (!s?.ready || !sim) return;
    const v = this.vehicleOf(s), k = decodeInput(b);
    if (!k || !v?.alive || k.vehicle !== v.id || k.air !== (getDef(v.defId).kind === 'air')) return;
    const quiet = this.now - s.inputAt;
    s.activeAt = s.inputAt = this.now;
    s.aim = k.input.aim;
    const at = (performance.now() - this.epoch) / 1000, dated = s.clock.time(k.stamp, at, sim.poseAge(v.id) > 0 ? at : this.reached(v, k.pose, at)), ago = sim.world.time - dated;
    s.echo = { stamp: k.stamp, at: performance.now(), dated };
    s.lag += (clamp((sim.world.time - k.view) * 1000, 0, MAX_LAG_MS) - s.lag) * 0.25;
    sim.setInput(s.id, k.input);
    if (k.fix !== s.fix) return;
    const def = getDef(v.defId);
    if (def.kind === 'ground') this.limitTurret(s, v, def, k.pose);
    const late = s.begins && quiet > STALE_S && v.pos.distanceTo(k.pose.pos) > 1;
    s.begins = false;
    if (late || this.whirls(s, v, def, k.pose) || (def.kind === 'ground' && this.throughWall(v, def, k.pose, quiet)) || (!sim.applyPose(s.id, { ...k.pose, fate: k.fate, shot: k.shot }, ago) && v.alive)) {
      this.stats.rejected++;
      s.fix = (s.fix + 1) & 255;
      this.tell(s, { t: 'fix', n: s.fix, id: v.id, pose: poseArray(v), hard: false });
    }
  }
  private reached(v: VehicleState, p: Pose, at: number) {
    const v2 = v.vel.lengthSq();
    return v2 < 9 ? at : clamp(this.sim!.world.time - this.nose.copy(v.pos).sub(p.pos).dot(v.vel) / v2, at - 0.25, at + 0.05);
  }
  private limitTurret(s: Seat, v: VehicleState, def: GroundDef, p: Pose) {
    const rate = (def.turret.traverseDegS * 1.3 + def.hullTraverseDegS * 1.5) * DEG, dt = this.now - s.turretAt;
    s.turretAt = this.now;
    s.turret = Math.min(s.turret + rate * dt, rate * 0.6 + 0.1);
    const turn = wrapPi(p.turretYaw - v.turretYaw), step = clamp(turn, -s.turret, s.turret);
    s.turret -= Math.abs(step);
    if (step !== turn) p.turretYaw = wrapPi(v.turretYaw + step);
  }
  private readonly nose = new Vector3();
  private readonly turned = new Vector3();
  private whirls(s: Seat, v: VehicleState, def: VehicleDef, to: Pose) {
    const air = def.kind === 'air', rate = (air ? def.rates.pitchDegS * 1.5 + 30 : def.hullTraverseDegS * 1.5 + 60) * DEG, burst = (air ? 20 : 30) * DEG, dt = Math.min(this.now - s.spinAt, 2);
    s.spinAt = this.now;
    s.spin = dt > 0.1 ? Math.min(s.spin, burst) + rate * dt : s.spin > burst ? Math.max(burst, s.spin - rate * dt) : Math.min(burst, s.spin + rate * dt);
    const turn = this.nose.copy(AHEAD).applyQuaternion(v.quat).angleTo(this.turned.copy(AHEAD).applyQuaternion(to.quat));
    if (turn > s.spin) return true;
    s.spin -= turn;
    return false;
  }
  private readonly probe = { pos: new Vector3(), quat: new Quaternion() };
  private throughWall(v: VehicleState, def: GroundDef, to: Pose, quiet: number) {
    const { map, world } = this.sim!, at = this.probe, n = quiet > 0.25 ? 1 : clamp(Math.ceil(v.pos.distanceTo(to.pos) / WALL_STEP_M), 1, 16);
    for (let i = 1; i <= n; i++) {
      at.pos.lerpVectors(v.pos, to.pos, i / n);
      at.quat.slerpQuaternions(v.quat, to.quat, i / n);
      const deep = buried(at, def, map, world.destroyed);
      if (deep > WALL_DEEP_M && deep > buried(v, def, map, world.destroyed) + 0.05) return true;
    }
    return false;
  }
  teleport(playerId: string, x: number, z: number, yaw: number) {
    const s = this.seats.get(playerId), v = this.sim?.world.vehicles.get(this.sim.world.players.get(playerId)?.vehicleId ?? -1);
    if (!v?.alive) return;
    v.pos.set(x, this.sim!.map.height(x, z), z);
    v.quat.setFromAxisAngle(UP, yaw);
    v.vel.set(0, 0, 0);
    if (!s) return;
    s.fix = (s.fix + 1) & 255;
    this.tell(s, { t: 'fix', n: s.fix, id: v.id, pose: poseArray(v), hard: true });
  }
  testOrder(o: TestOrder) {
    const w = this.sim?.world, p = w && [...w.players.values()].find((x) => x.name === o.player);
    if (!w) return;
    if (o.tickets) Object.assign(w.tickets, o.tickets);
    if (o.clock !== undefined) w.clock = o.clock;
    if (!p) return;
    if (o.sp !== undefined) p.sp = o.sp;
    if (o.kills !== undefined) p.kills = o.kills;
    if (o.into) {
      if (p.vehicleId !== null) this.sim!.destroy(p.vehicleId, 'crew');
      Object.assign(p, { sp: 5000, respawnAt: 0 });
      this.sim!.spawn(p.id, o.into, { point: getDef(o.into).kind === 'air' ? 'air' : 1 });
    }
    const v = p.vehicleId === null ? undefined : w.vehicles.get(p.vehicleId);
    if (!o.at || !v) return;
    this.teleport(p.id, ...o.at);
    v.invulnerableUntil = 0;
    this.playersDue = this.statsDue = true;
  }
  setPing(cid: number, ms: number) {
    const s = this.byCid.get(cid);
    if (s) s.ping = ms;
  }
  setBusy(cid: number, on: boolean) {
    const s = this.byCid.get(cid);
    if (s) s.busy = on;
  }

  private get time(): number { return this.sim?.world.time ?? 0; }
  private vehicleOf(s: Seat) {
    const id = this.sim?.world.players.get(s.id)?.vehicleId;
    return id === null || id === undefined ? undefined : this.sim!.world.vehicles.get(id);
  }
  private audience(s: Seat, v: VehicleState) {
    return v.playerId === s.id ? 'own' : this.sim!.world.players.get(s.id)?.team === v.team ? 'ally' : 'enemy';
  }

  tick(due = performance.now()) {
    this.now += TICK;
    for (const s of this.seats.values()) {
      if (s.cid === null && this.now - s.lostAt > RESUME_S) this.unseat(s);
      else if (s.cid !== null && this.now - s.activeAt > IDLE_S) { const cid = s.cid; this.leave(cid, true); this.host.drop(cid, 'Removed for inactivity'); }
    }
    const sim = this.sim;
    if (!sim) return;
    const w = sim.world;
    for (const s of this.seats.values()) {
      sim.setPing(s.id, s.lag);
      if (this.now - s.inputAt > STALE_S && s.inputAt > 0) { s.inputAt = 0; sim.setInput(s.id, this.idleInput(s)); }
      if (s.early && (w.players.get(s.id)?.respawnAt ?? 0) <= w.time) this.spawn(s, sim, s.early);
      if (s.taking) this.finishTaking(s, s.taking);
    }
    this.crew?.step();
    sim.step(TICK);
    this.epoch = due - w.time * 1000;
    this.tickNo++;
    const events = sim.drainEvents();
    this.sync();
    this.collect(events);
    if (this.statsDue || this.tickNo % STAT_TICKS === 0) this.sendStats();
    if (this.playersDue || this.tickNo % PLAYER_TICKS === 0) this.sendPlayers();
    this.sendEvents(events);
    if (this.offersDue || this.tickNo % OFFER_TICKS === 0) this.sendOffers();
    if (this.tickNo % WORLD_TICKS === 0) this.sendWorld();
    if (this.tickNo % SNAP_TICKS === 0) this.sendSnapshots();
    if (this.tickNo % 30 === 0) this.publish();
    if (w.phase === 'ended' && !this.o.map && !this.ballot.length) this.callVote();
    if (this.ballotDue && this.tickNo % BALLOT_TICKS === 0) { this.ballotDue = false; for (const s of this.seats.values()) if (s.ready) this.sendBallot(s); }
    this.stats.vehicles = w.vehicles.size;
    this.stats.shells = w.shells.size;
    if (this.over) void this.startMatch();
  }

  private sees(s: Seat, v: VehicleState) {
    const { world, map } = this.sim!, p = world.players.get(s.id);
    return !p || mayShow(world, map, p, this.vehicleOf(s), v);
  }
  private lose(s: Seat, ids: number[]) {
    for (const id of ids) {
      s.known.delete(id);
      s.stats.delete(id);
      s.sent.delete(this.slots.get(id)!);
    }
    this.tell(s, { t: 'v-', at: this.time, ids });
  }
  private reveal(s: Seat, v: VehicleState, taken = false): void {
    const slot = this.slots.get(v.id), w = this.sim!.world, told = s.known.has(v.id);
    if (slot === undefined) return;
    s.known.set(v.id, w.time + SIGHT_HOLD_S);
    if (told && !taken) return;
    const wire = vehicleWire(v, slot, w.time, this.audience(s, v));
    if (taken) wire.wheel = this.wheelOf(s);
    s.stats.set(v.id, wire.stat);
    this.tell(s, { t: 'v+', at: w.time, v: compact(wire) as typeof wire });
  }
  /** Must run before any message refers to a vehicle. */
  private sync() {
    const w = this.sim!.world, gone: number[] = [];
    for (const id of this.slots.keys()) if (!w.vehicles.has(id)) gone.push(id);
    for (const s of this.seats.values()) {
      const lost = gone.filter((id) => s.known.has(id));
      if (lost.length) this.lose(s, lost);
    }
    for (const id of gone) {
      this.freeSlots.unshift(this.slots.get(id)!);
      this.slots.delete(id);
    }
    for (const v of w.vehicles.values()) {
      if (this.slots.has(v.id)) continue;
      const slot = this.freeSlots.pop();
      if (slot !== undefined) this.slots.set(v.id, slot);
    }
    let turn = this.tickNo;
    for (const s of this.seats.values()) {
      if (!s.ready) continue;
      const p = w.players.get(s.id), moved = p !== undefined && p.vehicleId !== s.eye;
      if (moved) s.eye = p.vehicleId;
      for (const v of w.vehicles.values()) {
        const until = s.known.get(v.id), told = until !== undefined, sure = !v.alive || v.team === p?.team || (v.loudUntil ?? 0) > w.time;
        if (sure ? !told || (this.tickNo + v.id) % SIGHT_TICKS === 0 : (told ? until - w.time < SIGHT_HOLD_S - KNOWN_FRESH_S && (turn + v.id) % KNOWN_TICKS === 0 : moved || (turn + v.id) % SIGHT_TICKS === 0) && this.sees(s, v)) this.reveal(s, v);
        else if (told && w.time > until) this.lose(s, [v.id]);
      }
      turn++;
    }
  }
  private queue(r: FxRecord, owner: number, p: { x: number; z: number }, small: boolean) {
    const f: Fx = { tick: this.tickNo, bytes: encodeFx(r, this.table), owner, x: p.x, z: p.z, small };
    for (const s of this.seats.values()) if (s.ready && this.wants(s, f)) s.fx.push(f);
  }
  private wants(s: Seat, f: Fx) {
    const v = this.vehicleOf(s);
    if (!f.small || !v || f.owner === v.id) return true;
    const d = Math.hypot(f.x - v.pos.x, f.z - v.pos.z);
    return d < 2500 || (d < 6000 && (this.tickNo + f.bytes[1]) % 3 === 0);
  }
  private collect(events: SimEvent[]) {
    const w = this.sim!.world, shots = events.filter((e) => e.t === 'shot');
    for (const b of w.shells.values()) {
      if (this.live.has(b.id)) continue;
      const guided = b.def.guidance !== undefined && b.def.guidance.kind !== 'none';
      this.live.set(b.id, { guided, owner: b.ownerId });
      const i = shots.findIndex((e) => e.vehicleId === b.ownerId && e.shell.id === b.def.id), shot = i < 0 ? null : shots.splice(i, 1)[0];
      this.queue({ k: 'shell', id: b.id, def: b.def, ownerId: b.ownerId, team: b.team, weapon: shot?.weapon ?? null, pos: b.pos, vel: b.vel, age: b.age }, b.ownerId, b.pos, b.def.caliberMm < 24);
    }
    for (const e of shots) this.queue({ k: 'shot', ownerId: e.vehicleId, weapon: e.weapon, def: e.shell, pos: e.pos, dir: e.dir }, e.vehicleId, { x: e.pos[0], z: e.pos[2] }, e.shell.caliberMm < 24);
    for (const [id, l] of this.live) {
      const b = w.shells.get(id);
      if (!b) { this.live.delete(id); this.queue({ k: 'gone', id }, l.owner, { x: 0, z: 0 }, false); }
      else if (l.guided && this.tickNo % SNAP_TICKS === 0) this.queue({ k: 'guide', id, pos: b.pos, vel: b.vel, targetId: b.targetId ?? 0 }, l.owner, b.pos, false);
    }
    for (const e of events) {
      if (e.t === 'impact' || e.t === 'armorHit' || e.t === 'explosion' || e.t === 'flare') {
        this.queue({ k: 'event', e }, -1, { x: e.pos[0], z: e.pos[2] }, e.t === 'impact' && e.shell.caliberMm < 24);
      }
      if (e.t === 'spawn' || e.t === 'kill' || e.t === 'hit' || e.t === 'track') this.statsDue = true;
      if (e.t === 'spawn' || e.t === 'kill') this.playersDue = this.offersDue = true;
      if (e.t === 'hit') this.introduce(e.report.shooterId, e.report.victimId);
    }
  }
  private introduce(a: number, b: number) {
    const w = this.sim!.world;
    for (const [id, other] of [[a, b], [b, a]] as const) {
      const s = this.seats.get(w.vehicles.get(id)?.playerId ?? ''), v = w.vehicles.get(other);
      if (s?.ready && v) this.reveal(s, v);
    }
  }
  private hears(s: Seat, e: SimEvent) {
    const w = this.sim!.world, p = w.players.get(s.id);
    const mine = (id: number) => w.vehicles.get(id)?.playerId === s.id;
    switch (e.t) {
      case 'hit': return mine(e.report.shooterId) || mine(e.report.victimId) || p?.vehicleId === e.report.victimId;
      case 'reward': case 'film': return e.to === s.id;
      case 'notice': return e.to === null || e.to === s.id;
      case 'wait': return e.to === s.id;
      case 'chat': return !e.teamOnly || e.team === p?.team;
      case 'radio': case 'ping': case 'mark': return e.team === p?.team;
      case 'reloaded': return mine(e.vehicleId);
      case 'lased': return mine(e.victimId);
      default: return true;
    }
  }
  private sendEvents(events: SimEvent[]) {
    const broken = events.filter((e) => e.t === 'prop'), here = broken.length ? [...this.seats.values()].flatMap((s) => (s.ready && s.cid !== null ? [s.cid] : [])) : [];
    if (here.length) this.host.send(here, encodeBreaks(this.time, broken));
    const list = events.filter((e) => e.t !== 'prop' && e.t !== 'shot' && e.t !== 'impact' && e.t !== 'armorHit' && e.t !== 'explosion' && e.t !== 'flare');
    if (!list.length) return;
    const packed = new Map(list.map((e) => [e, packEvent(e, this.table)]));
    const groups = new Map<string, number[]>();
    for (const s of this.seats.values()) {
      if (!s.ready || s.cid === null) continue;
      const mine = list.filter((e) => this.hears(s, e)).map((e) => packed.get(e));
      if (!mine.length) continue;
      const text = JSON.stringify({ t: 'ev', at: this.time, e: mine } satisfies ServerMsg), g = groups.get(text);
      if (g) g.push(s.cid);
      else groups.set(text, [s.cid]);
    }
    for (const [text, cids] of groups) this.host.send(cids, text);
  }
  private latest<T extends object>(all: Map<string, T>, key: string, now: T): T {
    const was = all.get(key);
    if (was && !changes(was, now)) return was;
    all.set(key, now);
    return now;
  }
  private sendStats() {
    this.statsDue = false;
    const w = this.sim!.world, fresh = new Map<string, StatWire>(), news = new Map<StatWire, Map<StatWire, string>>();
    for (const s of this.seats.values()) {
      if (!s.ready) continue;
      const list: string[] = [];
      for (const v of w.vehicles.values()) {
        const was = s.stats.get(v.id);
        if (!was) continue;
        const a = this.audience(s, v), key = `${v.id}${a}`;
        let now = fresh.get(key);
        if (!now) fresh.set(key, (now = this.latest(this.told, key, statOf(v, w.time, a))));
        if (was === now) continue;
        s.stats.set(v.id, now);
        let from = news.get(now);
        if (!from) news.set(now, (from = new Map()));
        let j = from.get(was);
        if (j === undefined) { const c = statChange(was, now); from.set(was, (j = c ? JSON.stringify(c) : '')); }
        if (j) list.push(j);
      }
      if (list.length && s.cid !== null) this.host.send([s.cid], `{"t":"s","at":${Math.round(w.time * 1e4) / 1e4},"list":[${list.join()}]}`);
    }
    for (const key of this.told.keys()) if (!w.vehicles.has(parseInt(key))) this.told.delete(key);
  }
  private playerWire(p: PlayerState, s: Seat): PlayerWire {
    const { sp, respawnAt, artilleryAt, ...rest } = p, v = p.vehicleId === null ? undefined : this.sim!.world.vehicles.get(p.vehicleId);
    return { ...rest, fielded: v?.alive ? v.defId : null, ping: Math.round((this.seats.get(p.id)?.ping ?? 0) / 5) * 5, respawnAt: Math.round(respawnAt * 100) / 100, ...(p.id === s.id ? { sp: Math.floor(sp), artilleryAt: Math.round(artilleryAt * 100) / 100 } : {}) };
  }
  private sendPlayers() {
    this.playersDue = false;
    const w = this.sim!.world, open = new Map<string, PlayerWire>();
    for (const s of this.seats.values()) {
      if (!s.ready) continue;
      const list: PlayerWire[] = [], gone = [...s.players.keys()].filter((id) => !w.players.has(id));
      for (const id of gone) { s.players.delete(id); this.toldPlayers.delete(id); }
      for (const p of w.players.values()) {
        let now = p.id === s.id ? this.playerWire(p, s) : open.get(p.id);
        if (!now) open.set(p.id, (now = this.latest(this.toldPlayers, p.id, this.playerWire(p, s))));
        const was = s.players.get(p.id), news = was === now ? null : changes(was ?? { id: '' }, now);
        if (!news) continue;
        s.players.set(p.id, now);
        list.push({ ...news, id: p.id } as PlayerWire);
      }
      if (list.length || gone.length) this.tell(s, { t: 'p', at: w.time, list, ...(gone.length && { gone }) });
    }
  }
  private worldWire(): WorldWire {
    const w = this.sim!.world, r = (v: number, k: number) => Math.round(v * k) / k;
    return {
      tickets: [r(w.tickets.blue, 10), r(w.tickets.red, 10)], clock: r(w.clock, 10), phase: w.phase, winner: w.winner, end: w.endReason,
      zones: w.zones.map((z) => [r(z.control, 200), z.owner, z.blueIn, z.redIn]),
    };
  }
  private sendWorld(): void {
    const now = this.worldWire(), was = this.lastWorld, { clock: _, ...news } = (was && changes(was, now)) ?? {};
    if (was && !Object.keys(news).length && this.now - this.lastWorldAt < 3) return;
    this.lastWorld = now;
    this.lastWorldAt = this.now;
    this.broadcast({ t: 'w', at: this.time, w: was ? { ...news, clock: now.clock } : now });
  }
  private sendSnapshots() {
    const w = this.sim!.world, steps = new Map<number, Steps>(), encoded = new Map<Steps, Map<Steps | null, Uint8Array>>();
    for (const s of this.seats.values()) {
      if (!s.ready || s.cid === null) continue;
      if (s.busy) { if (s.fx.length > FX_BACKLOG) s.fx.splice(0, s.fx.length - FX_BACKLOG); continue; }
      const me = this.vehicleOf(s), out: Uint8Array[] = [];
      for (const v of w.vehicles.values()) {
        const slot = this.slots.get(v.id);
        if (slot === undefined || !s.known.has(v.id) || (v === me && v.alive)) continue;
        const last = s.sent.get(slot), age = last ? this.tickNo - last.tick : Infinity;
        if (age < this.interval(s, me, v)) continue;
        let now = steps.get(v.id);
        if (!now) { steps.set(v.id, (now = stepsOf(v, getDef(v.defId).kind === 'air', w.time, this.sim!.poseAge(v.id)))); encoded.set(now, new Map()); }
        if (last && age < REFRESH_TICKS && sameSteps(last.steps, now)) continue;
        const base = last?.steps ?? null, made = encoded.get(now)!;
        let b = made.get(base);
        if (!b) made.set(base, (b = encodeVehicle(slot, w.time, now, base)));
        s.sent.set(slot, { tick: this.tickNo, steps: now });
        out.push(b);
      }
      const fx: TimedFx[] = s.fx.map((f) => ({ ago: Math.min(255, this.tickNo - f.tick), bytes: f.bytes }));
      s.fx = [];
      this.host.send([s.cid], encodeSnapshot(w.time, out, fx, s.echo && { ...s.echo, heldMs: performance.now() - s.echo.at }));
      s.echo = null;
    }
  }
  private interval(s: Seat, me: VehicleState | undefined, v: VehicleState) {
    if (!me) return SNAP_TICKS * 2;
    const dx = v.pos.x - me.pos.x, dy = v.pos.y - me.pos.y, dz = v.pos.z - me.pos.z, d = Math.hypot(dx, dy, dz);
    if (d < 900 || dx * s.aim.x + dy * s.aim.y + dz * s.aim.z > d * 0.985) return SNAP_TICKS;
    return d < 2200 ? SNAP_TICKS * 2 : d < 5000 ? SNAP_TICKS * 3 : SNAP_TICKS * 4;
  }

  private tell(s: Seat, m: ServerMsg) { if (s.cid !== null) this.host.send([s.cid], JSON.stringify(m)); }
  private broadcast(m: ServerMsg) {
    const cids = [...this.seats.values()].filter((s) => s.ready && s.cid !== null).map((s) => s.cid!);
    if (cids.length) this.host.send(cids, JSON.stringify(m));
  }
  private publish(): void {
    const w = this.sim?.world, sides: RoomInfo['sides'] = { blue: [], red: [] }, full = stakesOf(this.o, this.stage.map).tickets;
    for (const s of this.seats.values()) if (s.cid !== null) sides[s.team].push(s.name);
    const i: RoomInfo = {
      players: sides.blue.length + sides.red.length, seats: this.seats.size, sides, phase: w?.phase ?? 'warmup', map: this.stage.map, ...(this.blocs && { blocs: w?.phase === 'ended' ? traded(this.blocs) : this.blocs }), host: this.hostId === null ? null : this.seats.get(this.hostId)?.name ?? null,
      tickets: w ? { blue: Math.ceil(w.tickets.blue), red: Math.ceil(w.tickets.red) } : { blue: full, red: full },
    };
    const j = JSON.stringify(i);
    if (j !== this.lastInfo) { this.lastInfo = j; this.host.info(i); }
  }
}
