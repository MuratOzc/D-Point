import { clamp } from '../core/math.ts';
import type { BattleMap, MapProp, PropKind } from '../world/types.ts';
import type { SurfaceKind } from '../core/types/events.ts';
import type { V3 } from '../core/types/ids.ts';
import type { VehicleState } from '../core/types/state.ts';
import { getDef } from '../content/index.ts';
import { KINDS } from '../world/props/kinds.ts';
import { PLANTS, isPlant } from '../world/props/plants.ts';
import { RUBBLE } from '../world/props/remains.ts';
import type { SoundName } from '../content/sounds/names.ts';
import { apart, fall, haze, point, thin, type Point } from './ear.ts';
import { emit, inside, vary, type Stage } from './stage.ts';

export type Stuff = 'masonry' | 'concrete' | 'earth' | 'wood' | 'metal' | 'glass' | 'straw';
const STUFF: Record<SurfaceKind, Stuff> = {
  dirt: 'earth', grass: 'straw', rock: 'masonry', sand: 'earth', snow: 'earth', ice: 'glass', road: 'concrete', water: 'straw',
  wood: 'wood', concrete: 'concrete', brick: 'masonry', glass: 'glass', metal: 'metal',
};
const CARS: ReadonlySet<PropKind> = new Set<PropKind>(['car', 'lorry', 'tractor', 'wagon', 'tram', 'planewreck']);
export const stuffOf = (k: SurfaceKind): Stuff => STUFF[k];
const DENSITY: Record<Stuff, number> = { masonry: 0.3, concrete: 0.4, earth: 0.5, wood: 0.07, metal: 0.05, glass: 0.05, straw: 0.1 };
const FIRE_KEY = -40, FIRES = 3, FIRE_REACH = 260, COLLAPSE_T = 8, MERGE_S = 0.45, LANDING_S = 0.7;

export interface Fall { at: Point; tonnes: number; pieces: number; by: Record<Stuff, number>; panes: number; }
const empty = (): Fall => ({ at: { x: 0, y: 0, z: 0 }, tonnes: 0, pieces: 0, by: { masonry: 0, concrete: 0, earth: 0, wood: 0, metal: 0, glass: 0, straw: 0 }, panes: 0 });
export function add(f: Fall, at: Point, stuff: Stuff, tonnes: number): void {
  const t = Math.max(0.01, tonnes), k = t / (f.tonnes + t);
  f.at.x += (at.x - f.at.x) * k;
  f.at.y += (at.y - f.at.y) * k;
  f.at.z += (at.z - f.at.z) * k;
  f.tonnes += t;
  f.pieces++;
  f.by[stuff] += t;
  if (stuff === 'glass') f.panes++;
}
const solid = (f: Fall) => f.by.masonry + f.by.concrete + f.by.earth;
export interface Crash { name: SoundName; lufs: number; rate: number; }
const BREAK: Record<Stuff, [name: SoundName, lufs: number]> = {
  masonry: ['break_brick', 0], concrete: ['break_concrete', 0], earth: ['break_earth', -2], wood: ['break_wood', -1], metal: ['break_sheet', 0], glass: ['break_glass', -3], straw: ['break_straw', -5],
};
const FALLS: Record<Stuff, SoundName> = {
  masonry: 'collapse_brick', concrete: 'collapse_concrete', earth: 'break_earth', wood: 'collapse_timber', metal: 'collapse_sheet', glass: 'break_glass', straw: 'collapse_timber',
};
const carries = (tonnes: number) => clamp(520 * (tonnes / 1.5) ** 0.42, 160, 4000);

export function crashes(f: Fall): Crash[] {
  const big = f.tonnes >= COLLAPSE_T, size = Math.log10(f.tonnes / (big ? COLLAPSE_T : 0.5));
  const lufs = big ? clamp(-19 + 4.5 * size, -19, -14) : clamp(-26 + 5 * size, -34, -20), rate = big ? clamp(1.08 - 0.12 * size, 0.82, 1.08) : clamp(1.06 - 0.1 * size, 0.9, 1.2);
  const order = (Object.keys(f.by) as Stuff[]).filter((s) => s !== 'glass' && f.by[s] > 0).sort((a, b) => f.by[b] - f.by[a]), out: Crash[] = [];
  order.slice(0, 2).forEach((s, i) => {
    if (i && f.by[s] < 0.25 * f.tonnes) return;
    const [name, trim] = BREAK[s];
    out.push(big ? { name: FALLS[s], lufs: lufs - 5 * i, rate } : { name, lufs: lufs + trim - 5 * i, rate });
  });
  if (f.panes) out.push({ name: 'break_glass', lufs: Math.min(-22, (order.length ? -28 : -26) + 4 * Math.log10(f.panes)), rate: 1 });
  return out;
}

export class Breaking {
  private map: BattleMap | null = null;
  private props: Map<number, MapProp> | null = null;
  private readonly falls = new Map<number, Fall>();
  private readonly voiced = new Map<number, { at: number; tonnes: number }>();
  private readonly heard: { p: Point; at: number }[] = [];
  private treeAt = 0;

