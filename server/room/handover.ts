import type { Team } from '../../src/core/types/ids.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { DEG } from '../../src/core/math.ts';
import { getDef } from '../../src/content/index.ts';
import type { OfferWire } from '../../src/net/protocol.ts';
import { RESPAWN_S, type MatchSim } from '../../src/battle/match/index.ts';
import type { Crew } from '../crew.ts';
import type { Agenda } from './agenda.ts';
import { vehicleOf, type Seat, type Seats } from './seat.ts';
import type { Post } from './post.ts';
import type { Sightings } from './sightings.ts';

const STEADY_S = 4;

export class Handover {
  private readonly sim: MatchSim;
  private readonly crew: Crew | null;
  private readonly seats: Seats;
  private readonly post: Post;
  private readonly agenda: Agenda;
  private readonly sight: Sightings;
  constructor(sim: MatchSim, crew: Crew | null, seats: Seats, post: Post, agenda: Agenda, sight: Sightings) {
    this.sim = sim;
    this.crew = crew;
    this.seats = seats;
    this.post = post;
    this.agenda = agenda;
    this.sight = sight;
  }

  leave(s: Seat) {
    this.dropTaking(s);
    if (this.crew) this.relieve(s, this.crew);
    return this.crew !== null;
  }
  take(s: Seat, req: number, vehicle: number) {
    const { world: w } = this.sim, v = w.vehicles.get(vehicle), m = this.crew?.driverOf(vehicle);
    const why = !s.entry || !this.crew ? 'You can take over a vehicle only once, on joining a battle' : w.phase === 'ended' ? 'The battle is over'
      : !v?.alive ? 'That vehicle has just been lost. Choose another' : v.team !== s.team ? 'That vehicle is not on your side' : !m || (m.guest !== null && m.guest !== s.id) ? 'Somebody else has just taken it. Choose another' : null;
    if (why) { this.post.tell(s, { t: 'spawnFail', req, reason: why }); return; }
    this.dropTaking(s);
    m!.guest = s.id;
    s.taking = { req, vehicle, until: this.agenda.now + STEADY_S };
    this.agenda.offers = true;
    this.finishTaking(s, s.taking);
  }
  finishTaking(s: Seat, t: NonNullable<Seat['taking']>) {
    const crew = this.crew!, w = this.sim.world, v = w.vehicles.get(t.vehicle), m = crew.driverOf(t.vehicle);
    if (!v || !m) { s.taking = null; this.post.tell(s, { t: 'spawnFail', req: t.req, reason: 'That vehicle has just been lost. Choose another' }); return; }
    if (!crew.steady(m) && this.agenda.now < t.until) return;
    const was = v.name;
    this.handOver(s, crew, m.id, v);
    this.sight.sync();
    this.sight.reveal(s, v, true);
    this.post.say(s, this.sim.world.time, `You have taken over ${was}${was.endsWith('s') ? "'" : "'s"} ${getDef(v.defId).name}`, 'good');
  }
  handBack(s: Seat): [text: string, tone: 'good' | 'bad'] | null {
    const l = s.loan, crew = this.crew;
    s.loan = null;
    if (!l || !crew) return null;
    const v = this.sim.world.vehicles.get(l.vehicle), m = crew.find(l.bot);
    if (!v?.alive) return [`Your ${l.name} was lost while you were away`, 'bad'];
    if (!m || crew.driverOf(v.id) !== m || m.guest !== null) return [`Somebody else drives your ${l.name} now`, 'bad'];
    this.handOver(s, crew, m.id, v);
    return [`You are back in your ${l.name}`, 'good'];
  }
  dropTaking(s: Seat) {
    const m = s.taking && this.crew?.driverOf(s.taking.vehicle);
    if (m?.guest === s.id) m.guest = null;
    s.taking = null;
  }
  announce(v: VehicleState) {
    this.agenda.players = this.agenda.offers = true;
    for (const s of this.seats.values()) if (s.ready && s.id !== v.playerId && s.known.has(v.id)) this.post.tell(s, { t: 'driver', at: this.sim.world.time, id: v.id, player: v.playerId, name: v.name });
  }
  sendOffers() {
    this.agenda.offers = false;
    const list = new Map<Team, OfferWire[]>(), open = this.crew && this.sim.world.phase !== 'ended';
    for (const s of this.seats.values()) {
      if (!s.ready) continue;
      if (open && s.entry && !list.has(s.team)) list.set(s.team, this.crew!.offers(s.team));
      const j = open && s.entry ? JSON.stringify(list.get(s.team)) : 'null';
      if (j === s.offer) continue;
      s.offer = j;
      if (s.cid !== null) this.post.send([s.cid], `{"t":"offer","list":${j}}`);
    }
  }
  private relieve(s: Seat, crew: Crew) {
    const v = vehicleOf(this.sim.world, s), p = this.sim.world.players.get(s.id);
    s.seated = false;
    if (!v?.alive || !p) return;
    s.loan = { bot: crew.relieve(s.id).id, vehicle: v.id, name: getDef(v.defId).name };
    p.respawnAt = Math.max(p.respawnAt, this.sim.world.time + RESPAWN_S);
    this.announce(v);
  }
  private handOver(s: Seat, crew: Crew, botId: string, v: VehicleState) {
    crew.give(crew.find(botId)!, s.id);
    s.seated = true;
    s.entry = false;
    s.early = s.taking = null;
    s.fix = 0;
    s.turretAt = s.spinAt = s.inputAt = this.agenda.now;
    s.spin = 20 * DEG;
    s.begins = true;
    this.agenda.stats = true;
    this.announce(v);
  }
}
