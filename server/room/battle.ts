import type { BotFill } from '../../src/core/types/lobby.ts';
import type { SimEvent } from '../../src/core/types/events.ts';
import { packIds } from '../../src/net/ids.ts';
import { ShellTable, SNAP_HZ, compact, type ChatWire } from '../../src/net/protocol.ts';
import { TICK, type MatchSim } from '../../src/battle/match/index.ts';
import { Crew } from '../crew.ts';
import { wouldMiss } from '../sight.ts';
import type { Agenda } from './agenda.ts';
import { forget, eyeOf, type Seat, type Seats } from './seat.ts';
import type { Post } from './post.ts';
import { Sightings } from './sightings.ts';
import { Effects } from './effects.ts';
import { sendSnapshots } from './snapshots.ts';
import { sendEvents } from './events.ts';
import { Updates } from './updates.ts';
import { Duels } from '../stats/duels.ts';
import { Handover } from './handover.ts';

const SNAP_TICKS = Math.round(1 / TICK / SNAP_HZ);
const STAT_TICKS = 6, PLAYER_TICKS = 15, WORLD_TICKS = 12, OFFER_TICKS = 30, CHAT_HISTORY = 100;

export class Battle {
  readonly sim: MatchSim;
  readonly crew: Crew | null;
  readonly sight: Sightings;
  readonly handover: Handover;
  readonly duels = new Duels();
  private readonly table = new ShellTable();
  private readonly effects: Effects;
  private readonly updates: Updates;
  private readonly seats: Seats;
  private readonly post: Post;
  private readonly agenda: Agenda;
  private readonly chatLog: ChatWire[] = [];
  constructor(sim: MatchSim, bots: BotFill, side: number, seats: Seats, post: Post, agenda: Agenda) {
    this.sim = sim;
    this.seats = seats;
    this.post = post;
    this.agenda = agenda;
    this.table.onNew = (ref, def) => { post.toReady({ t: 'def', list: [[ref, def]] }); };
    this.crew = bots === 'off' ? null : new Crew({
      sim, grade: bots, side,
      people: () => { const n = { blue: 0, red: 0 }; for (const s of seats.values()) if (s.seated) n[sim.world.players.get(s.id)?.team ?? s.team]++; return n; },
      taken: () => new Set([...seats.values()].map((s) => s.name.toLowerCase())),
      watched: (v) => [...seats.values()].some((s) => { const me = s.ready && s.cid !== null && eyeOf(sim.world, s); return !!me && wouldMiss(sim.world, sim.map, me, v); }),
    });
    this.sight = new Sightings(sim, seats, post, agenda);
    this.effects = new Effects(sim, seats, this.table, agenda);
    this.updates = new Updates(sim, seats, post, agenda);
    this.handover = new Handover(sim, this.crew, seats, post, agenda, this.sight);
  }

  welcome(s: Seat, match: number) {
    const w = this.sim.world, news = this.handover.handBack(s);
    forget(s);
    s.ready = false;
    this.sight.sync();
    s.ready = true;
    const vehicles = this.sight.all(s, news?.[1] === 'good'), { world, players } = this.updates.begin(s);
    const team = w.players.get(s.id)?.team ?? s.team;
    const chat = this.chatLog.filter((c) => !c.teamOnly || c.team === team);
    this.post.tell(s, {
      t: 'init', at: w.time, match, world, players, vehicles,
      shells: [...w.shells.values()].map((b) => ({ id: b.id, ref: this.table.ref(b.def), owner: b.ownerId, team: b.team, pos: b.pos.toArray(), vel: b.vel.toArray(), age: b.age, target: b.targetId })),
      smokes: w.smokes.map((c) => compact(c) as typeof c), craters: w.craters.map((c) => compact(c) as typeof c), destroyed: packIds(w.destroyed), burning: [...w.burning], defs: [...this.table.dynamic],
      ...(chat.length && { chat }),
    });
    if (news) this.post.say(s, w.time, ...news);
  }
  step(due: number) {
    const { sim, agenda, seats, post } = this, w = sim.world;
    this.crew?.step();
    sim.step(TICK);
    agenda.epoch = due - w.time * 1000;
    agenda.tick++;
    const events = sim.drainEvents(), { tick } = agenda;
    this.sight.sync();
    this.collect(events);
    if (agenda.stats || tick % STAT_TICKS === 0) this.updates.sendStats();
    if (agenda.players || tick % PLAYER_TICKS === 0) this.updates.sendPlayers();
    sendEvents(w, seats, post, this.table, events);
    if (agenda.offers || tick % OFFER_TICKS === 0) this.handover.sendOffers();
    if (tick % WORLD_TICKS === 0) this.updates.sendWorld();
    if (tick % SNAP_TICKS === 0) sendSnapshots(sim, seats, this.sight, post, tick);
  }
  private collect(events: SimEvent[]) {
    this.duels.see(this.sim.world, events);
    this.effects.shells(events);
    for (const e of events) {
      this.effects.event(e);
      if (e.t === 'chat') {
        this.chatLog.push({ time: Math.max(0, Math.round(this.sim.world.time)), by: e.by, team: e.team, text: e.text, teamOnly: e.teamOnly });
        if (this.chatLog.length > CHAT_HISTORY) this.chatLog.shift();
      }
      if (e.t === 'spawn' || e.t === 'kill' || e.t === 'hit' || e.t === 'track') this.agenda.stats = true;
      if (e.t === 'spawn' || e.t === 'kill') this.agenda.players = this.agenda.offers = true;
      if (e.t === 'hit') this.sight.introduce(e.report.shooterId, e.report.victimId);
    }
  }
}
