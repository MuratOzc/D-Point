import { clamp } from '../../core/math.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { Team } from '../../core/types/ids.ts';
import type { Board } from './board.ts';
import { flatDist, type Ctx } from './context.ts';
import type { Pt, Way } from './ways.ts';
import { worthOf } from './worth.ts';

const BESIDE_M = 130, LOST_S = 100, LOOK_S = 2.5, STALE_S = 260, MUSTER_S = 28, FAR = 0.25;
const NEAR = 1.8, PASS = 0.46, WAIT_FROM = 2, WAIT_TO = 4.2;

interface Trip { way: Way; to: Pt; left: number; together: boolean; }
export interface Errand {
  site: number;
  sly: number;
  haste: number;
  together: boolean;
}

export class Traffic {
  readonly ways = new Map<number, Trip>();
  readonly used: { way: Way; to: Pt; t: number }[] = [];
  readonly losses: { x: number; z: number; t: number }[] = [];
  private readonly alive = new Set<number>();

  update(board: Board, team: Team) {
    const now = new Set<number>();
    for (const v of board.ground[team]) now.add(v.id);
    for (const v of board.wrecks) if (v.team === team && this.alive.has(v.id)) this.losses.push({ x: v.pos.x, z: v.pos.z, t: board.time });
    for (const id of this.ways.keys()) if (!now.has(id)) this.ways.delete(id);
    this.alive.clear();
    for (const id of now) this.alive.add(id);
    while (this.losses.length && board.time - this.losses[0].t > LOST_S) this.losses.shift();
    while (this.used.length && board.time - this.used[0].t > STALE_S) this.used.shift();
  }
}

export class Route {
  private way: Way | null = null;
  private to: Pt | null = null;
  private idx = 0;
  private lookAt = 0;
  private turns = 0;
  private waited = 0;
  private waits = false;
  private readonly whim: readonly number[];

  constructor(c: Ctx<GroundDef>) { this.whim = Array.from({ length: 7 }, () => c.rng.next()); }
  get chosen(): Way | null { return this.way; }
  get mustering(): boolean { return this.waits; }
  get pace() { return this.waits ? 0.28 : 1; }

  drop(c: Ctx) { this.way = null; this.to = null; this.turns = 0; this.waits = false; this.waited = 0; c.board.traffic[c.me.team].ways.delete(c.me.id); }

  next(c: Ctx<GroundDef>, goal: Pt, e: Errand) {
    const { me, now, board } = c, far = flatDist(me.pos, goal), near = NEAR * board.ways.step;
    if (far < near && !(this.way && this.idx <= this.way.door && far > near * 0.4)) { if (this.way) this.drop(c); return goal; }
    if (this.to && flatDist(this.to, goal) > near * 0.75) this.drop(c);
    if (!this.to) {
      if (!board.ways.ready || !this.choose(c, goal, e)) return goal;
    } else if (now >= this.lookAt) {
      this.waited += this.waits ? LOOK_S : 0;
      this.lookAt = now + LOOK_S;
      if (this.turns < 2 && c.skill.craft > 0.2 && this.danger(c, this.rest(me.pos)) > 0.8 + c.nature.daring * 1.4) { this.turns++; this.choose(c, goal, e, this.way!); }
      this.waits = this.muster(c, goal, e, far);
    }
    const pts = this.way?.pts;
    if (!pts) return goal;
    while (this.idx < pts.length && this.passed(me.pos, pts, goal, PASS * board.ways.step)) this.idx++;
    return this.way!.main ? goal : pts[this.idx] ?? goal;
  }
  private passed(p: Pt, pts: readonly Pt[], goal: Pt, r: number) {
    const a = pts[this.idx], b = pts[this.idx + 1] ?? goal, d = flatDist(p, a);
    return d < r || (d < r * 2.5 && (p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z) > 0) || flatDist(p, b) < flatDist(a, b) * 0.8 || (this.idx !== this.way!.door && (a.x - p.x) * (b.x - p.x) + (a.z - p.z) * (b.z - p.z) < 0);
  }
  private rest(p: Pt): Pt[] { return this.way ? this.way.pts.slice(this.idx).filter((q) => flatDist(p, q) < 700) : []; }

