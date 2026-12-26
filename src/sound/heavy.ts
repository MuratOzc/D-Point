import { clamp } from '../core/math.ts';
import type { BattleMap, MapProp } from '../world/types.ts';
import type { Crater, VehicleState } from '../core/types/state.ts';
import type { GroundDef } from '../core/types/vehicles.ts';
import type { SurfaceKind } from '../core/types/events.ts';
import { getDef } from '../content/index.ts';
import { heftOf, keptBy, tripS } from '../world/props/heft.ts';
import { KINDS } from '../world/props/kinds.ts';
import { fall, haze, thin, type Point } from './ear.ts';
import { felt, inside, vary, type Stage } from './stage.ts';

const KEY = -1e9, REST_S = 0.8, REACH = 340, G = 9.81;
const HARD: ReadonlySet<SurfaceKind> = new Set<SurfaceKind>(['road', 'rock', 'concrete', 'brick', 'metal', 'ice']), QUIET: ReadonlySet<SurfaceKind> = new Set<SurfaceKind>(['snow', 'sand', 'ice']);

export function ram(s: Stage, own: boolean, at: Point, light: number, speed: number): void {
  const force = Math.log10(Math.max(0.1, light * speed ** 2)), heavy = force > 2.1;
  felt(s, own, at, { name: heavy ? 'ram_heavy' : 'ram_light', lufs: clamp(-29 + 5.5 * force, -30, -15), ref: 10, exp: 0.75, reach: heavy ? 900 : 450, bus: 'combat', rate: clamp(1.12 - light / 250, 0.85, 1.1) * vary(0.05), prio: own ? 14 : 3 });
  if (own && heavy) s.mix.dip(3, s.now, 0.4);
}
const rateOf = (tonnes: number) => clamp(1.22 - 0.21 * Math.log10(tonnes), 0.8, 1.2);
export function slam(s: Stage, own: boolean, at: Point, tonnes: number, speed: number, name: 'heavy_fall' | 'stone_fall' = 'heavy_fall'): void {
  const force = Math.log10(Math.max(0.1, tonnes * speed ** 2));
  felt(s, own, at, { name, lufs: clamp(-29 + 4.6 * force, -30, -15), ref: 10, exp: 0.72, reach: clamp(450 * force - 200, 250, 1500), bus: 'combat', rate: rateOf(tonnes) * vary(0.04), prio: own ? 12 : 5, echo: force > 2.4 ? -15 : undefined });
}

interface Pose { x: number; y: number; z: number; yaw: number; tip: number; }
interface Trip { p: MapProp; at: Point; speed: number; until: number; own: boolean; on: SurfaceKind; }
interface Landing { p: MapProp; at: Point; speed: number; when: number; own: boolean; }

export class Heavy {
  private map: BattleMap | null = null;
  private readonly poses = new Map<number, Pose>();
  private readonly trips = new Map<number, Trip>();
  private landings: Landing[] = [];

  setMap(map: BattleMap | null) {
    this.map = map;
    this.reset();
  }
  reset() {
    this.trips.clear();
    this.landings.length = 0;
    this.poses.clear();
    for (const p of this.map?.props ?? []) if (heftOf(p)) this.poses.set(p.id, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, tip: p.tip ?? 0 });
  }
  shift(s: Stage, { x, z, shift }: Crater) {
    const p = shift && this.map?.props[shift.id], was = p && this.poses.get(p.id);
    if (!shift || !p || !was) return;
    const { y, yaw, tip } = shift, long = Math.max(p.half[0], p.half[2]), rolls = Math.abs(tip - was.tip), drop = rolls ? 0 : was.y - y;
    const way = Math.hypot(x - was.x, z - was.z) + 0.5 * long * Math.abs(Math.atan2(Math.sin(yaw - was.yaw), Math.cos(yaw - was.yaw)));
    this.poses.set(p.id, { x, y, z, yaw, tip });
    if (way < 0.05 && !rolls && drop < 0.1) return;
    const heft = heftOf(p), time = tripS(rolls, drop), last = this.trips.get(p.id), by = rolls ? null : this.pusher(s, p), own = !!by && by.id === s.own?.id;
    const at = { x, y: y + p.half[1], z }, left = last ? last.speed * Math.max(0, last.until - s.now) : 0;
    if (by && (!last || s.now - last.until > REST_S)) {
      const { massT } = getDef(by.defId) as GroundDef, speed = Math.hypot(by.vel.x, by.vel.z) / keptBy(massT, heft);
      if (speed > 1) ram(s, own, at, Math.min(massT, heft), speed);
    }
    if (rolls || drop > 0.12) {
      this.landings = this.landings.filter((l) => l.p !== p);
      this.landings.push({ p, at, own, when: s.now + time, speed: Math.sqrt(2 * G * (rolls ? 0.35 + 0.12 * way + 0.5 * Math.min(p.half[0], p.half[2]) : drop)) });
    }
    if (way >= 0.05 && !rolls && drop <= 0.5) this.trips.set(p.id, { p, at, own, until: s.now + time, speed: (way + left) / time, on: this.map!.surface(x, z, y + 0.3) });
  }
  private pusher(s: Stage, p: MapProp) {
    let best: VehicleState | null = null, near = Infinity;
    for (const v of s.world.vehicles.values()) {
      const def = getDef(v.defId), d = Math.hypot(v.pos.x - p.x, v.pos.z - p.z);
      if (def.kind === 'ground' && v.vel.lengthSq() > 0.04 && d < near && d < def.dims[2] / 2 + Math.hypot(p.half[0], p.half[2]) + 2) { best = v; near = d; }
    }
    return best;
  }

  update(s: Stage) {
    if (this.landings.length) this.landings = this.landings.filter((l) => {
      if (s.world.destroyed.has(l.p.id)) return false;
      if (s.now < l.when) return true;
      const kind = KINDS[l.p.kind].surface, tonnes = heftOf(l.p);
      slam(s, l.own, l.at, tonnes, l.speed, kind === 'concrete' ? 'stone_fall' : 'heavy_fall');
      if (kind === 'wood') felt(s, l.own, l.at, { name: 'break_wood', lufs: -27, ref: 10, exp: 0.85, reach: 300, bus: 'combat', rate: 0.85 * vary(0.06) });
      return false;
    });
    for (const [id, t] of this.trips) {
      if (s.world.destroyed.has(id) || s.now > t.until + REST_S) { this.trips.delete(id); continue; }
      if (s.now > t.until) continue;
      const d = s.ear.dist(t.at), heft = heftOf(t.p), hull = t.own && inside(s), stone = KINDS[t.p.kind].surface === 'concrete';
      const lufs = Math.min(-22, -32 + 5 * Math.log10(heft / 10) + 9 * Math.log10(Math.max(0.2, t.speed)) - (QUIET.has(t.on) ? 3 : 0));
      s.loops.want(KEY - id, stone ? 'stone_drag' : HARD.has(t.on) ? 'scrape_loop' : 'push_loop', hull ? 'crew' : 'combat', lufs - fall(d, 10, 0.9) - thin(d, REACH) - 7 * s.ear.shade(t.at), clamp(rateOf(heft) * (0.88 + 0.04 * t.speed), 0.7, 1.25), hull ? 1800 : haze(d), s.ear.pan(t.at));
    }
  }
  delay(sec: number) {
    for (const t of this.trips.values()) t.until += sec;
    for (const l of this.landings) l.when += sec;
  }
}
