import { randomInt } from 'node:crypto';
import { Vector3 } from 'three';
import type { Blocs, MapId } from '../src/core/types/ids.ts';
import type { BotFill } from '../src/core/types/lobby.ts';
import type { PlayerState } from '../src/core/types/state.ts';
import type { WeatherPlan } from '../src/core/types/weather.ts';
import { clamp } from '../src/core/math.ts';
import { sideOf, type Wish } from '../src/net/sides.ts';
import { traded } from '../src/content/blocs.ts';
import { getDef } from '../src/content/index.ts';
import { OUTDATED } from '../src/world/made/outdated.ts';
import { mapInfo } from '../src/world/maps/list.ts';
import { smallField } from '../src/world/maps/small.ts';
import { planWeather } from '../src/world/weather.ts';
import { RESUME_S, decodeInput, poseArray, type ClientMsg } from '../src/net/protocol.ts';
import { MatchSim, TICK, neutralInput } from '../src/battle/match/index.ts';
import { BATTLE_S, WARMUP_S } from '../src/battle/match/consts.ts';
import { ROUND } from '../src/battle/match/size.ts';
import { levelFlight } from './crew.ts';
import { evenOut } from './friends.ts';
import { openMap } from './maps.ts';
import { MOVED, stakesOf, type RoomHost, type RoomInfo, type RoomOptions, type RoomStats, type TestOrder } from './roomTypes.ts';
import { BattleLog, type BattleNote } from './stats/battle.ts';
import { Agenda } from './room/agenda.ts';
import { newSeat, forget, vehicleOf, type SpawnMsg, type Past, type Seat } from './room/seat.ts';
import { Post } from './room/post.ts';
import { place, sideWanted } from './room/sides.ts';
import { MapVote } from './room/map-vote.ts';
import { reached, limitTurret, whirls, throughWall } from './room/pose-checks.ts';
import { obey } from './room/test-orders.ts';
import { Battle } from './room/battle.ts';

const IDLE_S = 600, STALE_S = 0.5, MAX_LAG_MS = 400;
const EARLY_SPAWN_S = 3;
const BAN_S = 300;

const UP = new Vector3(0, 1, 0);
const BALLOT_TICKS = 15;
const LOADING_S = 120;

/** V8 knows nothing of the 100 MB of arrays that hang on a map or its building and would leave them lying about for minutes. */
const tidy = () => { (globalThis as { gc?: (o: object) => void }).gc?.({ type: 'major', execution: 'sync', flavor: 'last-resort' }); };

export class Room {
  readonly stats: RoomStats = { tickMs: 0, tickMaxMs: 0, ticks: 0, vehicles: 0, shells: 0, matches: 0, rejected: 0 };
  private readonly o: RoomOptions & { bots: BotFill };
  private readonly host: RoomHost;
  private readonly seats = new Map<string, Seat>();
  private readonly byCid = new Map<number, Seat>();
  private readonly post: Post;
  private readonly agenda = new Agenda();
  private readonly vote: MapVote;
  private battle: Battle | null = null;
  private match = 0;
  private stage: { map: MapId; weather: WeatherPlan };
  private blocs: Blocs | undefined;
  private hostId: string | null = null;
  private readonly bans = new Map<string, number>();
  private loading = false;
  private over = false;
  private retiring = false;
  /** When the clock starts at the latest, while nobody has the battle on the screen yet. */
  private waitsTill = 0;
  private lastInfo = '';
  private nextPlayer = 1;
  private readonly quit = new Map<string, Past>();

