import { Vector3 } from 'three';
import { clamp } from '../../core/math.ts';
import type { BattleMap, MapProp } from '../../world/types.ts';
import type { Team } from '../../core/types/ids.ts';
import type { VehicleState, WorldState } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import type { MatchSim } from '../match/index.ts';
import { Orders } from './orders.ts';
import { feint, help, hunt, raid } from './teamwork.ts';
import { Traffic } from './route.ts';
import { Ways } from './ways.ts';

export interface Shot { t: number; x: number; y: number; z: number; loud: number; }
export interface Spot { x: number; z: number; score: number; takenBy: number; }
interface SpotJob { team: Team; zone: number; i: number; found: Spot[]; picked: Spot[] | null; }

const RAYS_PER_TICK = 9, RAYS_PER_VEHICLE = 0.45;
const SPOT_RAYS_PER_TICK = 4, SURVEY_PER_TICK = 12;
const SPOT_DISTS = [480, 600, 740, 900, 1080, 1250];
const SPOT_ANGLES = 18;

const a = new Vector3(), b = new Vector3(), n = new Vector3();
const nearby: MapProp[] = [];
export const foe = (t: Team): Team => (t === 'blue' ? 'red' : 'blue');

export class Board {
  time = -1;
  readonly ground: Record<Team, VehicleState[]> = { blue: [], red: [] };
  readonly air: Record<Team, VehicleState[]> = { blue: [], red: [] };
  readonly wrecks: VehicleState[] = [];
  readonly shots = new Map<number, Shot>();
  readonly fireOn = new Map<number, { by: number; t: number }>();
  readonly spotted: Record<Team, Map<number, number>> = { blue: new Map(), red: new Map() };
  readonly aims = new Map<number, number>();
  readonly focus = new Map<number, number>();
  readonly orders: Record<Team, Orders>;
  readonly ways: Ways;
  readonly traffic: Record<Team, Traffic> = { blue: new Traffic(), red: new Traffic() };
  readonly overwatch: Record<Team, Spot[][]>;
  readonly barrageAt: Record<Team, number> = { blue: 0, red: 0 };
  readonly radioAt: Record<Team, number> = { blue: 0, red: 0 };
  readonly calledBy = new Map<string, number>();
  rays = 0;
  paths = 0;
  plans = 0;
  private searches = 0;
  private lastShell = 0;
  private readonly jobs: SpotJob[] = [];
  private readonly map: BattleMap;
  private readonly world: WorldState;

  constructor(sim: MatchSim) {
    this.map = sim.map;
    this.world = sim.world;
    this.ways = new Ways(sim.map);
    this.orders = { blue: new Orders('blue', sim.world), red: new Orders('red', sim.world) };
    for (const t of ['blue', 'red'] as const) {
      const f = { world: sim.world, away: sim.map.spawns[foe(t)].ground, ways: this.ways, known: () => this.orders[t].known(), fireOn: this.fireOn, friends: () => this.ground[t] };
      this.orders[t].steps.splice(1, 0, raid(f), feint(f), help(f), hunt(f));
    }
    const n = sim.world.zones.length;
    this.overwatch = { blue: Array.from({ length: n }, () => []), red: Array.from({ length: n }, () => []) };
    for (let z = 0; z < n; z++) for (const team of ['blue', 'red'] as const) this.jobs.push({ team, zone: z, i: 0, found: [], picked: null });
  }

  update() {
    const w = this.world;
    if (w.time === this.time) return;
    this.time = w.time;
    this.paths = 1;
    this.plans = 1;
    this.searches = 1;
    for (const t of ['blue', 'red'] as const) { this.ground[t].length = 0; this.air[t].length = 0; }
    this.wrecks.length = 0;
    for (const v of w.vehicles.values()) {
      const kind = getDef(v.defId).kind;
      if (v.alive) (kind === 'ground' ? this.ground : this.air)[v.team].push(v);
      else if (kind === 'ground') this.wrecks.push(v);
    }
    this.rays = Math.max(RAYS_PER_TICK, (this.ground.blue.length + this.ground.red.length + this.air.blue.length + this.air.red.length) * RAYS_PER_VEHICLE);
    this.focus.clear();
    for (const [me, target] of this.aims) {
      if (!w.vehicles.get(me)?.alive || !w.vehicles.get(target)?.alive) this.aims.delete(me);
      else this.focus.set(target, (this.focus.get(target) ?? 0) + 1);
    }
    this.listen();
    this.scoutPositions();
    this.ways.grow(SURVEY_PER_TICK);
    for (const t of ['blue', 'red'] as const) { this.traffic[t].update(this, t); this.orders[t].update(this.ground[t]); }
  }

  claim(me: number, target: number | null) {
    const was = this.aims.get(me);
    if (was === target) return;
    if (was !== undefined) { this.aims.delete(me); this.focus.set(was, (this.focus.get(was) ?? 1) - 1); }
    if (target !== null) { this.aims.set(me, target); this.focus.set(target, (this.focus.get(target) ?? 0) + 1); }
  }

