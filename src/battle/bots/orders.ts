import { clamp } from '../../core/math.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { Team } from '../../core/types/ids.ts';
import type { VehicleState, WorldState, ZoneState } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import { arcOf } from './context.ts';
import { Mood, type Nature } from './nature.ts';
import { worthOf } from './worth.ts';

export type Job = 'take' | 'cover' | 'hunt';
export interface Order {
  site: number;
  job: Job;
  foes: number;
  wait: boolean;
  at?: { x: number; z: number };
  raid?: 'front' | 'side' | 'go' | 'feint';
}
export interface Crew { v: VehicleState; def: GroundDef; order: Order | null; nature?: Nature; craft?: number; }
interface At { x: number; z: number; }
interface Sighting extends At { id: number; t: number; }
export interface Site { z: ZoneState; mine: boolean; foes: number; inside: number; near: number; pressed: boolean; takers: number; covers: number; }
export interface View {
  sites: Site[];
  crews: readonly Crew[];
  free: Set<Crew>;
  few: boolean;
  fancy: readonly number[];
  lead: number;
}
export type Step = (v: View) => void;

const PLAN_S = 1.5, NEAR_M = 450, HELP_M = 650, GATHER_M = 1300, FRESH_S = 10, FORGET_S = 45;
const FANCY = 0.55, OPENING_S = 110, SHARE = { behind: 0.75, even: 0.6, ahead: 0.45 };
const gap = (a: At, b: At) => Math.hypot(a.x - b.x, a.z - b.z);

export function give(v: View, c: Crew, site: number, job: Job, wait = false): void {
  const s = v.sites[site];
  if (job === 'take') s.takers++; else if (job === 'cover') s.covers++;
  c.order = { site, job, foes: s.foes, wait };
  v.free.delete(c);
}

const take: Step = (v) => {
  const { sites, crews, free, few, lead } = v, open = sites.filter((s) => !s.mine && !s.inside).length;
  const most = few ? crews.length : Math.max(Math.round(crews.length * (lead < 0 ? SHARE.behind : lead > 0 ? SHARE.ahead : SHARE.even)), Math.min(open, crews.length - 1));
  for (let n = 0; n < most && free.size; n++) {
    let best = null as Crew | null, site = 0, top = -1e9;
    for (const c of free) sites.forEach((s, i) => {
      const score = urgency(s, few) + v.fancy[i] * FANCY + fit(c, s) + (c.order?.site === i ? (c.order.job === 'take' ? 0.35 : 0.1) : 0);
      if (score > top) { top = score; best = c; site = i; }
    });
    if (!best) return;
    const s = sites[site];
    give(v, best, site, 'take', s.foes >= 2 && s.near < s.foes && gap(best.v.pos, s.z) > s.z.radius * 2);
  }
};
function urgency(s: Site, few: boolean) {
  const ask = s.mine ? Math.ceil(s.foes) || (s.pressed ? 1 : 0) : 1 + Math.min(3, Math.round(s.foes)), worth = s.mine ? (s.foes ? 1.4 : s.pressed ? 0.9 : 0.3) : s.z.owner ? 1.35 : 1.15;
  return worth + (few && s.foes ? 0.9 : 0) - (s.takers < ask ? s.takers * 0.12 : 0.35 * (s.takers - ask + 1) + ask * 0.12);
}
function fit(c: Crew, s: Site) {
  const w = worthOf(c.def), danger = Math.min(1, s.foes / 3);
  return -Math.max(0, gap(c.v.pos, s.z) - s.z.radius) / w.pace / 150 - danger * (1 - w.hard) * 0.5 - (arcOf(c.def) ? 0.35 + danger * 0.3 : 0) - w.gun * 0.2;
}