  private muster(c: Ctx<GroundDef>, goal: Pt, e: Errand, far: number): boolean {
    const { way, idx } = this, { step } = c.board.ways, trip = c.board.traffic[c.me.team].ways.get(c.me.id);
    if (!way || !trip) return false;
    let m = 0, at: Pt = c.me.pos;
    for (const p of [...way.pts.slice(idx), goal]) { m += flatDist(at, p); at = p; }
    trip.left = m / worthOf(c.def).pace;
    trip.together = e.together;
    if (!e.together || c.skill.craft < 0.45 || this.waited >= MUSTER_S || far < WAIT_FROM * step || far > WAIT_TO * step || idx <= way.door) return false;
    const spot = way.pts[idx];
    if (!this.waits && spot && spot.hidden < 1 && way.pts.slice(idx + 1).some((p) => p.hidden === 1 && flatDist(p, goal) > WAIT_FROM * step)) return false;
    for (const [id, o] of c.board.traffic[c.me.team].ways) if (id !== c.me.id && o.together && flatDist(o.to, goal) < NEAR * step && o.left > trip.left + 9 && o.left < trip.left + MUSTER_S + 12) return true;
    return false;
  }

  private danger(c: Ctx, pts: readonly Pt[]) {
    const { board, me: { team }, now } = c;
    let sum = 0;
    const beside = (p: Pt, r: number) => pts.some((q) => flatDist(p, q) < r);
    for (const l of board.traffic[team].losses) if (beside(l, BESIDE_M)) sum += 0.8 * (1 - (now - l.t) / LOST_S);
    for (const s of board.orders[team].known()) if (beside(s, BESIDE_M * 1.3)) sum += 0.45;
    return sum;
  }
  private choose(c: Ctx<GroundDef>, goal: Pt, { site, sly, haste, together }: Errand, not?: Way) {
    const { board, me, def, nature, now } = c;
    if (!board.spendWay()) return false;
    const list = board.ways.between(me.pos, goal), w = worthOf(def), fast = clamp((w.pace - 3.5) / 6, 0, 1), traffic = board.traffic[me.team], { step } = board.ways, { mood } = board.orders[me.team];
    this.to = { x: goal.x, z: goal.z };
    this.lookAt = now + LOOK_S;
    let best: Way | null = null, top = -1e9;
    list.forEach((way, i) => {
      const late = way.main ? 0 : Math.max(0.05, (way.cost / list[0].cost + way.m / list[0].m) / 2 - 1), far = Math.max(0, late - FAR);
      let beside = 0, known = 0;
      for (const [id, o] of traffic.ways) if (id !== me.id && flatDist(o.to, goal) < NEAR * step * 1.5) beside += shared(way, o.way, step);
      for (const u of traffic.used) if (flatDist(u.to, goal) < NEAR * step * 1.5) known += shared(way, u.way, step) * (1 - (now - u.t) / STALE_S);
      const s = -(late + far * 3) * (1.4 - fast * 0.4 - sly * 0.6 + nature.greed * 0.4 + haste * 0.5) + way.hidden * (1 - w.hard) * 0.7 + Math.abs(way.wide) * (sly * 0.7 + fast * 0.2) - (way.main ? 0.4 + nature.cunning * 0.3 : 0) + (way.door >= 0 && together ? 0.45 + sly * 0.7 : 0)
        + mood.way(now, site, i) * 0.95 + this.whim[i] * 0.75 + (beside > 0.5 && beside < 1.6 ? 0.25 : 0) - clamp((beside - 1.6) * 0.5, 0, 1.6) - Math.min(1, known * 0.16)
        - this.danger(c, way.pts) * (1.1 - nature.daring * 0.5) - (not ? shared(way, not, step) * 1.2 : 0);
      if (s > top) { top = s; best = way; }
    });
    this.way = best;
    this.idx = 0;
    this.waits = false;
    if (best) { traffic.ways.set(me.id, { way: best, to: this.to, left: (best as Way).m / w.pace, together }); traffic.used.push({ way: best, to: this.to, t: now }); } else traffic.ways.delete(me.id);
    return true;
  }
}
export function shared(a: Way, b: Way, step: number): number {
  const core = a.pts.length > 4 ? a.pts.slice(1, -1) : a.pts;
  return core.filter((p) => b.pts.some((q) => flatDist(p, q) < step * 0.75)).length / Math.max(1, core.length);
}
