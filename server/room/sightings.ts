import type { VehicleState } from '../../src/core/types/state.ts';
import { NO_SLOT, compact, vehicleWire, type VehicleWire } from '../../src/net/protocol.ts';
import type { MatchSim } from '../../src/battle/match/index.ts';
import { mayShow } from '../sight.ts';
import type { Agenda } from './agenda.ts';
import { eyeOf, vehicleOf, audience, type Seat, type Seats } from './seat.ts';
import type { Post } from './post.ts';

const SIGHT_TICKS = 15, SIGHT_HOLD_S = 10, KNOWN_TICKS = 60, KNOWN_FRESH_S = 2;

export class Sightings {
  private readonly slots = new Map<number, number>();
  private readonly free = Array.from({ length: NO_SLOT }, (_, i) => NO_SLOT - 1 - i);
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

  slotOf(id: number) { return this.slots.get(id); }
  /** Must run before any message refers to a vehicle. */
  sync() {
    const w = this.sim.world, gone: number[] = [];
    for (const id of this.slots.keys()) if (!w.vehicles.has(id)) gone.push(id);
    for (const s of this.seats.values()) {
      const lost = gone.filter((id) => s.known.has(id));
      if (lost.length) this.lose(s, lost);
    }
    for (const id of gone) {
      this.free.unshift(this.slots.get(id)!);
      this.slots.delete(id);
    }
    for (const v of w.vehicles.values()) {
      if (this.slots.has(v.id)) continue;
      const slot = this.free.pop();
      if (slot !== undefined) this.slots.set(v.id, slot);
    }
    let turn = this.agenda.tick;
    for (const s of this.seats.values()) {
      if (!s.ready) continue;
      const p = w.players.get(s.id), eye = eyeOf(w, s)?.id ?? null, moved = eye !== s.eye;
      s.eye = eye;
      if (vehicleOf(w, s)?.alive) s.riding = null;
      for (const v of w.vehicles.values()) {
        const until = s.known.get(v.id), told = until !== undefined, sure = !v.alive || v.team === p?.team || (v.loudUntil ?? 0) > w.time;
        if (sure ? !told || (this.agenda.tick + v.id) % SIGHT_TICKS === 0 : (told ? until - w.time < SIGHT_HOLD_S - KNOWN_FRESH_S && (turn + v.id) % KNOWN_TICKS === 0 : moved || (turn + v.id) % SIGHT_TICKS === 0) && this.sees(s, v)) this.reveal(s, v);
        else if (told && w.time > until) this.lose(s, [v.id]);
      }
      turn++;
    }
  }
  introduce(a: number, b: number) {
    const w = this.sim.world;
    for (const [id, other] of [[a, b], [b, a]] as const) {
      const s = this.seats.get(w.vehicles.get(id)?.playerId ?? ''), v = w.vehicles.get(other);
      if (s?.ready && v) this.reveal(s, v);
    }
  }
  reveal(s: Seat, v: VehicleState, taken = false): void {
    const slot = this.slots.get(v.id), w = this.sim.world, told = s.known.has(v.id);
    if (slot === undefined) return;
    s.known.set(v.id, w.time + SIGHT_HOLD_S);
    if (told && !taken) return;
    const wire = vehicleWire(v, slot, w.time, audience(this.sim.world, s, v));
    if (taken) wire.wheel = wheelOf(this.sim, s);
    s.stats.set(v.id, wire.stat);
    this.post.tell(s, { t: 'v+', at: w.time, v: compact(wire) as typeof wire });
  }
  all(s: Seat, back: boolean) {
    const w = this.sim.world, vehicles = [...w.vehicles.values()].filter((v) => this.slots.has(v.id) && this.sees(s, v)).map((v) => vehicleWire(v, this.slots.get(v.id)!, w.time, audience(w, s, v)));
    if (back) for (const v of vehicles) if (v.player === s.id && v.stat.alive) v.wheel = wheelOf(this.sim, s);
    for (const v of vehicles) { s.known.set(v.id, w.time + SIGHT_HOLD_S); s.stats.set(v.id, v.stat); }
    return vehicles;
  }

  private sees(s: Seat, v: VehicleState) {
    const { world, map } = this.sim, p = world.players.get(s.id);
    return !p || mayShow(world, map, p, eyeOf(world, s), v);
  }
  private lose(s: Seat, ids: number[]) {
    for (const id of ids) {
      s.known.delete(id);
      s.stats.delete(id);
      s.sent.delete(this.slots.get(id)!);
    }
    this.post.tell(s, { t: 'v-', at: this.sim.world.time, ids });
  }
}

function wheelOf(sim: MatchSim, s: Seat): VehicleWire['wheel'] {
  const i = sim.inputOf(s.id)!, r = (n: number) => Math.round(n * 1000) / 1000;
  return { throttle: r(i.throttle), steer: r(i.steer), brake: i.brake, aim: [r(i.aim.x), r(i.aim.y), r(i.aim.z)], lagS: r(s.ping / 1000) };
}
