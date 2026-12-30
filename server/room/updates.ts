import type { PlayerState } from '../../src/core/types/state.ts';
import { changes, statChange, statOf, type PlayerWire, type StatWire, type WorldWire } from '../../src/net/protocol.ts';
import type { MatchSim } from '../../src/battle/match/index.ts';
import type { Agenda } from './agenda.ts';
import { audience, type Seat, type Seats } from './seat.ts';
import type { Post } from './post.ts';

export class Updates {
  private lastWorld: WorldWire | null = null;
  private lastWorldAt = 0;
  private readonly told = new Map<string, StatWire>();
  private readonly toldPlayers = new Map<string, PlayerWire>();
  private readonly sim: MatchSim;
  private readonly seats: Seats;
  private readonly post: Post;
  private readonly agenda: Agenda;
  constructor(sim: MatchSim, seats: Seats, post: Post, agenda: Agenda) {
    this.sim = sim;
    this.seats = seats;
    this.post = post;
    this.agenda = agenda;
  }

  sendStats() {
    this.agenda.stats = false;
    const w = this.sim.world, fresh = new Map<string, StatWire>(), news = new Map<StatWire, Map<StatWire, string>>();
    for (const s of this.seats.values()) {
      if (!s.ready) continue;
      const list: string[] = [];
      for (const v of w.vehicles.values()) {
        const was = s.stats.get(v.id);
        if (!was) continue;
        const a = audience(this.sim.world, s, v), key = `${v.id}${a}`;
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
      if (list.length && s.cid !== null) this.post.send([s.cid], `{"t":"s","at":${Math.round(w.time * 1e4) / 1e4},"list":[${list.join()}]}`);
    }
    for (const key of this.told.keys()) if (!w.vehicles.has(parseInt(key))) this.told.delete(key);
  }
  sendPlayers() {
    this.agenda.players = false;
    const w = this.sim.world, open = new Map<string, PlayerWire>();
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
      if (list.length || gone.length) this.post.tell(s, { t: 'p', at: w.time, list, ...(gone.length && { gone }) });
    }
  }
  sendWorld(): void {
    const now = this.worldWire(), was = this.lastWorld, { clock: _, ...news } = (was && changes(was, now)) ?? {};
    if (was && !Object.keys(news).length && this.agenda.now - this.lastWorldAt < 3) return;
    this.lastWorld = now;
    this.lastWorldAt = this.agenda.now;
    this.post.toReady({ t: 'w', at: this.sim.world.time, w: was ? { ...news, clock: now.clock } : now });
  }
  begin(s: Seat) {
    const players = [...this.sim.world.players.values()].map((p) => this.playerWire(p, s));
    for (const p of players) s.players.set(p.id, p);
    this.lastWorld = null;
    return { world: this.worldWire(), players };
  }

  private playerWire(p: PlayerState, s: Seat): PlayerWire {
    const { sp, respawnAt, artilleryAt, ...rest } = p, v = p.vehicleId === null ? undefined : this.sim.world.vehicles.get(p.vehicleId);
    const raw = this.seats.get(p.id)?.ping ?? 0, ping = raw > 0 ? Math.max(1, Math.round(raw / 5) * 5) : 0;
    return { ...rest, fielded: v?.alive ? v.defId : null, ping, respawnAt: Math.round(respawnAt * 100) / 100, ...(p.id === s.id ? { sp: Math.floor(sp), artilleryAt: Math.round(artilleryAt * 100) / 100 } : {}) };
  }
  private worldWire(): WorldWire {
    const w = this.sim.world, r = (v: number, k: number) => Math.round(v * k) / k;
    return {
      tickets: [r(w.tickets.blue, 10), r(w.tickets.red, 10)], clock: r(w.clock, 10), phase: w.phase, sides: r(w.sidesUntil, 10), winner: w.winner, end: w.endReason,
      zones: w.zones.map((z) => [r(z.control, 200), z.owner, z.blueIn, z.redIn]),
    };
  }
  private latest<T extends object>(all: Map<string, T>, key: string, now: T): T {
    const was = all.get(key);
    if (was && !changes(was, now)) return was;
    all.set(key, now);
    return now;
  }
}