const cover: Step = (v) => {
  for (const c of v.free) {
    let site = 0, top = -1e9;
    v.sites.forEach((s, i) => {
      const score = Math.min(0.6, s.takers * 0.3) + Math.min(0.6, s.foes * 0.25) + (s.mine && s.foes ? 0.3 : 0) - s.covers * 0.3 - gap(c.v.pos, s.z) / 800 + (c.order?.site === i ? 0.35 : 0);
      if (score > top) { top = score; site = i; }
    });
    give(v, c, site, 'cover');
  }
};

export class Orders {
  readonly crews = new Map<string, Crew>();
  private spirit: Mood | null = null;
  readonly steps: Step[] = [take, cover];
  private readonly sightings = new Map<number, Sighting>();
  private planAt = 0;
  private readonly team: Team;
  private readonly world: WorldState;

  constructor(team: Team, world: WorldState) { this.team = team; this.world = world; }

  sight(id: number, at: At) {
    const s = this.sightings.get(id), t = this.world.time;
    if (s) { s.x = at.x; s.z = at.z; s.t = t; } else this.sightings.set(id, { id, x: at.x, z: at.z, t });
  }

  get mood(): Mood { return (this.spirit ??= new Mood(1)); }
  begin(seed: number) { this.spirit ??= new Mood(seed); }
  known(): Iterable<Sighting> { return this.sightings.values(); }

  update(friends: readonly VehicleState[]) {
    const { time, vehicles } = this.world;
    if (time < this.planAt) return;
    this.planAt = time + PLAN_S;
    for (const [id, s] of this.sightings) if (time - s.t > FORGET_S || !vehicles.get(id)?.alive) this.sightings.delete(id);
    for (const v of vehicles.values()) if (v.alive && v.team !== this.team && v.spottedUntil > time && getDef(v.defId).kind === 'ground') this.sight(v.id, v.pos);
    const view = this.look(friends);
    for (const step of this.steps) step(view);
  }
  private fancy() {
    const { world: { time, zones, phase }, mood } = this, list = zones.map((_, i) => mood.site(time, i));
    if (mood.opening() && (phase === 'warmup' || time < OPENING_S)) list[list.indexOf(Math.max(...list))] += 0.9;
    return list;
  }
  private look(friends: readonly VehicleState[]): View {
    const { team, world: { time, zones, players } } = this, blue = team === 'blue', crews = [...this.crews.values()].filter((c) => c.v.alive), bots = new Map(crews.map((c) => [c.v, c]));
    const sites = zones.map((z, i): Site => {
      let foes = blue ? z.redIn : z.blueIn, known = 0, near = 0, inside = 0;
      for (const s of this.sightings.values()) if (gap(s, z) < NEAR_M) known += clamp(1 - (time - s.t - FRESH_S) / (FORGET_S - FRESH_S), 0, 1);
      for (const v of friends) { const d = gap(v.pos, z); if (d < (bots.get(v)?.order?.site === i ? GATHER_M : HELP_M)) near++; if (d < z.radius * 1.3 && !bots.has(v)) inside++; }
      foes = Math.max(foes, known);
      return { z, mine: z.owner === team, foes, inside, near, pressed: foes > 0 || z.control * (blue ? 1 : -1) < 0.95, takers: inside, covers: 0 };
    });
    return { sites, crews, fancy: this.fancy(), free: new Set(crews), few: [...players.values()].filter((p) => p.team === team).length <= 2, lead: zones.reduce((n, z) => n + (z.owner === team ? 1 : z.owner ? -1 : 0), 0) };
  }

  orderOf(c: Crew, friends: readonly VehicleState[]) {
    if (!c.order) { this.planAt = 0; this.update(friends); }
    return c.order!;
  }
  busiest(at: At, now: number) {
    let best = 0, top = -1e9;
    this.world.zones.forEach((z, i) => {
      let s = (i === now ? 0.6 : 0) - gap(at, z) / 1500;
      for (const c of this.crews.values()) if (c.order?.site === i) s += 0.2;
      if (s > top) { top = s; best = i; }
    });
    return best;
  }
}