  private listen() {
    let last = this.lastShell;
    for (const s of this.world.shells.values()) {
      if (s.id <= this.lastShell) continue;
      if (s.id > last) last = s.id;
      const owner = this.world.vehicles.get(s.ownerId);
      if (!owner) continue;
      const loud = s.def.caliberMm >= 60 ? 1 : s.def.caliberMm >= 20 ? 0.6 : 0.3;
      const prev = this.shots.get(owner.id);
      if (prev) { prev.t = this.time; prev.x = owner.pos.x; prev.y = owner.pos.y; prev.z = owner.pos.z; prev.loud = loud; }
      else this.shots.set(owner.id, { t: this.time, x: owner.pos.x, y: owner.pos.y, z: owner.pos.z, loud });
      const vh = Math.hypot(s.vel.x, s.vel.z) || 1, dx = s.vel.x / vh, dz = s.vel.z / vh;
      for (const e of this.ground[foe(s.team)]) {
        const ex = e.pos.x - s.pos.x, ez = e.pos.z - s.pos.z, along = ex * dx + ez * dz;
        if (along < 0 || along > 2500 || Math.abs(ex * dz - ez * dx) > 7 + along * 0.004) continue;
        const f = this.fireOn.get(e.id);
        if (f) { f.by = owner.id; f.t = this.time; } else this.fireOn.set(e.id, { by: owner.id, t: this.time });
      }
      const speed = s.vel.length() || 1;
      for (const e of this.air[foe(s.team)]) {
        const def = getDef(e.defId);
        if (def.kind !== 'air' || !def.rotor) continue;
        a.copy(e.pos).sub(s.pos);
        const along = a.dot(s.vel) / speed;
        if (along < 0 || along > 2500 || a.lengthSq() - along * along > (6 + along * 0.003) ** 2) continue;
        this.fireOn.set(e.id, { by: owner.id, t: this.time });
      }
    }
    this.lastShell = last;
  }

  private scoutPositions() {
    const job = this.jobs[0];
    if (!job) return;
    const zone = this.map.zones[job.zone], home = this.map.spawns[job.team].ground[1] ?? this.map.spawns[job.team].ground[0];
    const hx = home.x - zone.x, hz = home.z - zone.z, hl = Math.hypot(hx, hz) || 1;
    let rays = SPOT_RAYS_PER_TICK;
    for (let guard = 0; guard < 12 && rays > 0; guard++) {
      if (job.picked) { this.settleSpot(job); return; }
      if (job.i >= SPOT_DISTS.length * SPOT_ANGLES) { this.shortlist(job); return; }
      const ang = ((job.i % SPOT_ANGLES) / SPOT_ANGLES) * Math.PI * 2, d = SPOT_DISTS[Math.floor(job.i / SPOT_ANGLES)];
      job.i++;
      const x = zone.x + Math.sin(ang) * d, z = zone.z + Math.cos(ang) * d, side = (Math.sin(ang) * hx + Math.cos(ang) * hz) / hl;
      if (side < -0.1 || Math.max(Math.abs(x), Math.abs(z)) > this.map.groundHalf * 0.93) continue;
      const h = this.map.height(x, z);
      if (h < this.map.waterLevel + 1.2 || this.map.normal(x, z, n).y < 0.955) continue;
      if (this.map.queryProps(x, z, 5, nearby).some((p) => p.solid && !this.world.destroyed.has(p.id))) continue;
      const zh = this.map.height(zone.x, zone.z);
      a.set(x, h + 2.2, z);
      let seen = 0;
      for (const [ox, oz] of [[0, 0], [0.6, 0.3], [-0.5, -0.5]] as const) {
        const px = zone.x + ox * zone.radius, pz = zone.z + oz * zone.radius;
        b.set(px, Math.max(zh, this.map.height(px, pz)) + 2.4, pz);
        rays--;
        if (this.map.visible(a, b, this.world.destroyed)) seen++;
        else if (!seen) break;
      }
      if (seen > 1) job.found.push({ x, z, score: seen + clamp((h - zh) / 14, -0.6, 1.2) + side * 0.5 - Math.abs(d - 760) / 900, takenBy: 0 });
    }
  }
  private shortlist(job: SpotJob): void {
    job.found.sort((p, q) => q.score - p.score);
    const out: Spot[] = [];
    for (const s of job.found) {
      if (out.length >= 9) break;
      if (out.every((o) => Math.hypot(o.x - s.x, o.z - s.z) > 65)) out.push(s);
    }
    job.picked = out;
  }
  private settleSpot(job: SpotJob) {
    const s = job.picked!.pop();
    if (!s) { this.jobs.shift(); return; }
    this.overwatch[job.team][job.zone].push(s);
    const zone = this.map.zones[job.zone], l = Math.hypot(s.x - zone.x, s.z - zone.z) || 1, dx = (s.x - zone.x) / l, dz = (s.z - zone.z) / l;
    b.set(zone.x, this.map.height(zone.x, zone.z) + 2.4, zone.z);
    for (let back = 0; back <= 36; back += 4) {
      const x = s.x + dx * back, z = s.z + dz * back, h = this.map.height(x, z);
      if (this.map.queryProps(x, z, 4.5, nearby).some((p) => p.solid && !this.world.destroyed.has(p.id)) || !this.map.visible(a.set(x, h + 2.25, z), b, this.world.destroyed)) return;
      if (this.map.visible(a.set(x, h + 0.9, z), b, this.world.destroyed)) continue;
      s.x = x;
      s.z = z;
      s.score += 0.8;
      return;
    }
  }

  spendRay() { return this.rays-- > 0; }
  spendPath() { return this.paths-- > 0; }
  spendWay() { return this.searches-- > 0; }
  spendPlan() { return this.plans-- > 0; }
}

const boards = new WeakMap<MatchSim, Board>();
export function boardOf(sim: MatchSim): Board {
  let b = boards.get(sim);
  if (!b) boards.set(sim, (b = new Board(sim)));
  b.update();
  return b;
}