  setMap(map: BattleMap | null) {
    this.map = map;
    this.props = null;
    this.reset();
  }
  prop(s: Stage, id: number) {
    if (!this.map) return;
    const p = this.find(id);
    if (!p || p.kind === 'icesheet' || RUBBLE.has(p.kind)) return;
    const at = { x: p.x, y: p.y + p.half[1], z: p.z };
    if (isPlant(p.kind)) { this.plant(s, p.kind, p.scale, at); return; }
    if (CARS.has(p.kind)) {
      this.heard.push({ p: at, at: s.now });
      emit(s, at, { name: 'crush_car', lufs: -20, ref: 12, exp: 0.8, reach: 700, bus: 'combat', prio: 4, rate: clamp(1.1 - 0.012 * 8 * p.half[0] * p.half[1] * p.half[2], 0.8, 1.05) * vary(0.05) });
      return;
    }
    const stuff = stuffOf(KINDS[p.kind].surface), cell = p.part && this.map.buildings?.[p.part.of]?.shape.cells[p.part.cell], key = p.part ? p.part.of : -1 - id;
    let f = this.falls.get(key);
    if (!f) this.falls.set(key, (f = empty()));
    add(f, at, stuff, cell ? cell.massT : 8 * p.half[0] * p.half[1] * p.half[2] * DENSITY[stuff]);
  }
  private find(id: number) {
    this.props ??= new Map(this.map?.props.map((p) => [p.id, p]));
    return this.props.get(id);
  }
  private fire(s: Stage) {
    const near: { p: MapProp; at: Point; d: number }[] = [];
    for (const id of s.world.burning.keys()) {
      const p = this.find(id);
      if (!p) continue;
      const at = { x: p.x, y: p.y + p.half[1], z: p.z }, d = s.ear.dist(at);
      if (d < FIRE_REACH) near.push({ p, at, d });
    }
    near.sort((a, b) => a.d - b.d).slice(0, FIRES).forEach(({ p, at, d }, i) => {
      const small = !p.part && !isPlant(p.kind) && p.half[0] * p.half[1] * p.half[2] < 1, brush = isPlant(p.kind) && PLANTS[p.kind].shape === 'mass';
      s.loops.want(FIRE_KEY - i, small || brush ? 'fire_small' : 'fire_loop', 'combat', (small || brush ? -37 : -31) - 2 * i - fall(d, 8, 0.95) - thin(d, FIRE_REACH), 0.92 + 0.07 * i, haze(d), s.ear.pan(at));
    });
  }
  private plant(s: Stage, kind: keyof typeof PLANTS, scale: number, at: Point) {
    if (s.now - this.treeAt < 0.06) return;
    this.treeAt = s.now;
    const p = PLANTS[kind], tall = p.height * scale;
    if (p.shape === 'tree') emit(s, at, { name: 'tree_fall', lufs: clamp(-28 + 0.4 * tall, -27, -20), ref: 10, exp: 0.85, bus: 'combat', reach: 200 + 25 * tall, prio: -2, rate: clamp(1.25 - 0.018 * tall, 0.85, 1.2) * vary(0.06) });
    else emit(s, at, { name: 'bush_crush', lufs: -32, ref: 6, exp: 1, bus: 'combat', reach: 120, prio: -4, rate: vary(0.1) });
  }

  land(s: Stage, pos: V3, surface: SurfaceKind, tonnes: number) {
    const at = point(pos), f = empty(), near = this.heard.some((h) => s.now - h.at < LANDING_S && apart(h.p, at) < 20);
    add(f, at, stuffOf(surface), near ? Math.min(tonnes, COLLAPSE_T * 0.9) : tonnes);
    this.voice(s, f, -2);
  }

  update(s: Stage) {
    if (s.world.burning.size) this.fire(s);
    for (const [key, f] of this.falls) {
      const last = this.voiced.get(key);
      if (last && s.now - last.at < MERGE_S && f.tonnes < 2 * last.tonnes) continue;
      this.falls.delete(key);
      this.voiced.set(key, { at: s.now, tonnes: f.tonnes });
      this.heard.push({ p: f.at, at: s.now });
      const v = solid(f) > 0.4 ? this.rammer(s, f.at) : null;
      if (v) this.breach(s, f, v); else this.voice(s, f, 0);
    }
    while (this.heard.length && s.now - this.heard[0].at > LANDING_S) this.heard.shift();
  }
  private rammer(s: Stage, at: Point) {
    for (const v of s.world.vehicles.values()) {
      if (!v.alive || !v.grounded) continue;
      const def = getDef(v.defId);
      if (def.kind === 'ground' && v.vel.lengthSq() > 1.4 && apart(v.pos, at) < Math.max(...def.dims) * 0.5 + 3.5) return v;
    }
    return null;
  }
  private breach(s: Stage, f: Fall, v: VehicleState) {
    const own = v.id === s.own?.id, lufs = clamp(-20 + 4 * Math.log10(solid(f)), -21, -15);
    if (own && inside(s)) {
      s.voices.play({ name: 'breach_in', lufs: lufs + 1, bus: 'crew', rate: vary(0.05), prio: 16 });
      s.mix.dip(3, s.now, 0.6);
    } else emit(s, f.at, { name: 'breach_out', lufs, ref: 12, exp: 0.7, bus: 'combat', reach: 1100, prio: own ? 14 : 6, rate: vary(0.05), echo: -15 });
    if (f.panes) emit(s, f.at, { name: 'break_glass', lufs: -27, ref: 12, exp: 0.95, bus: 'combat', reach: 260 });
  }
  private voice(s: Stage, f: Fall, trim: number) {
    const big = f.tonnes >= COLLAPSE_T;
    for (const c of crashes(f)) emit(s, f.at, { name: c.name, lufs: c.lufs + trim, ref: big ? 14 : 12, exp: big ? 0.62 : 0.85, bus: 'combat', reach: c.name === 'break_glass' ? 260 : carries(f.tonnes), prio: big ? 8 : 0, rate: c.rate * vary(0.05), echo: big ? -14 : undefined });
  }
  covers(at: Point) { return this.heard.some((h) => apart(h.p, at) < 4); }
  delay(sec: number) {
    for (const v of this.voiced.values()) v.at += sec;
    for (const h of this.heard) h.at += sec;
  }
  reset() {
    this.falls.clear();
    this.voiced.clear();
    this.heard.length = 0;
    this.treeAt = 0;
  }
}