  constructor(o: RoomOptions, host: RoomHost) {
    this.o = { ...o, bots: o.bots ?? 'off' };
    this.host = host;
    this.post = new Post(host, this.seats);
    this.vote = new MapVote(o.map, o.first);
    this.blocs = o.blocs;
    this.stage = this.plan(o.map ?? o.first);
  }
  get sim(): MatchSim | null { return this.battle?.sim ?? null; }
  get empty(): boolean { return this.seats.size === 0; }
  get clock(): number { return Math.round(this.sim?.world.clock ?? this.warmupS); }
  private get warmupS() { return this.o.warmupS ?? (this.o.size ? ROUND[this.o.size].musterS : WARMUP_S); }
  private get lastsS() { return this.o.durationS ?? (this.o.size ? ROUND[this.o.size].lastsS : BATTLE_S); }
  private get rules() { const { size, max } = this.o; return { ...(size && ROUND[size].groundOnly && { groundOnly: true }), ...(!this.o.private && { places: sideOf(max) }) }; }
  private field(map: MapId) { const side = sideOf(this.o.max); return smallField(map, side, side); }
  private readonly log = new BattleLog();
  note(): BattleNote | null { return this.sim && this.log.note(this.match, this.sim.world, this.seats.values(), this.battle!.duels.list); }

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
      const got = place({ ...this.o, blocs: this.blocs }, this.seats, this.sim?.world, side, by, purse, was);
      note = got.note;
      if (held) held.loan = null;
      seat = newSeat({ id: `p${this.nextPlayer++}`, team: got.team, wish: side, friend: by, choosing: was && was.team === got.team ? was.choosing : side === 'auto' || side !== got.team, entry: was?.entry ?? true, loan: was?.team === got.team ? was.loan : null, name: this.uniqueName(name), who, purse, cid, activeAt: this.now, ping });
      this.seats.set(seat.id, seat);
      if (!this.o.official && (!this.hostId || who === this.o.owner)) this.giveHost(seat);
      const p = this.sim?.addPlayer(seat.id, seat.name, false, seat.team, was?.patience), renamed = this.battle?.crew?.rename(seat.name);
      if (renamed) this.battle?.handover.announce(renamed);
      if (p) p.choosing = seat.choosing;
      if (p && was) { p.sp = Math.min(p.sp, was.sp); p.respawnAt = was.respawnAt; p.fought = was.fought; }
      this.agenda.players = true;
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
    if (!this.battle?.handover.leave(seat)) this.sim?.setInput(seat.id, this.idleInput(seat));
    if (hard) this.unseat(seat);
    this.publish();
  }
  private unseat(seat: Seat) {
    const p = this.sim?.world.players.get(seat.id);
    this.battle?.handover.leave(seat);
    if (p) this.quit.set(seat.purse, this.pastOf(seat, p));
    this.seats.delete(seat.id);
    this.vote.forget(seat.id);
    this.sim?.removePlayer(seat.id);
    if (seat.id === this.hostId) this.passHost();
    this.agenda.players = true;
    if (!this.seats.size) this.reset();
    this.publish();
  }
  private pastOf(s: Seat, p: PlayerState): Past { return { sp: p.sp, respawnAt: p.respawnAt, team: s.team, fought: p.fought, choosing: s.choosing, entry: s.entry, loan: s.loan, patience: this.sim!.patienceOf(p.id) }; }
  private giveHost(s: Seat): void {
    const was = this.seats.get(this.hostId ?? '');
    this.hostId = s.id;
    if (s.who === this.o.owner) delete this.o.owner;
    if (was) this.describe(was);
  }
  retire() {
    this.retiring = true;
    for (const s of this.seats.values()) this.post.say(s, this.time, 'The game was updated. The page reloads by itself after this battle', 'info');
  }
  private moveOut() {
    for (const s of [...this.seats.values()]) {
      if (s.cid !== null) { this.byCid.delete(s.cid); this.host.drop(s.cid, MOVED); }
      this.unseat(s);
    }
  }
  private passHost() {
    const all = [...this.seats.values()], next = all.find((s) => s.cid !== null) ?? all[0];
    this.hostId = next?.id ?? null;
    if (!next) return;
    this.describe(next);
    this.post.say(next, this.time, 'You are now the host of this lobby', 'good');
  }
  private describe(s: Seat, note?: string) {
    const { id, name, origin, max, size, bots } = this.o;
    this.post.tell(s, { t: 'lobby', l: { id, name, host: s.id === this.hostId, private: this.o.private, origin, me: s.id, max, ...(size && { size }), bots, side: s.team, choosing: s.choosing, ...(note && { note }) } });
  }
  private kick(by: Seat, id: string) {
    const s = this.seats.get(id);
    if (by.id !== this.hostId || !s || s === by) return;
    this.bans.set(s.who, this.now + BAN_S);
    if (s.cid !== null) { this.byCid.delete(s.cid); this.host.drop(s.cid, 'The host removed you from this lobby'); }
    this.unseat(s);
    for (const o of this.seats.values()) this.post.say(o, this.time, `The host removed ${s.name}`, 'info');
  }
  private reset() {
    if (this.blocs && this.sim?.world.phase === 'ended') this.blocs = traded(this.blocs);
    this.battle = null;
    this.match++;
    this.stats.vehicles = this.stats.shells = 0;
  }
  private uniqueName(name: string) {
    const base = name || 'Commander', taken = new Set([...this.seats.values()].map((s) => s.name.toLowerCase()));
    let n = base;
    for (let i = 2; taken.has(n.toLowerCase()); i++) n = `${base} ${i}`;
    return n;
  }

  private chooseSide(s: Seat, wish: Wish) {
    s.wish = wish;
    const { sim } = this, { want, full } = sideWanted({ ...this.o, blocs: this.blocs }, this.seats, s, wish);
    if (want === s.team && !s.choosing) { this.describe(s); return; }
    const why = full ?? (sim && sim.world.phase !== 'ended' ? sim.changeSide(s.id, want) : null);
    if (why) { this.describe(s, why); return; }
    if (want !== s.team) { s.early = s.loan = null; this.battle?.handover.dropTaking(s); }
    s.team = want;
    s.friend = null;
    s.choosing = false;
    if (sim && sim.world.time < sim.world.sidesUntil) s.seated = true;
    this.agenda.players = this.agenda.stats = this.agenda.offers = true;
    this.describe(s);
    this.publish();
  }

  private settled(s: Seat, req: number) {
    if (s.choosing) this.chooseSide(s, s.team);
    if (s.choosing) this.post.tell(s, { t: 'spawnFail', req, reason: 'That side is full. Choose the other one' });
    return !s.choosing;
  }
  private idleInput(seat: Seat) {
    const i = neutralInput(), v = this.sim ? vehicleOf(this.sim.world, seat) : undefined;
    i.brake = true;
    if (v) {
      i.aim.set(0, 0, 1).applyQuaternion(v.quat);
      if (getDef(v.defId).kind === 'air') return levelFlight(v);
    }
    return i;
  }

  private plan(map: MapId) { return { map, weather: planWeather(mapInfo(map).climate, randomInt(2 ** 31)) }; }
  private async startMatch() {
    if (this.loading) return;
    this.loading = true;
    const id = this.vote.next(this.stage.map);
    this.match++;
    if (this.sim && this.blocs) this.blocs = traded(this.blocs);
    this.battle = null;
    if (this.o.bots === 'off' && !this.o.private) for (const s of evenOut([...this.seats.values()])) this.describe(s, 'You changed sides so that both have the same number of players');
    const { weather } = this.stage = this.plan(id);
    for (const s of this.seats.values()) { forget(s); this.invite(s, false); }
    try {
      tidy();
      const map = await openMap(id, this.field(id));
      map.undress();
      tidy();
      const sim = new MatchSim({
        era: this.o.era, map, weather, seed: randomInt(2 ** 31), stakes: stakesOf(this.o, id), durationS: this.lastsS, warmupS: this.warmupS, ...(this.o.size && { sidesS: ROUND[this.o.size].musterS }), ...this.rules, externalMovement: true, sleds: this.o.sleds, blocs: this.blocs,
      });
      sim.onOver = () => { this.over = true; };
      this.over = false;
      this.waitsTill = this.now + LOADING_S;
      this.quit.clear();
      for (const s of this.seats.values()) {
        sim.addPlayer(s.id, s.name, false, s.team).choosing = s.choosing;
        s.seated = s.cid !== null && !s.choosing;
        s.entry = false;
        s.loan = s.taking = null;
      }
      this.battle = new Battle(sim, this.o.bots, sideOf(this.o.max), this.seats, this.post, this.agenda);
      this.stats.matches++;
      for (const s of this.seats.values()) if (s.ready) this.init(s, this.battle);
    } finally { this.loading = false; }
    if (this.empty) this.reset();
    this.publish();
  }
  private sendBallot(s: Seat) { this.post.tell(s, { t: 'ballot', b: this.vote.paper(s.id) }); }
  private invite(s: Seat, resumed: boolean) {
    s.ready = false;
    this.post.tell(s, { t: 'match', match: this.match, lobby: this.o.id, me: s.id, token: s.token, ...this.stage, era: this.o.era, sleds: this.o.sleds, ...this.rules, ...(this.field(this.stage.map) && { small: true }), blocs: this.blocs, stake: stakesOf(this.o, this.stage.map).tickets, lastsS: this.lastsS, resumed });
  }
  private init(s: Seat, battle: Battle) {
    if (s.print !== (battle.sim.map.print ?? '')) {
      if (s.cid !== null) { this.byCid.delete(s.cid); this.host.drop(s.cid, OUTDATED); }
      this.unseat(s);
      return;
    }
    battle.welcome(s, this.match);
    if (this.vote.open) this.sendBallot(s);
    this.agenda.offers = true;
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
      s.print = m.map ?? '';
      if (this.battle) this.init(s, this.battle);
      return;
    }
    const { battle } = this, sim = battle?.sim;
    if (!battle || !sim || !s.ready) return;
    if (m.t === 'here' ? m.match === this.match : m.t === 'spawn' || m.t === 'take') this.waitsTill = 0;
    if ((m.t === 'spawn' || m.t === 'take') && !this.settled(s, m.req)) return;
    if (m.t === 'vote') this.vote.vote(s.id, m.map);
    else if (m.t === 'spawn') {
      const wait = (sim.world.players.get(s.id)?.respawnAt ?? 0) - sim.world.time;
      if (wait > 0 && wait < EARLY_SPAWN_S) s.early = m; else this.spawn(s, battle, m);
    } else if (m.t === 'take') battle.handover.take(s, m.req, m.vehicle);
    else if (m.t === 'ride') s.riding = m.vehicle;
    else if (m.t === 'crush') sim.runDown(s.id, m.ids);
    else if (m.t === 'act') {
      const v = vehicleOf(sim.world, s), a = m.a, weapons = v ? getDef(v.defId).weapons : [];
      if (a.type === 'selectWeapon' && a.weapon >= weapons.length) return;
      if (a.type === 'selectAmmo' && a.ammo >= (weapons[a.weapon]?.ammo.length ?? 0)) return;
      sim.act(s.id, a);
      this.agenda.stats = true;
    }
  }
  private spawn(s: Seat, { sim, sight }: Battle, m: SpawnMsg) {
    s.early = null;
    if (s.taking) return;
    const reason = getDef(m.def).era === this.o.era ? sim.spawn(s.id, m.def, m.opts) : 'That vehicle is not available in this era';
    if (reason) { this.post.tell(s, { t: 'spawnFail', req: m.req, reason }); return; }
    sim.setInput(s.id, this.idleInput(s));
    s.begins = false;
    s.fix = 0;
    s.seated = true;
    s.entry = false;
    this.agenda.players = this.agenda.stats = this.agenda.offers = true;
    sight.sync();
  }
  input(cid: number, b: Uint8Array) {
    const s = this.byCid.get(cid), sim = this.sim;
    if (!s?.ready || !sim) return;
    const v = vehicleOf(sim.world, s), k = decodeInput(b);
    if (!k || !v?.alive || k.vehicle !== v.id || k.air !== (getDef(v.defId).kind === 'air')) return;
    const quiet = this.now - s.inputAt;
    s.activeAt = s.inputAt = this.now;
    s.aim = k.input.aim;
    const at = (performance.now() - this.agenda.epoch) / 1000, dated = s.clock.time(k.stamp, at, sim.poseAge(v.id) > 0 ? at : reached(v, k.pose, at, sim.world.time)), ago = sim.world.time - dated;
    s.echo = { stamp: k.stamp, at: performance.now(), dated };
    s.lag += (clamp((sim.world.time - k.view) * 1000, 0, MAX_LAG_MS) - s.lag) * 0.25;
    sim.setInput(s.id, k.input);
    if (k.fix !== s.fix) return;
    const def = getDef(v.defId);
    if (def.kind === 'ground') limitTurret(s, v, def, k.pose, this.now);
    const late = s.begins && quiet > STALE_S && v.pos.distanceTo(k.pose.pos) > 1;
    s.begins = false;
    if (late || whirls(s, v, def, k.pose, this.now) || (def.kind === 'ground' && throughWall(sim, v, def, k.pose, quiet)) || (!sim.applyPose(s.id, { ...k.pose, fate: k.fate, shot: k.shot }, ago) && v.alive)) {
      this.stats.rejected++;
      s.fix = (s.fix + 1) & 255;
      this.post.tell(s, { t: 'fix', n: s.fix, id: v.id, pose: poseArray(v), hard: false });
    }
  }
  teleport(playerId: string, x: number, z: number, yaw: number) {
    const s = this.seats.get(playerId), v = this.sim?.world.vehicles.get(this.sim.world.players.get(playerId)?.vehicleId ?? -1);
    if (!v?.alive) return;
    v.pos.set(x, this.sim!.map.height(x, z), z);
    v.quat.setFromAxisAngle(UP, yaw);
    v.vel.set(0, 0, 0);
    if (!s) return;
    s.fix = (s.fix + 1) & 255;
    this.post.tell(s, { t: 'fix', n: s.fix, id: v.id, pose: poseArray(v), hard: true });
  }
  testOrder(o: TestOrder) { if (this.sim) obey(o, this.sim, this.agenda, (...at) => { this.teleport(...at); }); }
  setPing(cid: number, ms: number) { const s = this.byCid.get(cid); if (s) s.ping = ms; }
  setBusy(cid: number, on: boolean) { const s = this.byCid.get(cid); if (s) s.busy = on; }

  private get now(): number { return this.agenda.now; }
  private get time(): number { return this.sim?.world.time ?? 0; }
  tick(due = performance.now()) {
    this.agenda.now += TICK;
    for (const s of this.seats.values()) {
      if (s.cid === null && this.now - s.lostAt > RESUME_S) this.unseat(s);
      else if (s.cid !== null && this.now - s.activeAt > IDLE_S) { const cid = s.cid; this.leave(cid, true); this.host.drop(cid, 'Removed for inactivity'); }
    }
    const { battle } = this;
    if (!battle) return;
    const { sim } = battle, w = sim.world;
    for (const s of this.seats.values()) {
      sim.setPing(s.id, s.lag);
      if (this.now - s.inputAt > STALE_S && s.inputAt > 0) { s.inputAt = 0; sim.setInput(s.id, this.idleInput(s)); }
      if (s.early && (w.players.get(s.id)?.respawnAt ?? 0) <= w.time) this.spawn(s, battle, s.early);
      if (s.taking) battle.handover.finishTaking(s, s.taking);
    }
    if (this.now < this.waitsTill) sim.waitToBegin();
    battle.step(due);
    if (this.agenda.tick % 30 === 0) this.publish();
    if (w.phase === 'ended' && !this.o.map && !this.vote.open && !this.retiring) this.vote.call(this.stage.map);
    if (this.vote.due && this.agenda.tick % BALLOT_TICKS === 0) { this.vote.due = false; for (const s of this.seats.values()) if (s.ready) this.sendBallot(s); }
    this.stats.vehicles = w.vehicles.size;
    this.stats.shells = w.shells.size;
    if (this.over) { if (this.retiring) this.moveOut(); else void this.startMatch(); }
  }

  private publish(): void {
    const w = this.sim?.world, sides: RoomInfo['sides'] = { blue: [], red: [] }, full = stakesOf(this.o, this.stage.map).tickets;
    for (const s of this.seats.values()) if (s.cid !== null && !s.choosing) sides[s.team].push(s.name);
    const i: RoomInfo = {
      players: [...this.seats.values()].filter((s) => s.cid !== null).length, seats: this.seats.size, sides, phase: w?.phase ?? 'warmup', clock: this.clock, ...((!w || (w.phase === 'warmup' && this.now < this.waitsTill)) && { waits: true }), map: this.stage.map, ...(this.blocs && { blocs: w?.phase === 'ended' ? traded(this.blocs) : this.blocs }), host: this.hostId === null ? null : this.seats.get(this.hostId)?.name ?? null,
      tickets: w ? { blue: Math.ceil(w.tickets.blue), red: Math.ceil(w.tickets.red) } : { blue: full, red: full },
    };
    const j = JSON.stringify({ ...i, clock: 0 });
    if (j !== this.lastInfo) { this.lastInfo = j; this.host.info(i); }
  }
}
