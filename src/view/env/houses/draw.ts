import { clamp, lerp } from '../../../core/math.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { isHole } from '../../../world/structures/define.ts';
import type { BuildingShape, Cell, Opening, Plane, Wall } from '../../../world/structures/types.ts';
import { drawBlock } from './blocks.ts';
import { fit, fittingsOf } from './fit.ts';
import { KIT, type Piece } from './kit.ts';
import { CUT, GHOST, INDOORS, LOST, NONE, SOLID, Shell, WHOLE, unit } from './shell.ts';
import { COVER_LOOK, WALL_LOOK, linear, stoneOf, surf, type Slot, type Surf, type Stone, type Tear, type WallLook } from './surfaces.ts';

export type Detail = 'broken' | 'whole' | 'far';
type P2 = readonly [number, number];
interface Panel { id: number; cell: Cell; wall: number; q: P2[]; holes: readonly number[]; }
interface Seg { a: P2; b: P2; nbr: number; }
interface Rect { s0: number; s1: number; y0: number; y1: number; }
interface Pic { p: Piece; slot: Slot; cut?: boolean; flip?: boolean; part?: readonly [number, number, number, number]; run?: number; }
interface Round { hood: Piece; jamb: Piece | null; sill: Piece; rise: number; wide: number; side: Surf; }
const REPEAT = 4.8;

const BOARDS = surf('boards', { k: 0.9 }), CEILING: Surf = { ...surf('stucco'), c: [1.35, 1.5, 1.95] }, PAPERS = [0xb9c0a4, 0xd2a896, 0xa3b4c2, 0xdcc48c, 0xd8d0bc].map((c) => linear(c).map((v) => v * 1.75) as [number, number, number]), SLAB = surf('concrete', { k: 0.85 }), BEAM = surf('timber', { k: 0.95 }), RUBBLE = surf('rubble', { tri: true }), GLASS = surf('zinc', { glass: true }), PANE = surf('inside', { hex: 0xa9c0c4, k: 1.9 }), IRONWORK = surf('zinc', { hex: 0x4a3d34, k: 0.5 }), PAINT = surf('paint', { slot: 'paint' }), WHITE = surf('paint', { hex: 0xe4e2da }), GUTTER = surf('zinc', { k: 0.5 });
const FOOTING = surf('fieldstone', { hex: 0xb4bdcc, k: 0.8 }), DRIFT = surf('stucco', { hex: 0xcfe0ff, k: 1.4 }), ICICLE = surf('paint', { hex: 0xcfe6f0 });
const HOMES = new RegExp(`^(${[
  'head[NS]|ten|bazaar|hotel|bank|grand|front|corner|lodge|gab[A-CR]|villa|house$|houseR|slabR',
  'dogana|capitaneria|portico|albergo|bottega|palazzo|casa|loggia|tetto|arco|rovina|duo$|trio|scala|masseria',
  'q_[shr]\\d|q_control|q_barrack|q_post',
  'snow_(station|inn|shop|school|villa|loft|courtyard|red|porch|street|low|loghouse|cabin|row|office|hut)$',
  'hall$|inn|school|shop|gated|tall|ruin[ABC]|timbered|narrow|stonehouse|cottage|longhouse|office',
].join('|')})`);
const OPEN_HOLES: ReadonlySet<Opening['kind']> = new Set<Opening['kind']>(['open', 'openarch', 'passage', 'archway', 'hangar']);
const WAYS: ReadonlySet<Opening['kind']> = new Set<Opening['kind']>(['gate', 'roller', 'hangar', 'passage', 'archway', 'openarch']);
const ARCHES: ReadonlySet<Opening['kind']> = new Set<Opening['kind']>(['arch', 'lancet', 'openarch', 'archway', 'portal']);
const mix = (a: P2, b: P2, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const gap = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const dice = (...v: number[]) => { let h = 2166136261; for (const x of v) h = Math.imul(h ^ Math.round(x * 97.31 + 0.217), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822519) + 0x9e3779b9; h ^= h >>> 13; return ((h >>> 0) % 65536) / 65536; }; };

const arched = (q: Opening) => ARCHES.has(q.kind);

function torn(a: P2, b: P2, tear: Tear, tooth: readonly [number, number], amp: number, key: number) {
  const len = gap(a, b);
  if (tear === 'none' || len < 0.12 || amp < 0.02) return [a, b];
  const flip = a[0] > b[0] + 1e-4 || (Math.abs(a[0] - b[0]) <= 1e-4 && a[1] > b[1]), p = flip ? b : a, q = flip ? a : b, rnd = dice(key, p[0], p[1], q[0], q[1]), upright = Math.abs(p[0] - q[0]) < len * 0.3;
  const nx = -(q[1] - p[1]) / len, ny = (q[0] - p[0]) / len, at = (t: number, o: number): P2 => { const m = mix(p, q, t); return [m[0] + nx * o, m[1] + ny * o]; }, out = [p], n = Math.max(2, Math.round(len / tooth[0])), d = Math.min(tooth[1], amp);
  if (tear === 'splinter' && upright) return [a, b];
  if (tear === 'block') {
    let t = 0;
    for (let i = 0; i < n; i++) { const e = i === n - 1 ? 1 : (i + 1 + (rnd() - 0.5) * 0.5) / n, o = (i % 2 ? 1 : -1) * d * (0.35 + 0.65 * rnd()); out.push(at(t, o), at(e, o)); t = e; }
  } else for (let i = 1; i < n * (tear === 'crack' ? 1 : 2); i++) out.push(at((i + (rnd() - 0.5) * 0.6) / (n * (tear === 'crack' ? 1 : 2)), (rnd() - 0.5) * 2 * d * (tear === 'splinter' && i % 2 ? 1.2 : 0.8)));
  out.push(q);
  return flip ? out.reverse() : out;
}

export const DROP = 2.5, SLOPE = 1.2;
export function spill(shape: BuildingShape, cell: Cell): { x: number; z: number; r: number; h: number; stone: Stone | null } | null {
  if (cell.part !== 'wall' || cell.form.t !== 'panel' || cell.massT < 0.4) return null;
  const w = shape.walls[cell.form.wall], y0 = cell.c[1] - cell.h[1], low = y0 < 0.05, look = WALL_LOOK[low ? w.look : w.upper], side = low ? 0.15 : 0.8;
  if (w.inner || w.levels[0] > 0.05 || (!low && y0 > w.levels[1] + 0.1)) return null;
  return { x: cell.c[0] + w.n[0] * side, z: cell.c[2] + w.n[1] * side, r: Math.min(1.7, cell.h[0] + 0.55), h: Math.min(0.5, 0.14 + cell.massT * 0.06) * (low ? 1 : 0.7), stone: stoneOf(look.core.layer) };
}

export type Spill = NonNullable<ReturnType<typeof spill>>;
export interface Mound { foot: V3[]; a: V3[]; b: V3[]; top: V3; }
const SIDES = 9;
const TIN_M = 0.02;
export function mound({ x, z, r, h }: Spill, id: number): Mound {
  const ring = (e: number, y: number, j: number): V3[] => Array.from({ length: SIDES }, (_, i) => { const g = (i / SIDES) * Math.PI * 2, f = r * e * (0.75 + 0.5 * dice(id, i, j)()); return [x + Math.cos(g) * f, y * (0.7 + 0.6 * dice(id, i, j + 9)()), z + Math.sin(g) * f]; }), a = ring(1.15, -0.1, 0);
  return { a, b: ring(0.6, h * 0.6, 1), foot: a.map(([px, py, pz]) => { const k = 1 + DROP / SLOPE / Math.hypot(px - x, pz - z); return [x + (px - x) * k, py - DROP, z + (pz - z) * k]; }), top: [x, h, z] };
}
export function surface({ foot, a, b, top }: Mound, x: number, z: number): number {
  const g = Math.atan2(z - top[2], x - top[0]), i = Math.floor(((g / (Math.PI * 2) + 1) % 1) * SIDES) % SIDES, j = (i + 1) % SIDES;
  let y = -Infinity;
  for (const [p, q, s] of [[b[i], b[j], top], [a[i], a[j], b[j]], [a[i], b[j], b[i]], [foot[i], foot[j], a[j]], [foot[i], a[j], a[i]]] as const) {
    const d = (q[2] - s[2]) * (p[0] - s[0]) + (s[0] - q[0]) * (p[2] - s[2]), u = ((q[2] - s[2]) * (x - s[0]) + (s[0] - q[0]) * (z - s[2])) / d, v = ((s[2] - p[2]) * (x - s[0]) + (p[0] - s[0]) * (z - s[2])) / d;
    if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) y = Math.max(y, u * p[1] + v * q[1] + (1 - u - v) * s[1]);
  }
  return y;
}

export class Drawer {
  readonly k = new Shell();
  readonly shape: BuildingShape;
  readonly detail: Detail;
  private readonly fine: boolean;
  private readonly jagged: boolean;
  private readonly lean: boolean;
  private readonly clean: boolean;
  private readonly closed: boolean;
  private readonly step: number;
  private readonly panels: Panel[][];
  private readonly cells: { id: number; cell: Cell }[];
  private readonly run: number[] = [];
  private readonly joint: number[][];
  constructor(shape: BuildingShape, detail: Detail, step = 1, lean = false, clean = false) {
    this.shape = shape;
    this.detail = detail;
    this.fine = detail !== 'far';
    this.jagged = detail === 'broken';
    this.lean = lean;
    this.clean = clean;
    const hasRoof = shape.planes.some((p) => p.ridge || p.in0 + p.in1 > p.length - 0.35) || shape.cells.some((c) => c.form.t === 'floor' && c.form.deck);
    this.closed = clean && !shape.open && shape.lost.length === 0 && hasRoof && shape.planes.every((p) => p.cover !== 'glass') && !shape.walls.some((w) => !w.inner && w.openings.some((op) => OPEN_HOLES.has(op.kind)));
    this.step = step;
    this.cells = [...shape.cells.map((cell, id) => ({ id, cell })), ...shape.lost.map((cell) => ({ id: LOST, cell }))];
    this.panels = shape.walls.map(() => []);
    let u = shape.seed % 7;
    for (const w of shape.walls) { this.run.push(u); u += w.length; }
    const tip = (w: Wall, e: number): P2 => [w.o[0] + w.u[0] * w.length * e, w.o[1] + w.u[1] * w.length * e];
    this.joint = shape.walls.map((w, i) => [0, 1].map((e) => shape.walls.findIndex((v, j) => j !== i && !v.inner && !w.inner && v.levels[0] === w.levels[0] && [0, 1].some((f) => gap(tip(w, e), tip(v, f)) < 0.1))));
    for (const { id, cell } of this.cells) if (cell.form.t === 'panel') {
      const w = shape.walls[cell.form.wall]!, c = cell.form.quad, cut = w.bend ? 0 : w.trim, x = (s: number) => clamp(s, cut, w.length - cut);
      this.panels[cell.form.wall].push({ id, cell, wall: cell.form.wall, holes: cell.form.holes, q: [[x(c[0]), c[1]], [x(c[2]), c[3]], [x(c[4]), c[5]], [x(c[6]), c[7]]] });
    }
  }
  draw() {
    this.shape.walls.forEach((_, i) => this.wall(i));
    for (const { id, cell } of this.cells) {
      if (!this.lean && (!this.clean || id === LOST)) this.heap(cell, id);
      if (id === LOST) continue;
      const f = cell.form;
      if (f.t === 'pane') this.window(id, this.shape.walls[f.wall], this.shape.walls[f.wall].openings[f.opening]);
      else if (f.t === 'leaf') this.leaf(id, this.shape.walls[f.wall], this.shape.walls[f.wall].openings[f.opening], f.part, f.parts);
      else if (f.t === 'roof') this.tile(id, f, this.shape.planes[f.plane]);
      else if (f.t === 'rib') { if (!this.lean && !this.closed) this.rib(id, f, this.shape.planes[f.plane]); }
      else if (f.t === 'floor') { if (!this.lean || this.shape.lost.length > 0) this.floor(id, cell, f); }
      else if (f.t === 'chimney') this.chimney(id, cell, f);
      else if (f.t === 'dormer') { if (!this.lean) this.dormer(id, f, this.shape.planes[f.plane]); }
      else if (f.t === 'balcony') { if (!this.lean) this.balcony(id, this.shape.walls[f.wall], this.shape.walls[f.wall].openings[f.opening]); }
      else if (f.t === 'block') { this.k.pen(id); drawBlock(this.k, cell, f, this.fine); }
    }
    this.ground();
    if (!this.lean) fit(this.k, this.shape, this.detail);
    return this.k;
  }

  private at(w: Wall, s: number, y: number, d: number): V3 {
    const e = d + w.lean * y, m = w.length / 2, t = w.bend ? m + (s - m) * (1 - (2 * e * Math.tan(w.bend / 2)) / w.length) : s;
    return [w.o[0] + w.u[0] * t - w.n[0] * e, y, w.o[1] + w.u[1] * t - w.n[1] * e];
  }
  private smooth(w: Wall, s: number, k = 1): V3 {
    if (!w.bend) return [w.n[0] * k, 0, w.n[1] * k];
    const a = (s / w.length - 0.5) * w.bend * 0.999, c = Math.cos(a), e = Math.sin(a);
    return [(w.n[0] * c + w.u[0] * e) * k, 0, (w.n[1] * c + w.u[1] * e) * k];
  }
  private panelAt(wi: number, s: number, y: number) {
    for (const p of this.panels[wi]) if (p.id !== LOST && s > Math.min(p.q[0][0], p.q[3][0]) - 0.01 && s < Math.max(p.q[1][0], p.q[2][0]) + 0.01 && y > p.q[0][1] - 0.01 && y < p.q[2][1] + 0.01) return p.id;
    return LOST;
  }
  private piece(wi: number, s: number, y: number) { return this.panels[wi]?.find(({ q }) => s > Math.min(q[0][0], q[3][0]) - 0.01 && s < Math.max(q[1][0], q[2][0]) + 0.01 && y > q[0][1] - 0.01 && y < q[2][1] + 0.01)?.id ?? NONE; }
  private beside(wi: number, s: number, y: number, dir: -1 | 1): number {
    const w = this.shape.walls[wi], end = dir < 0 ? s < w.trim + 0.05 : s > w.length - w.trim - 0.05;
    if (!end) return this.piece(wi, s + dir * 0.1, y);
    const j = this.joint[wi][dir < 0 ? 0 : 1], v = this.shape.walls[j];
    if (!v) return NONE;
    const tip: P2 = [w.o[0] + (dir > 0 ? w.u[0] * w.length : 0), w.o[1] + (dir > 0 ? w.u[1] * w.length : 0)], near = gap(tip, v.o) < 0.1;
    return this.piece(j, near ? v.trim + 0.1 : v.length - v.trim - 0.1, y);
  }
  private open(...at: Parameters<Drawer['beside']>) { const n = this.beside(...at); return n === NONE || n === LOST; }
  private segments(p: Panel, a: P2, b: P2): Seg[] {
    const len = gap(a, b), ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len, hit: [number, number, number][] = [];
    for (const o of this.panels[p.wall]) {
      if (o === p) continue;
      for (let i = 0; i < 4; i++) {
        const c = o.q[i], d = o.q[(i + 1) % 4], off = (q: P2) => Math.abs((q[0] - a[0]) * uy - (q[1] - a[1]) * ux);
        if (off(c) > 0.02 || off(d) > 0.02 || gap(c, d) < 0.02) continue;
        const t0 = (c[0] - a[0]) * ux + (c[1] - a[1]) * uy, t1 = (d[0] - a[0]) * ux + (d[1] - a[1]) * uy, lo = Math.max(0, Math.min(t0, t1)), hi = Math.min(len, Math.max(t0, t1));
        if (t0 > t1 && hi - lo > 0.03) hit.push([lo, hi, o.id]);
      }
    }
    hit.sort((x, y) => x[0] - y[0]);
    const out: Seg[] = [], push = (t0: number, t1: number, nbr: number) => { if (t1 - t0 > 1e-3) out.push({ a: mix(a, b, t0 / len), b: mix(a, b, t1 / len), nbr }); };
    let t = 0;
    for (const [lo, hi, id] of hit) { push(t, lo, lo - t > 0.03 ? NONE : id); push(lo, hi, id); t = hi; }
    push(t, len, len - t > 0.03 || !hit.length ? NONE : hit[hit.length - 1]![2]);
    return out;
  }
  private wall(wi: number): void {
    const w = this.shape.walls[wi]!;
    if (this.closed && w.inner) return;
    for (const p of this.panels[wi]!) if (p.id !== LOST) this.panel(p, w);
    if (w.inner) return;
    w.openings.forEach((q) => { if (this.fine || arched(q)) this.surround(wi, w, q); this.steps(w, q); });
  }
  private panel(p: Panel, w: Wall) {
    const k = this.k, look = WALL_LOOK[p.q[0][1] > w.levels[1] - 0.1 ? w.upper : w.look], T = w.thick, u0 = this.run[p.wall], { floor, inside } = this.room(w, look, p.q[0][1]), out = w.inner ? inside : look.out, corners = p.q.filter((c, i) => gap(c, p.q[(i + 1) % 4]) > 0.02);
    if (corners.length < 3) return;
    const face = (pts: readonly P2[], d: number, sf: Surf, spall?: readonly number[], ao = 1): void => {
      const front = d < T / 2, order = front ? pts : [...pts].reverse(), sp = spall && (front ? spall : [...spall].reverse());
      k.poly(order.map(([s, y]) => this.at(w, s, y, d)), sf, { uv: order.map(([s, y]) => [front ? u0 + s : -u0 - s, sf === inside ? y - floor : y]), n: w.bend ? order.map(([s]) => this.smooth(w, s, front ? 1 : -1)) : undefined, face: this.smooth(w, w.length / 2, front ? 1 : -1), spall: sp, ao });
    };
    const holes = p.holes.map((h) => w.openings[h]), sides = corners.map((a, i) => this.segments(p, a, corners[(i + 1) % corners.length])), size = Math.min(...[0, 1].map((x) => Math.max(...corners.map((c) => c[x as 0 | 1])) - Math.min(...corners.map((c) => c[x as 0 | 1]))));
    const flat = this.fine || w.inner ? [] : this.flat(p, w, look, corners);
    let simple = this.clean && !this.jagged;
    if (simple) {
      for (let i = 0; i < corners.length && simple; i++) {
        const a = corners[i]!, b = corners[(i + 1) % corners.length]!;
        for (const g of sides[i]!) {
          const mg = mix(g.a, g.b, 0.5), end = g.nbr === NONE && !w.inner && Math.abs(a[1] - b[1]) > 0.01 ? (mg[0] < w.trim + 0.02 ? -1 : mg[0] > w.length - w.trim - 0.02 ? 1 : 0) : 0, nbr = end ? this.beside(p.wall, mg[0], mg[1], end) : g.nbr;
          if (nbr === LOST) { simple = false; break; }
        }
      }
    }
    if (simple) {
      corners.forEach((a, i) => {
        const b = corners[(i + 1) % corners.length]!;
        for (const g of sides[i]!) {
          const mg = mix(g.a, g.b, 0.5), end = g.nbr === NONE && !w.inner && Math.abs(a[1] - b[1]) > 0.01 ? (mg[0] < w.trim + 0.02 ? -1 : mg[0] > w.length - w.trim - 0.02 ? 1 : 0) : 0, nbr = end ? this.beside(p.wall, mg[0], mg[1], end) : g.nbr;
          const free = nbr === NONE;
          k.pen(p.id, SOLID, nbr);
          if (end && !w.trim && !w.bend) this.edge(w, g.a, g.b, T, this.shape.style.quoins && !this.fine ? surf('trim', { slot: 'trim', k: 0.42 }) : out, 1, 0, free ? undefined : [1, 1, 0.75, 0.75]);
          else if (end && free) this.edge(w, g.a, g.b, T, look.core, 0.7);
        }
      });
      k.pen(p.id);
      if (holes.length || flat.length) this.pierced(corners, [...holes, ...flat], (q) => face(q, 0, out)); else face(corners, 0, out);
      if (!this.closed) {
        if (holes.length) this.pierced(corners, holes, (q) => face(q, T, inside, undefined, 0.72)); else face(corners, T, inside, undefined, 0.72);
      }
    } else {
      const room = holes.length ? Math.min(...holes.flatMap((h) => [h.s0 - corners[0][0], corners[1][0] - h.s1, h.y0 - corners[0][1], corners[2][1] - h.y1])) - 0.02 : 9, inset = Math.min(0.75, size * 0.42, Math.max(0.03, room)), mid: P2 = [corners.reduce((a, c) => a + c[0], 0) / corners.length, corners.reduce((a, c) => a + c[1], 0) / corners.length], ring: P2[] = [], inner = flat.length ? corners.map(([s, y], i): P2 => [s + (i % 3 ? -inset : inset), y + (i > 1 ? -inset : inset)]) : this.shrink(corners, inset, mid);
      corners.forEach((a, i) => {
        const b = corners[(i + 1) % corners.length]!, ia = inner[i]!, ib = inner[(i + 1) % corners.length]!, len = gap(a, b);
        for (const g of sides[i]) {
          const mg = mix(g.a, g.b, 0.5), end = g.nbr === NONE && !w.inner && Math.abs(a[1] - b[1]) > 0.01 ? (mg[0] < w.trim + 0.02 ? -1 : mg[0] > w.length - w.trim - 0.02 ? 1 : 0) : 0, nbr = end ? this.beside(p.wall, mg[0], mg[1], end) : g.nbr;
          const free = nbr === NONE, line = free || end || !this.jagged ? [g.a, g.b] : torn(g.a, g.b, look.tear, [look.tooth[0] * this.step, look.tooth[1]], Math.min(size, this.width(p, g.nbr, g)) * 0.22, p.wall + 1), into = (q: P2): P2 => mix(ia, ib, clamp(((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / (len * len), 0, 1));
          const rail = line.map(into);
          ring.push(...rail.slice(0, -1));
          k.pen(p.id, SOLID, nbr);
          if (flat.length) this.border(corners, i, g, inset, flat, (q, bare) => face(q, 0, out, free ? undefined : bare));
          for (const [d, sf, ao, dir] of [[0, out, 1, 1], [T, inside, 0.72, -1]] as const) if ((d === 0 && !flat.length) || (d !== 0 && !this.closed)) k.band(line.map(([s, y]) => this.at(w, s, y, d)), rail.map(([s, y]) => this.at(w, s, y, d)), sf, { uv: [...line, ...rail].map(([s, y]) => [(u0 + s) * dir, sf === inside ? y - floor : y]), n: w.bend ? [...line, ...rail].map(([s]) => this.smooth(w, s, dir)) : undefined, face: this.smooth(w, w.length / 2, dir), spall: !free, ao });
          for (let j = 0; j < line.length - 1; j++) {
            const s = line[j], e = line[j + 1];
            k.pen(p.id, SOLID, nbr);
            if (end && !w.trim && !w.bend) this.edge(w, s, e, T, this.shape.style.quoins && !this.fine ? surf('trim', { slot: 'trim', k: 0.42 }) : out, 1, 0, free ? undefined : [1, 1, 0.75, 0.75]);
            else if (end && free) this.edge(w, s, e, T, look.core, 0.7);
            else if (!free && (!this.clean || nbr === LOST)) { k.pen(p.id, CUT, nbr); this.section(w, look, s, e); if (end && look.tear === 'block' && this.jagged && !w.bend) this.teeth(w, look, s, e, end); }
          }
        }
      });
      k.pen(p.id);
      if (holes.length || flat.length) this.pierced(inner, [...holes, ...flat], (q) => face(q, 0, out)); else if (ring.length < 5) face(ring, 0, out); else ring.forEach((c, i) => face([mid, c, ring[(i + 1) % ring.length]!], 0, out));
      if (!this.closed) {
        if (holes.length) this.pierced(inner, holes, (q) => face(q, T, inside, undefined, 0.72)); else face(inner, T, inside, undefined, 0.72);
      }
    }
    corners.forEach((a, i) => { for (const g of sides[i]!) if (g.nbr === NONE) this.rim(w, look, a, corners[(i + 1) % corners.length], g, out); });
    if (!w.inner && this.bare(w)) this.crown(w, corners, sides, out);
    if (this.fine && !w.inner) this.trim(p, w, look, corners);
    for (const h of holes) {
      this.indoors(p.id, this.at(w, (h.s0 + h.s1) / 2, h.y0, T + 0.3));
      const from = w.inner || !this.fine ? 0 : this.sunk(w), c: P2[] = [[h.s0, h.y0], [h.s0, h.y1], [h.s1, h.y1], [h.s1, h.y0]];
      for (let i = h.y0 < floor + 0.05 ? 1 : 0; i < 4; i++) this.edge(w, c[(i + 3) % 4]!, c[i]!, T, inside.layer === 'wallpaper' ? CEILING : inside, 0.65, from);
    }
    if (!w.bend && !this.closed) for (const back of w.inner ? [false, true] : [false]) this.furnish(p, w, back);
    for (const h of holes) if (!isHole(h.kind)) this.window(p.id, w, h);
  }
  private room(w: Wall, look: WallLook, y: number) {
    const floor = w.levels.reduce((a, l) => (l < y + 0.1 ? Math.max(a, l) : a), w.levels[0]);
    return { floor, inside: look.inside.layer === 'wallpaper' ? { ...look.inside, c: PAPERS[Math.floor(dice(this.shape.half[0], w.wing, floor)() * PAPERS.length)] } : look.inside };
  }
  private width(p: Panel, id: number, g: Seg): number {
    const m = mix(g.a, g.b, 0.5), o = id === LOST ? this.panels[p.wall].find((x) => x.id === LOST && x.q.some((c, i) => { const d = x.q[(i + 1) % 4]; return Math.abs((d[0] - c[0]) * (m[1] - c[1]) - (d[1] - c[1]) * (m[0] - c[0])) < 0.02 * Math.max(gap(c, d), 0.01) && gap(c, m) <= gap(c, d) + 0.02; })) : this.panels[p.wall].find((x) => x.id === id);
    return o ? Math.min(Math.max(...o.q.map((c) => c[0])) - Math.min(...o.q.map((c) => c[0])), Math.max(...o.q.map((c) => c[1])) - Math.min(...o.q.map((c) => c[1]))) : 1;
  }
  private shrink(c: readonly P2[], d: number, mid: P2): P2[] {
    const n = c.length;
    return c.map((p, i) => {
      const a = c[(i + n - 1) % n], b = c[(i + 1) % n], l0 = gap(a, p), l1 = gap(p, b), n0: P2 = [-(p[1] - a[1]) / l0, (p[0] - a[0]) / l0], n1: P2 = [-(b[1] - p[1]) / l1, (b[0] - p[0]) / l1], k = 1 + n0[0] * n1[0] + n0[1] * n1[1], q: P2 = [p[0] + ((n0[0] + n1[0]) * d) / Math.max(k, 0.3), p[1] + ((n0[1] + n1[1]) * d) / Math.max(k, 0.3)];
      return gap(p, q) > gap(p, mid) * 0.8 ? mix(p, mid, 0.5) : q;
    });
  }
  private border(c: readonly P2[], i: number, g: Seg, wide: number, flat: readonly Rect[], put: (q: P2[], bare: number[]) => void) {
    const [x0, y0] = c[0], [x1, y1] = c[2], far = ([s, y]: P2) => 1 - [y - y0, x1 - s, y1 - y, s - x0][i] / wide, lo = (k: 0 | 1) => Math.min(g.a[k], g.b[k]), hi = (k: 0 | 1) => Math.max(g.a[k], g.b[k]);
    const r: Rect = i % 2 ? { s0: i === 1 ? x1 - wide : x0, s1: i === 1 ? x1 : x0 + wide, y0: lo(1), y1: hi(1) } : { s0: Math.max(lo(0), x0 + wide), s1: Math.min(hi(0), x1 - wide), y0: i ? y1 - wide : y0, y1: i ? y1 : y0 + wide };
    if (r.s1 - r.s0 < 1e-3) return;
    this.pierced([[r.s0, r.y0], [r.s1, r.y0], [r.s1, r.y1], [r.s0, r.y1]], flat, (q) => put(q, q.map(far)));
  }
  private pierced(c: readonly P2[], holes: readonly Rect[], put: (q: P2[]) => void) {
    const x0 = c[0][0], x1 = c[1][0], y0 = c[0][1], y1 = c[2][1], xs = [...new Set([x0, x1, ...holes.flatMap((h) => [clamp(h.s0, x0, x1), clamp(h.s1, x0, x1)])])].sort((a, b) => a - b);
    for (let i = 0; i < xs.length - 1; i++) {
      const a = xs[i], b = xs[i + 1], m = (a + b) / 2;
      if (b - a < 1e-3) continue;
      let y = y0;
      for (const h of [...holes.filter((q) => m > q.s0 && m < q.s1).sort((p, q) => p.y0 - q.y0), { y0: y1, y1 }]) { const top = Math.min(h.y0, y1); if (top - y > 1e-3) put([[a, y], [b, y], [b, top], [a, top]]); y = Math.max(y, h.y1); }
    }
  }
  private flat(p: Panel, w: Wall, look: WallLook, c: readonly P2[]): Rect[] {
    if (c.length !== 4 || w.bend || Math.abs(c[2][1] - c[3][1]) > 0.01 || Math.abs(c[0][0] - c[3][0]) > 0.01) return [];
    this.k.pen(p.id);
    const st = this.shape.style, [s0, y0] = c[0], s1 = c[1][0], y1 = c[2][1], run = this.run[p.wall], out: Rect[] = [], put = (r: Rect, f: Pic, d = 0) => { const q = { s0: Math.max(s0, r.s0), s1: Math.min(s1, r.s1), y0: Math.max(y0, r.y0), y1: Math.min(y1, r.y1) }; if (q.s1 - q.s0 < 0.05 || q.y1 - q.y0 < 0.05) return; out.push(q); this.card(w, f, q.s0, q.s1, q.y0, q.y1, d); };
    if (look.out.layer === 'timber') { for (const [a, b, l, h] of this.around(p, w, s0, s1, y0, y1)) for (let y = l; y < h - 0.02;) { const v = (y / KIT.logs[2]) % 1, top = Math.min(h, y + KIT.logs[2] * (1 - v)); put({ s0: a, s1: b, y0: y, y1: top }, { p: 'logs', slot: 'wall', run, part: [0, v, 1, v + (top - y) / KIT.logs[2]] }); y = top + 1e-4; } return out; }
    if (st.plinth > 0 && w.levels[0]! < 0.05 && y0 < 0.05 && y1 > st.plinth) put({ s0, s1, y0: 0, y1: st.plinth }, this.foot(look, run));
    if (st.cornice && p.cell.part !== 'gable' && y1 > w.levels[w.levels.length - 1]! - 0.02 && y1 - y0 > 0.6) put({ s0, s1, y0: y1 - 0.3, y1 }, { p: 'cornice', slot: 'trim', run });
    const H = KIT.quoin_a[2];
    if (st.quoins) for (const [on, side] of [[s0 < w.trim + 0.02, 0], [s1 > w.length - w.trim - 0.02, 1]] as const) if (on) for (let y = Math.max(y0, w.levels[0] + st.plinth); y < y1 - 0.3;) { const v = (y / H) % 1, top = Math.min(y1 - (st.cornice ? 0.3 : 0), y + H * (1 - v)); put(side ? { s0: w.length - 0.35, s1: w.length, y0: y, y1: top } : { s0: 0, s1: 0.35, y0: y, y1: top }, { p: 'quoin_a', slot: 'trim', flip: side === 1, part: side ? [0.3, v, 1, v + (top - y) / H] : [0, v, 0.7, v + (top - y) / H] }, -0.03); y = top + 1e-4; }
    w.openings.forEach((q) => { if (q.shutters && !arched(q)) for (const [i, a, b] of this.leaves(q)) put({ s0: a, s1: b, y0: q.y0, y1: q.y1 }, this.shutter(w, q, i)); });
    return out;
  }
  private span(c: readonly P2[], y: number): P2 {
    const at = c.flatMap((a, i) => { const b = c[(i + 1) % c.length], d = b[1] - a[1], t = (y - a[1]) / d; return Math.abs(d) > 1e-3 && t >= 0 && t <= 1 ? [a[0] + (b[0] - a[0]) * t] : []; });
    return [Math.min(...at), Math.max(...at)];
  }
  private around(p: Panel, w: Wall, s0: number, s1: number, y0: number, y1: number): [number, number, number, number][] {
    const out: [number, number, number, number][] = [];
    this.pierced([[s0, y0], [s1, y0], [s1, y1], [s0, y1]], p.holes.map((h) => w.openings[h]), (q) => out.push([q[0][0], q[1][0], q[0][1], q[2][1]]));
    return out;
  }
  private foot(look: WallLook, run: number): Pic { return { p: look.tear === 'splinter' || look.out.layer === 'fieldstone' ? 'footing' : 'plinth', slot: 'trim', run }; }
  private edge(w: Wall, a: P2, b: P2, T: number, s: Surf, ao: number, d0 = 0, spall?: readonly number[]): void {
    const dir = unit([(b[1] - a[1]) * w.u[0], -(b[0] - a[0]), (b[1] - a[1]) * w.u[1]]);
    this.k.poly([this.at(w, a[0], a[1], d0), this.at(w, b[0], b[1], d0), this.at(w, b[0], b[1], T), this.at(w, a[0], a[1], T)], s, { face: dir, ao, spall, uv: [[a[0] + a[1], d0], [b[0] + b[1], d0], [b[0] + b[1], T], [a[0] + a[1], T]] });
  }
  private section(w: Wall, look: WallLook, a: P2, b: P2) {
    const piece = look.tear !== 'block' || look.core.layer === 'mudbrick' ? null : look.core.layer === 'stone' ? 'tear_stone' as const : 'tear_brick' as const, len = gap(a, b);
    if (!piece || len > 1.2) { this.edge(w, a, b, look.core.layer === 'zinc' ? TIN_M : w.thick, look.core, 0.75); return; }
    const { sf, uv } = this.pic({ p: piece, slot: 'none' }), from = dice(a[0], a[1])() * (1 - len / 1.2), to = from + len / 1.2, deep = Math.min(1, w.thick / 0.6), up = b[1] > a[1], lo = up ? from : to, hi = up ? to : from;
    this.k.poly([this.at(w, a[0], a[1], 0), this.at(w, b[0], b[1], 0), this.at(w, b[0], b[1], w.thick), this.at(w, a[0], a[1], w.thick)], sf, { face: unit([(b[1] - a[1]) * w.u[0], -(b[0] - a[0]), (b[1] - a[1]) * w.u[1]]), uv: [uv(0, lo), uv(0, hi), uv(deep, hi), uv(deep, lo)] });
  }
  private furnish(p: Panel, w: Wall, back: boolean) {
    const c = p.q, s0 = Math.max(c[0][0], c[3][0]) + (w.inner ? 0.1 : w.trim + 0.1), s1 = Math.min(c[1][0], c[2][0]) - (w.inner ? 0.1 : w.trim + 0.1), y = c[0][1], rnd = dice(p.id, p.wall, back ? 1 : 0), floor = w.levels.some((l) => Math.abs(l - y) < 0.03);
    if (!floor || !HOMES.test(this.shape.name) || this.shape.walls.some((v) => v.wing === w.wing && v.openings.some((q) => WAYS.has(q.kind) && Math.abs(v.levels[q.storey] - y) < 0.05)) || p.holes.length || c[2][1] - y < 1.4 || s1 - s0 < 0.7 || rnd() < 0.35) return;
    const [name, wide, high, deep] = ([['shelf', 0.95, 1.7, 0.3], ['dresser', 1, 0.85, 0.45], ['sofa', 1.5, 0.75, 0.75], ['dresser', 1.2, 1.7, 0.55]] as const)[Math.floor(rnd() * 4)], W = Math.min(wide, s1 - s0), m = lerp(s0 + W / 2, s1 - W / 2, rnd()), d0 = back ? 0 : w.thick, z = back ? -1 : 1, { sf, uv } = this.pic({ p: name, slot: 'none' }), wood = name === 'sofa' ? surf('paint', { hex: 0x5a3328 }) : BEAM, n: V3 = [w.n[0] * -z, 0, w.n[1] * -z], u: V3 = [w.u[0], 0, w.u[1]], k = this.indoors(p.id, this.at(w, m, y, d0 + 0.3 * z)), at = (s: number, h: number, d: number): V3 => this.at(w, m + s * W / 2 * -z, y + h, d0 + d * z);
    k.poly([at(-1, 0, deep), at(1, 0, deep), at(1, high, deep), at(-1, high, deep)], sf, { face: n, uv: [uv(0, 0), uv(1, 0), uv(1, 1), uv(0, 1)], ao: 0.8 });
    k.poly([at(-1, high, 0), at(1, high, 0), at(1, high, deep), at(-1, high, deep)], wood, { face: [0, 1, 0], along: u, ao: 0.8 });
    for (const e of [-1, 1]) k.poly([at(e, 0, 0), at(e, high, 0), at(e, high, deep), at(e, 0, deep)], wood, { face: [u[0] * e * -z, 0, u[2] * e * -z], ao: 0.7 });
    if (high > 1 || c[2]![1] - y < 2.1 || rnd() < 0.4) return;
    const f = this.pic({ p: 'picture', slot: 'none' }), pw = 0.3;
    k.poly([[-pw, 1.35], [pw, 1.35], [pw, 1.8], [-pw, 1.8]].map(([s, h]) => this.at(w, m + s! * -z, y + h!, d0 + 0.02 * z)), f.sf, { face: n, uv: [f.uv(0, 0), f.uv(1, 0), f.uv(1, 1), f.uv(0, 1)], ao: 0.85 });
  }
  private teeth(w: Wall, look: WallLook, a: P2, b: P2, dir: number) {
    const y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]), rnd = dice(w.o[0], w.o[1], y0, dir), yaw = Math.atan2(-w.u[1], w.u[0]), course = look.tooth[0] * 0.85;
    for (let y = y0 + rnd() * course; y < y1 - course; y += course * (1 + Math.floor(rnd() * 2.4))) {
      const l = 0.07 + rnd() * rnd() * 0.32, d = w.thick * (0.5 + 0.45 * rnd()), s = lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1])), [x, , z] = this.at(w, s + (dir * l) / 2, y, w.thick / 2 + (rnd() - 0.5) * (w.thick - d));
      this.k.box(x, y, z, l, course * (0.8 + 0.2 * rnd()), d, yaw, look.core, { ao: 0.85, foot: true });
    }
  }
  private bare(w: Wall) {
    this.flats ??= new Set(this.shape.cells.flatMap(({ form: f }) => (f.t === 'floor' && f.deck ? [f.wing] : [])));
    return this.flats.has(w.wing) || !this.shape.planes.length;
  }
  private flats: Set<number> | null = null;
  private crown(w: Wall, corners: readonly P2[], sides: readonly Seg[][], out: Surf) {
    const eave = w.levels[w.levels.length - 1], foot = Math.min(...corners.map((c) => c[1]));
    corners.forEach((a, i) => {
      if (Math.abs(a[1] - corners[(i + 1) % corners.length][1]) > 0.01 || a[1] < eave - 0.05 || a[1] < foot + 0.05) return;
      for (const g of sides[i]) if (g.nbr === NONE) this.edge(w, g.a, g.b, w.thick, out, 1);
    });
  }
  private rim(w: Wall, look: WallLook, a: P2, b: P2, g: Seg, out: Surf) {
    const m = mix(g.a, g.b, 0.5), L = w.length, flat = Math.abs(a[1] - b[1]) < 0.01, end = !flat && (m[0] < w.trim + 0.02 || m[0] > L - w.trim - 0.02);
    if (flat && (m[1] < w.levels[0] + 0.02 || (!w.inner && m[1] > w.levels[w.levels.length - 1] - 0.05 && a[0] > b[0] && this.bare(w)))) return;
    if (end && (w.trim > 0 || w.bend || !w.inner)) return;
    const hole = w.openings.find((q) => m[0] > q.s0 - 0.03 && m[0] < q.s1 + 0.03 && m[1] > q.y0 - 0.03 && m[1] < q.y1 + 0.03);
    if (hole) this.edge(w, g.a, g.b, w.thick, w.inner ? look.inside : look.trim.layer === 'timber' ? out : look.out, 0.7, this.fine && this.lined(w, hole, flat, m[1]) ? this.sunk(w) : 0); else if (end) this.edge(w, g.a, g.b, w.thick, look.out, 1); else { const back = flat ? 0 : Math.sign(g.a[1] - g.b[1]) * 0.012; this.edge(w, [g.a[0] + back, g.a[1]], [g.b[0] + back, g.b[1]], look.core.layer === 'zinc' ? TIN_M : w.thick, look.core, 0.8); }
  }
  private lined(w: Wall, q: Opening, flat: boolean, y: number) {
    if (w.inner) return false;
    const sheet = this.look(w, q).out.layer.startsWith('corrugated') || (w.bend > 0 && q.kind === 'strip'), top = y > (q.y0 + q.y1) / 2;
    if (sheet) return flat && top;
    return !flat || top || (q.y0 >= w.levels[q.storey] + 0.05 && q.s1 - q.s0 >= 0.5);
  }
  private look(w: Wall, q: Opening) { return WALL_LOOK[q.y0 > w.levels[1] - 0.1 ? w.upper : w.look]; }
  private card(w: Wall, f: Pic, s0: number, s1: number, y0: number, y1: number, d: number, o: { ao?: number; back?: boolean; room?: P2 } = {}): void {
    const c: P2[] = [[s0, y0], [s1, y0], [s1, y1], [s0, y1]], q = o.back ? c.reverse() : c, z = o.back ? -1 : 1, { sf, uv } = this.pic(f);
    this.k.poly(q.map(([s, y]) => this.at(w, s, y, d)), sf, { face: this.smooth(w, w.length / 2, z), n: w.bend ? q.map(([s]) => this.smooth(w, s, z)) : undefined, ao: o.ao, uv: q.map(([s, y]) => uv(f.run === undefined ? (s - s0) / (s1 - s0) : s, (y - y0) / (y1 - y0))), room: o.room && q.map(([s, y]) => [s - o.room![0], y - o.room![1]]) });
  }
  private pic(f: Pic): { sf: Surf; uv: (x: number, y: number) => P2 } {
    const [layer, , , u0, v0, u1, v1] = KIT[f.p], [a0, b0, a1, b1] = f.part ?? [0, 0, 1, 1];
    return { sf: surf(layer, { slot: f.slot, kit: f.cut ? 'cut' : 'on' }), uv: (x, y) => [f.run === undefined ? lerp(u0, u1, lerp(f.flip ? a1 : a0, f.flip ? a0 : a1, x)) : (f.run + x) / REPEAT, lerp(v0, v1, lerp(b0, b1, y))] };
  }
  private strip(w: Wall, s0: number, s1: number, y0: number, y1: number, proud: number, s: Surf, back = 0, o: { front?: Pic; ends?: number; flat?: boolean } = {}) {
    const a = (x: number, y: number, d: number): V3 => this.at(w, x, y, d), n: V3 = [w.n[0], 0, w.n[1]], u: V3 = [w.u[0], 0, w.u[1]], k = this.k, uv = (p: readonly (readonly [number, number])[]) => p, sn = w.bend ? [this.smooth(w, s0), this.smooth(w, s1), this.smooth(w, s1), this.smooth(w, s0)] : undefined, long = s1 - s0 > y1 - y0, ends = o.ends ?? 3;
    if (o.front) this.card(w, o.front, s0, s1, y0, y1, -proud); else k.poly([a(s0, y0, -proud), a(s1, y0, -proud), a(s1, y1, -proud), a(s0, y1, -proud)], s, { face: n, n: sn, along: long ? u : undefined });
    if (!o.flat) {
      k.poly([a(s0, y1, -proud), a(s1, y1, -proud), a(s1, y1, back), a(s0, y1, back)], s, { face: [0, 1, 0], along: long ? u : undefined, uv: uv([[s0, 0], [s1, 0], [s1, proud], [s0, proud]]) });
      k.poly([a(s0, y0, -proud), a(s1, y0, -proud), a(s1, y0, back), a(s0, y0, back)], s, { face: [0, -1, 0], along: long ? u : undefined, ao: 0.6, uv: uv([[s0, 0], [s1, 0], [s1, proud], [s0, proud]]) });
    }
    if (ends & 1) k.poly([a(s0, y0, -proud), a(s0, y1, -proud), a(s0, y1, back), a(s0, y0, back)], s, { face: [-u[0], 0, -u[2]] });
    if (ends & 2) k.poly([a(s1, y0, -proud), a(s1, y1, -proud), a(s1, y1, back), a(s1, y0, back)], s, { face: u });
  }
  private course(p: Panel, w: Wall, s0: number, s1: number, u0: number, u1: number, y0: number, y1: number, proud: number, s: Surf, front?: Pic) {
    const f = front && { front };
    if (!this.jagged) { this.strip(w, u0, u1, y0, y1, proud, s, 0, { ...f, ends: (u0 < s0 ? 1 : 0) + (u1 > s1 ? 2 : 0) }); return; }
    const y = (p.q[0][1] + p.q[2][1]) / 2, rnd = dice(p.id, y0), [l, r] = [this.beside(p.wall, s0, y, -1), this.beside(p.wall, s1, y, 1)], max = (s1 - s0) * 0.4, a = l === NONE ? u0 : s0 + Math.min(max, 0.05 + rnd() * 0.4), b = r === NONE ? u1 : s1 - Math.min(max, 0.05 + rnd() * 0.4);
    this.strip(w, a, b, y0, y1, proud, s, 0, f);
    if (l !== NONE) { this.k.pen(p.id, WHOLE, l); this.strip(w, u0, a, y0, y1, proud, s, 0, f); }
    if (r !== NONE) { this.k.pen(p.id, WHOLE, r); this.strip(w, b, u1, y0, y1, proud, s, 0, f); }
    this.k.pen(p.id);
  }
  private trim(p: Panel, w: Wall, look: WallLook, c: readonly P2[]) {
    const run = this.run[p.wall], st = this.shape.style, s0 = Math.min(...c.map((q) => q[0])), s1 = Math.max(...c.map((q) => q[0])), y0 = c[0][1], y1 = Math.max(...c.map((q) => q[1])), base = w.levels[0], eave = w.levels[w.levels.length - 1], half = (y0 > w.levels[1] - 0.1 ? w.upper : w.look), rect = c.length === 4 && Math.abs(c[2][1] - c[3][1]) < 0.01 && Math.abs(c[0][0] - c[3][0]) < 0.01, end0 = s0 < w.trim + 0.02, end1 = s1 > w.length - w.trim - 0.02, ym = (y0 + y1) / 2, u0 = end0 && !w.bend ? (!w.trim ? -0.045 : this.open(p.wall, s0, ym, -1) ? s0 : 0) : s0, u1 = end1 && !w.bend ? (!w.trim ? w.length + 0.045 : this.open(p.wall, s1, ym, 1) ? s1 : w.length) : s1;
    if (st.plinth > 0 && base < 0.05 && y0 < 0.05 && y1 > st.plinth) this.course(p, w, s0, s1, u0, u1, 0, st.plinth, 0.045, look.tear === 'splinter' || look.out.layer === 'fieldstone' ? FOOTING : surf('trim', { slot: 'trim', k: 0.72 }), this.foot(look, run));
    if (half === 'log') {
      const H = KIT.logs[2], left = (y: number): number => this.span(c, y)[0], right = (y: number): number => this.span(c, y)[1], a = s0 < w.trim + 0.02 ? u0 : s0, b = s1 > w.length - w.trim - 0.02 ? u1 : s1;
      if (rect) for (const [e0, e1, n0, n1] of this.around(p, w, a, b, y0, y1)) for (let y = n0; y < n1 - 0.02;) {
        const v = (y / H) % 1, top = Math.min(n1, y + H * (1 - v));
        const f: Pic = { p: 'logs', slot: 'wall', run, part: [0, v, 1, v + (top - y) / H] };
        if (this.jagged) this.strip(w, e0, e1, y, top, 0.07, look.out, 0, { front: f }); else this.card(w, f, e0, e1, y, top, -0.07);
        y = top + 1e-4;
      } else for (let y = y0; y < y1 - 0.05; y += H / 3) { const top = Math.min(y1, y + H / 3), l = left(top - 0.01), r = right(top - 0.01); if (r - l > 0.1) this.strip(w, l, r, y, top, 0.07, look.out, 0, { front: { p: 'logs', slot: 'wall', run, part: [0, 0, 1, (top - y) / H] } }); }
      if (rect) for (const [on, e, z] of [[end0, u0, -1], [end1, u1, 1]] as const) if (on) for (let y = Math.max(y0, 0.1) + (w.trim ? H / 3 : 0); y < y1 - 0.2; y += (2 * H) / 3) this.strip(w, z < 0 ? e - 0.2 : e, z < 0 ? e : e + 0.2, y + 0.02, y + H / 3 - 0.02, 0.065, surf('timber', { slot: 'wall', k: 1.6 }), 0.14, { ends: z < 0 ? 1 : 2 });
      return;
    }
    if (half === 'halftimber' && rect) {
      const T = surf('timber', { k: 0.85 }), b = 0.16;
      this.strip(w, u0, u1, y0, y0 + b, 0.03, T);
      if (y1 - y0 > 0.6) this.strip(w, u0, u1, y1 - b, y1, 0.03, T);
      if (y1 - y0 > 1.6) {
        this.strip(w, s0, s0 + b, y0 + b, y1 - b, 0.028, T); this.strip(w, s1 - b, s1, y0 + b, y1 - b, 0.028, T);
        if (s1 - s0 > 1.1) { const f = p.id % 2 ? 1 : 0, a = this.at(w, f ? s0 + b : s1 - b, y0 + b, -0.012), e = this.at(w, f ? s1 - b : s0 + b, y1 - b, -0.012); this.k.beam(a, e, 0.04, b, [w.u[0], 0.2, w.u[1]], T, { caps: false }); }
      }
      return;
    }
    if (st.cornice && !w.bend && rect && y1 > base + 1) {
      if (Math.abs(y1 - eave) < 0.02 && p.cell.part !== 'gable') {
        for (const [deep, a, b, v0, v1] of [[0.17, y1 - 0.18, y1 + 0.02, 0.5, 1], [0.05, y1 - 0.38, y1 - 0.18, 0, 0.5]] as const) this.course(p, w, s0, s1, u0 - (end0 ? deep : 0), u1 + (end1 ? deep : 0), a, b, deep, look.trim, { p: 'cornice', slot: 'trim', run, part: [0, v0, 1, v1] });
      }
    }
    if (rect) for (const { form: f } of this.shape.cells) if (f.t === 'floor' && f.cover === 'adobe' && f.wing === w.wing && f.y > y0 + 0.4 && f.y < y1 + 0.3 && Math.abs(f.joists === 'x' ? w.n[0] : w.n[1]) > 0.9) {
      for (let s = Math.ceil((s0 + 0.12) / 0.7) * 0.7; s < s1 - 0.1; s += 0.7) { const len = 0.2 + 0.16 * dice(s, w.o[0], w.o[1])(); this.strip(w, s - 0.065, s + 0.065, f.y - 0.4, f.y - 0.27, len, BEAM); }
      break;
    }
    const line = w.levels[1];
    if (st.cornice && !w.bend && rect && w.levels.length > 2 && y0 < line + 0.02 && y1 > line + 0.16) this.course(p, w, s0, s1, u0 - (end0 ? 0.03 : 0), u1 + (end1 ? 0.03 : 0), line, line + 0.14, 0.07, look.trim, { p: 'band', slot: 'trim', run });
    if (st.quoins && rect && !w.bend) for (const [on, side] of [[end0, 0], [end1, 1]] as const) if (on && s1 - s0 > 0.4) {
      const H = KIT.quoin_a[2], e = side ? w.length + (w.trim ? 0 : 0.03) : w.trim ? 0 : -0.03, shift = w.trim ? H / 6 : 0;
      for (let y = Math.max(y0, base + st.plinth); y < y1 - 0.05;) { const v = ((y + shift) / H) % 1, top = Math.min(y1, y + H * (1 - v)), l = Math.min(0.5, s1 - s0), at = [p.wall, side ? s1 : s0, (y + top) / 2, side ? 1 : -1] as const, alone = w.trim > 0 && this.open(...at), cut = w.trim ? Math.min(1, (w.trim + 0.02) / l) : 0;
        for (const [a, b] of cut ? [[0, cut], [cut, 1]] as const : [[0, 1]] as const) {
          if (a === b) continue;
          if (cut && !a) { if (alone) continue; this.k.pen(p.id, WHOLE, this.beside(...at)); }
          this.card(w, { p: 'quoin_a', slot: 'trim', cut: true, flip: side === 1, part: side ? [1 - b, v, 1 - a, v + (top - y) / H] : [a, v, b, v + (top - y) / H] }, side ? e - l * b : e + l * a, side ? e - l * a : e + l * b, y, top, -0.03);
          this.k.pen(p.id);
        }
        y = top + 1e-4;
      }
    }
    if (look.tear === 'block' && rect && !w.bend && !p.holes.length && y0 < 0.05 && base < 0.05 && s1 - s0 > 0.8 && y1 - y0 > 1 && dice(p.id, w.o[0])() < 0.22) { const m = (s0 + s1) / 2, y = st.plinth + 0.12; this.card(w, { p: 'vent', slot: 'none' }, m - 0.18, m + 0.18, y, y + 0.26, -0.02); }
    if (st.gutters && rect && !w.bend && end1 && !w.trim && s1 - s0 > 0.6 && !w.openings.some((q) => q.s1 > w.length - 0.55 && q.y0 < y1 && q.y1 > y0) && this.shape.planes.some((q) => q.n[0] * w.n[0] + q.n[1] * w.n[1] > 0.9 && q.over > 0.1)) this.k.beam(this.at(w, w.length - 0.3, y0, -0.1), this.at(w, w.length - 0.3, y1, -0.1), 0.09, 0.09, [w.n[0], 0, w.n[1]], GUTTER, { caps: false, open: 'bottom' });
    if (half === 'planks' && rect) for (let s = Math.ceil(s0 / 1.6) * 1.6; s < s1; s += 1.6) if (y1 - y0 > 1.5) this.strip(w, s - 0.05, s + 0.05, y0, y1, 0.025, surf('timber'));
  }
  private round(w: Wall, q: Opening): Round {
    const look = this.look(w, q), big = q.s1 - q.s0 > 2.05;
    if (look.tear === 'splinter' && this.shape.style.snow) return { hood: 'hood_c', jamb: 'jamb_c', sill: 'sill_c', rise: 0.3, wide: 0.13, side: WHITE };
    if (look.trim.layer === 'timber' || look.out.layer === 'adobe') return { hood: 'hood_d', jamb: look.out.layer === 'adobe' ? null : 'jamb_d', sill: 'sill_c', rise: 0.15, wide: 0.13, side: BEAM };
    if (look.out.layer === 'brick' || look.out.layer === 'brick_dark') return { hood: big ? 'soldier' : 'hood_e', jamb: 'jamb_a', sill: 'sill_b', rise: 0.23, wide: 0.15, side: look.trim };
    return this.shape.seed % 3 && look.out.layer !== 'fieldstone' ? { hood: big ? 'band' : 'hood_a', jamb: 'jamb_b', sill: 'sill_a', rise: big ? 0.2 : 0.27, wide: 0.15, side: look.trim } : { hood: big ? 'coping' : 'hood_b', jamb: 'jamb_a', sill: 'sill_b', rise: 0.21, wide: 0.15, side: look.trim };
  }
  private leaves(q: Opening): readonly (readonly [0 | 1, number, number])[] { const sw = Math.min(0.62, (q.s1 - q.s0) / 2 + 0.04); return [[0, q.s0 - 0.1 - sw, q.s0 - 0.1], [1, q.s1 + 0.1, q.s1 + 0.1 + sw]]; }
  private shutter(w: Wall, q: Opening, side: 0 | 1): Pic {
    const kind = (['shutter_a', 'shutter_b', 'shutter_c'] as const)[this.shape.seed % 3], hit = dice(w.o[0], w.o[1], q.s0, q.y0, side)() < 0.14;
    return { p: hit ? 'shutter_d' : kind, slot: 'paint', flip: side === 0 };
  }
  private surround(wi: number, w: Wall, q: Opening) {
    const look = this.look(w, q), k = this.k, sm = (q.s0 + q.s1) / 2, ym = (q.y0 + q.y1) / 2, below = this.panelAt(wi, sm, q.y0 - 0.06), above = this.panelAt(wi, sm, q.y1 + 0.06), left = this.panelAt(wi, q.s0 - 0.06, ym), right = this.panelAt(wi, q.s1 + 0.06, ym), door = q.y0 < w.levels[q.storey] + 0.05, small = q.s1 - q.s0 < 0.5, sunk = this.sunk(w);
    if (look.out.layer.startsWith('corrugated') || (w.bend > 0 && q.kind === 'strip')) { if (above !== LOST) { k.pen(above); this.strip(w, q.s0 - 0.08, q.s1 + 0.08, q.y1, q.y1 + 0.1, 0.04, look.trim, sunk); } return; }
    const t = this.round(w, q), arch = arched(q), lift = look.out.layer === 'timber' ? 0.06 : 0, run = this.run[wi]!, wide = small ? 0.06 : t.wide, long = KIT[t.hood][0] === 'kit_t', top = arch ? q.y1 - this.bow(q) : q.y1;
    if (above !== LOST) {
      k.pen(above);
      if (arch) { this.archway(w, q, t, look); for (const [e, n, z] of [[q.s0, left, -1], [q.s1, right, 1]] as const) if (n !== NONE) { k.pen(above, CUT, n); this.edge(w, [e, z < 0 ? q.y1 : top], [e, z < 0 ? top : q.y1], w.thick, look.core, 0.75); } } else this.strip(w, q.s0 - wide, q.s1 + wide, q.y1, q.y1 + t.rise, 0.035 + lift, t.side, sunk, { front: { p: t.hood, slot: 'trim', run: long ? run : undefined } });
    }
    if (!this.fine) return;
    if (!door && below !== LOST && !small) { const h = t.sill === 'sill_a' ? 0.2 : 0.1; k.pen(below); this.strip(w, q.s0 - 0.14, q.s1 + 0.14, q.y0 - h, q.y0, 0.09 + lift, t.side, sunk, { front: { p: t.sill, slot: 'trim' } }); }
    for (const [id, a, b, side] of [[left, q.s0 - wide, q.s0, 2], [right, q.s1, q.s1 + wide, 1]] as const) if (id !== LOST) {
      k.pen(id);
      if (t.jamb && !small) this.strip(w, a, b, q.y0, top, 0.022 + lift, t.side, sunk, { front: { p: t.jamb, slot: 'trim', flip: side === 2, part: [0, 0, 1, Math.min(1, (top - q.y0) / KIT[t.jamb][2])] }, ends: side, flat: true });
      else this.edge(w, side === 2 ? [q.s0, q.y0] : [q.s1, q.y1], side === 2 ? [q.s0, q.y1] : [q.s1, q.y0], sunk, look.out, 0.7);
    }
    if ((q.kind === 'door' || q.kind === 'double') && look.tear === 'block' && right !== LOST && dice(w.o[0], w.o[1], q.s0, 12)() < 0.5 && this.panelAt(wi, q.s1 + wide + 0.4, 1.85) === right) { k.pen(right); this.card(w, { p: 'plaque', slot: 'number' }, q.s1 + wide + 0.1, q.s1 + wide + 0.34, 1.78, 1.95, -0.02); }
    if (q.shutters && !arch) for (const [i, a, b] of this.leaves(q)) { const id = i ? right : left; if (id !== LOST) { k.pen(id); this.strip(w, a, b, q.y0, q.y1, 0.055 + lift, PAINT, 0, { front: this.shutter(w, q, i), ends: i ? 2 : 1 }); } }
  }
  private steps(w: Wall, q: Opening) {
    if ((q.kind !== 'door' && q.kind !== 'double' && q.kind !== 'portal') || q.y0 > 0.05 || w.bend || fittingsOf(this.shape).length) return;
    for (let i = 0; i < 5; i++) { const [x, , z] = this.at(w, (q.s0 + q.s1) / 2, 0, -0.32 * (i + 0.5)), top = -0.17 * (i + 1); this.k.pen(NONE).box(x, -1.6, z, q.s1 - q.s0 + 0.5, 1.6 + top, 0.32, Math.atan2(w.n[0], w.n[1]), FOOTING); }
  }
  private indoors(own: number, [x, y, z]: V3) {
    const above = this.cells.flatMap(({ id, cell: { form: f } }) => {
      if (id === LOST) return [];
      if (f.t === 'floor') return f.y > y + 0.5 && x > f.x0 - 0.01 && x < f.x1 + 0.01 && z > f.z0 - 0.01 && z < f.z1 + 0.01 ? [{ id, y: f.y }] : [];
      if (f.t !== 'roof') return [];
      const p = this.shape.planes[f.plane], dx = x - p.o[0], dz = z - p.o[2], q = -(dx * p.n[0] + dz * p.n[1]) / Math.max(p.run, 0.05), s = (dx * p.u[0] + dz * p.u[1] - p.in0 * q) / Math.max(p.length - (p.in0 + p.in1) * q, 0.05), at = p.o[1] + p.rise * q;
      return at > y + 0.5 && q > f.q0 - 0.01 && q < f.q1 + 0.01 && s > f.f0 - 0.01 && s < f.f1 + 0.01 ? [{ id, y: at }] : [];
    }).sort((a, b) => a.y - b.y);
    return above.length ? this.k.pen(own, INDOORS, above[above.length - 1].id, above[0].id) : this.k.pen(own);
  }
  private bow(q: Opening) { return Math.min((q.s1 - q.s0) / 2, (q.y1 - q.y0) * 0.45); }
  private archway(w: Wall, q: Opening, t: Round, look: WallLook) {
    const out = look.out, { floor, inside } = this.room(w, look, w.levels[q.storey]), r = (q.s1 - q.s0) / 2, m = (q.s0 + q.s1) / 2, h = this.bow(q), y = q.y1 - h, n = this.fine ? 8 : 4, front = this.fine ? -0.03 : 0, p = (i: number, k: number): P2 => { const a = Math.PI * (1 - i / n); return [m + Math.cos(a) * (r + k), y + Math.sin(a) * (h + k)]; }, u = this.run[this.shape.walls.indexOf(w)], nn: V3 = [w.n[0], 0, w.n[1]], brick = t.hood === 'hood_e' || t.hood === 'soldier', { sf, uv } = this.pic({ p: brick ? 'soldier' : 'coping', slot: 'trim', run: 0 }), len = gap(p(0, 0), p(1, 0)) * (brick ? 1 : 2.2);
    for (let i = 0; i < n; i++) {
      const a = p(i, 0), b = p(i + 1, 0), c = p(i + 1, 0.2), d = p(i, 0.2), corner: P2 = i < n / 2 ? [q.s0, q.y1] : [q.s1, q.y1], mid = mix(a, b, 0.5);
      if (this.fine) this.k.poly([a, b, c, d].map(([s, v]) => this.at(w, s, v, front)), sf, { face: nn, uv: [uv(i * len, 0), uv((i + 1) * len, 0), uv((i + 1) * len, 1), uv(i * len, 1)] });
      this.k.poly([a, b, corner].map(([s, v]) => this.at(w, s, v, 0)), out, { face: nn, uv: [a, b, corner].map(([s, v]) => [u + s, v]) });
      this.k.poly([a, b, corner].map(([s, v]) => this.at(w, s, v, w.thick)), inside, { face: [-nn[0], 0, -nn[2]], uv: [a, b, corner].map(([s, v]) => [-u - s, v - floor]), ao: 0.72 });
      this.k.poly([this.at(w, a[0], a[1], front), this.at(w, b[0], b[1], front), this.at(w, b[0], b[1], w.thick), this.at(w, a[0], a[1], w.thick)], t.side, { face: [(m - mid[0]) * w.u[0], y - mid[1], (m - mid[0]) * w.u[1]], ao: 0.7 });
    }
  }
  private sunk(w: Wall): number { return Math.min(0.12, w.thick * 0.4); }
  private glazed(w: Wall, q: Opening): { f: Pic; nu: number; nv: number } {
    const W = q.s1 - q.s0, H = q.y1 - q.y0, rnd = dice(w.o[0], w.o[1], q.s0, q.y0), hit = rnd() < (this.shape.style.lit > 0.3 ? 0.25 : 0.42), one = (p: Piece, nu = 1, nv = 1, part?: Pic['part']) => ({ f: { p, slot: q.kind === 'louvre' || p === 'lattice_a' ? 'paint' : 'trim', part } satisfies Pic, nu, nv });
    switch (q.kind) {
      case 'louvre': return one('louvre_a');
      case 'strip': { const rows = clamp(Math.round(H / 0.43), 1, 4); return one('steel_a', Math.max(1, Math.round(W / 1.7)), rows < 4 ? 1 : Math.max(1, Math.round(H / 1.72)), [0, 0, 1, rows / 4]); }
      case 'shop': return one('shop_a', Math.max(1, Math.round(W / 2.6)));
      case 'slit': return one('slit_a');
      case 'screen': return { ...one('lattice_a'), f: { p: 'lattice_a', slot: 'trim' } };
      case 'lancet': return one('lead_a', Math.max(1, Math.round(W / 0.8)), Math.max(1, Math.round(H / 1.2)));
      case 'arch': return one('arch_a', Math.max(1, Math.round(W / 1.9)));
      default: {
        if (q.kind === 'small' && w.look === 'adobe' && rnd() < 0.6) return one('lattice_a');
        if (q.kind === 'small' && q.storey === 0 && rnd() < 0.3) return one('small_b');
        const [, whole, broken] = ([[1 / 1.4, 'casement_a', 'casement_b'], [0.73 / 0.78, 'small_a', 'small_c'], [1.1 / 1.95, 'tall_a', 'tall_b'], [1.7 / 1.4, 'wide_a', 'wide_b']] as const).reduce((a, b) => (Math.abs(Math.log((W / H) / b[0])) < Math.abs(Math.log((W / H) / a[0])) ? b : a));
        return one(hit ? broken : whole);
      }
    }
  }
  private window(id: number, w: Wall, q: Opening): void {
    this.k.pen(id);
    const { f, nu, nv } = this.glazed(w, q), d = this.sunk(w), room: P2 = [(q.s0 + q.s1) / 2, w.levels[q.storey]];
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const r = [lerp(q.s0, q.s1, i / nu), lerp(q.s0, q.s1, (i + 1) / nu), lerp(q.y0, q.y1, j / nv), lerp(q.y0, q.y1, (j + 1) / nv)] as const;
      this.card(w, f, ...r, d, { room });
      if (!this.closed) this.card(w, { ...f, cut: true, flip: true }, ...r, d + 0.03, { back: true, ao: 0.6 });
    }
  }
  private door(w: Wall, q: Opening, part: number): Pic {
    const flip = part % 2 === 1;
    if (q.kind === 'double') return { p: 'double_leaf', slot: 'paint', flip };
    if (q.kind === 'portal') return { p: 'portal_leaf', slot: 'paint', flip };
    if (q.kind === 'gate') return { p: 'gate_leaf', slot: 'paint', flip };
    const look = WALL_LOOK[w.look], p = look.out.layer === 'adobe' ? 'door_c' : this.shape.style.snow && look.tear === 'splinter' ? 'door_d' : look.tear === 'splinter' || look.out.layer === 'fieldstone' || look.trim.layer === 'timber' || dice(w.o[0], w.o[1], q.s0)() < 0.25 ? 'door_b' : 'door_a';
    return { p, slot: 'paint' };
  }
  private leaf(id: number, w: Wall, q: Opening, part: number, parts: number): void {
    const k = this.k.pen(id), a = lerp(q.s0, q.s1, part / parts), b = lerp(q.s0, q.s1, (part + 1) / parts), metal = q.kind === 'roller' || q.kind === 'hangar', d = this.sunk(w), S = metal ? surf('corrugated', { slot: 'paint', k: 1.1 }) : PAINT, n: V3 = [w.n[0], 0, w.n[1]];
    const side = (e: number, back: boolean): void => {
      if (!metal) { const f = this.door(w, q, part); this.card(w, back ? { ...f, flip: !f.flip } : f, a, b, q.y0, q.y1, e, { back, room: [(q.s0 + q.s1) / 2, w.levels[q.storey]] }); return; }
      k.poly(([[a, q.y0], [b, q.y0], [b, q.y1], [a, q.y1]] as const).map(([s, y]) => this.at(w, s, y, e)), S, { face: back ? [-n[0], 0, -n[2]] : n, uv: [[a, q.y0], [b, q.y0], [b, q.y1], [a, q.y1]] });
    };
    side(d, false);
    if (!this.closed) { side(d + 0.06, true); this.edge(w, [a, q.y0], [a, q.y1], d + 0.06, S, 1, d); this.edge(w, [b, q.y1], [b, q.y0], d + 0.06, S, 1, d); }
    if (!metal || !this.fine) return;
    const T = surf('zinc', { k: 0.4 }), bar = (s0: number, s1: number, y0: number, y1: number) => this.strip(w, s0, s1, y0, y1, 0.035 - d, T, d);
    bar(a, a + 0.1, q.y0, q.y1); bar(b - 0.1, b, q.y0, q.y1);
    for (const y of [q.y0, (q.y0 + q.y1) / 2, q.y1 - 0.1]) bar(a + 0.1, b - 0.1, y, y + 0.1);
  }

  private onPlane(p: Plane, s: number, q: number, up: number): V3 {
    const l = Math.hypot(p.run, p.rise), nx = p.n[0] * p.rise, nz = p.n[1] * p.rise;
    return [p.o[0] + p.u[0] * s - p.n[0] * p.run * q + (nx / l) * up, p.o[1] + p.rise * q + (p.run / l) * up, p.o[2] + p.u[1] * s - p.n[1] * p.run * q + (nz / l) * up];
  }
  private roofCell(plane: number, q: number, f: number) {
    for (const { id, cell } of this.cells) { const r = cell.form; if (r.t === 'roof' && r.plane === plane && q > r.q0 && q < r.q1 && f > r.f0 && f < r.f1) return id; }
    return NONE;
  }
  private glazing(id: number, r: Extract<Cell['form'], { t: 'roof' }>, p: Plane) {
    const k = this.k.pen(id), slant = Math.hypot(p.run, p.rise), s0 = r.f0 * p.length, s1 = r.f1 * p.length, v0 = r.q0 * slant, v1 = r.q1 * slant, N = unit([p.n[0] * p.rise, p.run, p.n[1] * p.rise]), down: V3 = [-N[0], -N[1], -N[2]];
    const pos = (s: number, v: number, up: number): V3 => this.onPlane(p, s, v / slant, up), rnd = dice(id, r.plane), iron = (a: V3, b: V3, w: number, h: number) => k.beam(a, b, w, h, N, IRONWORK, { caps: false });
    const pane = (q: readonly P2[]): void => { k.poly(q.map(([s, v]) => pos(s, v, 0.03)), GLASS, { face: N }); k.poly(q.map(([s, v]) => pos(s, v, 0.01)), PANE, { face: down }); };
    const n = Math.max(1, Math.round((s1 - s0) / 0.85)), m = Math.max(1, Math.round((v1 - v0) / 1.8));
    for (let i = 1; i < n; i++) iron(pos(lerp(s0, s1, i / n), v0, 0), pos(lerp(s0, s1, i / n), v1, 0), 0.05, 0.09);
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const t = rnd(), a = lerp(s0, s1, i / n), b = lerp(s0, s1, (i + 1) / n), c = lerp(v0, v1, j / m), e = lerp(v0, v1, (j + 1) / m);
      if (t < 0.34) continue;
      if (t < 0.5) { const h = lerp(c, e, 0.2 + 0.7 * rnd()); pane(rnd() < 0.5 ? [[a, c], [b, c], [b, h]] : [[a, c], [b, c], [a, h]]); } else pane([[a, c], [b, c], [b, e], [a, e]]);
    }
  }
  private rib(id: number, r: Extract<Cell['form'], { t: 'rib' }>, p: Plane): void {
    const k = this.k.pen(id), N = unit([p.n[0] * p.rise, p.run, p.n[1] * p.rise]), pos = (s: number, q: number, up: number): V3 => this.onPlane(p, s, q, up);
    k.beam(pos(r.s, r.q0, -0.215), pos(r.s, r.q1, -0.215), 0.24, 0.46, N, IRONWORK);
    if (r.bay) k.beam(pos(r.s, r.q0, -0.11), pos(r.s + r.bay, r.q0, -0.11), 0.16, 0.26, N, IRONWORK);
  }
  private tile(id: number, r: Extract<Cell['form'], { t: 'roof' }>, p: Plane) {
    if (p.cover === 'glass') { this.glazing(id, r, p); return; }
    const k = this.k.pen(id), look = COVER_LOOK[p.cover], slant = Math.hypot(p.run, p.rise), T = Math.max(p.thick, 0.05), dq = r.q1 - r.q0, df = r.f1 - r.f0, qm = (r.q0 + r.q1) / 2, fm = (r.f0 + r.f1) / 2, low = r.q0 < 1e-6, first = r.f0 < 1e-6, last = r.f1 > 1 - 1e-6, q0 = low ? -p.over / Math.max(p.run, 0.05) : r.q0;
    const sAt = (f: number, q: number) => lerp(p.in0 * q - (f < 1e-6 ? p.end0 : 0), p.length - p.in1 * q + (f > 1 - 1e-6 ? p.end1 : 0), f), N = unit([p.n[0] * p.rise, p.run, p.n[1] * p.rise]), down: V3 = [-N[0], -N[1], -N[2]], along: V3 = [p.u[0], 0, p.u[1]], slope = unit([-p.n[0] * p.run, p.rise, -p.n[1] * p.run]);
    const c: P2[] = [[sAt(r.f0, q0), q0 * slant], [sAt(r.f1, q0), q0 * slant], [sAt(r.f1, r.q1), r.q1 * slant], [sAt(r.f0, r.q1), r.q1 * slant]], pos = ([s, v]: P2, up: number): V3 => this.onPlane(p, s, v / slant, up), nb = [low ? NONE : this.roofCell(r.plane, qm - dq, fm), last ? NONE : this.roofCell(r.plane, qm, fm + df), r.q1 > 1 - 1e-6 ? NONE : this.roofCell(r.plane, qm + dq, fm), first ? NONE : this.roofCell(r.plane, qm, fm - df)];
    const corners = c.filter((a, i) => gap(a, c[(i + 1) % 4]!) > 0.02), side = c.flatMap((a, i) => (gap(a, c[(i + 1) % 4]!) > 0.02 ? [i] : [])), put = (q: readonly P2[], up: number, s: Surf, ao = 1): void => k.poly(q.map((x) => pos(x, up)), s, { face: up > 0 ? N : down, uv: q.map((x) => [x[0], x[1]]), ao });
    const strip = (a: P2, b: P2, s: Surf, ao: number, f?: Pic): void => { const t = unit([(b[1] - a[1]) * along[0] - (b[0] - a[0]) * slope[0], -(b[0] - a[0]) * slope[1], (b[1] - a[1]) * along[2] - (b[0] - a[0]) * slope[2]]); const g = f && this.pic(f); k.poly([pos(a, 0), pos(b, 0), pos(b, T), pos(a, T)], g ? g.sf : s, { face: t, ao, uv: g && [g.uv(a[0], 0), g.uv(b[0], 0), g.uv(b[0], 1), g.uv(a[0], 1)] }); };
    const rim = (line: readonly P2[], s: Surf): void => { const a = line[0], b = line[line.length - 1]; k.band(line.map((q) => pos(q, 0)), line.map((q) => pos(q, T)), s, { uv: [...line.map(([x, v]): P2 => [x + v, 0]), ...line.map(([x, v]): P2 => [x + v, T])], face: [(b[1] - a[1]) * along[0] - (b[0] - a[0]) * slope[0], -(b[0] - a[0]) * slope[1], (b[1] - a[1]) * along[2] - (b[0] - a[0]) * slope[2]], ao: 0.7 }); };
    if (corners.length < 3) return;
    if (this.shape.style.snow && p.run > 0.3) this.snow(id, p, c, nb, { low, first, last, top: r.q1 > 1 - 1e-6 }, T);
    const mid: P2 = [corners.reduce((a, x) => a + x[0], 0) / corners.length, corners.reduce((a, x) => a + x[1], 0) / corners.length], under = p.lined ? surf('inside', { k: 0.8 }) : look.under;
    const eave = (low && p.over > 0.02) || (first && p.end0 > 0.02) || (last && p.end1 > 0.02);
    if (!this.jagged) {
      k.pen(id);
      put(corners, T, look.top);
      if (!this.closed || eave) put(corners, 0, under, 0.4);
      corners.forEach((a, i) => {
        const b = corners[(i + 1) % corners.length]!, n = nb[side[i]!]!;
        if (n !== NONE && (!this.clean || n === LOST)) { k.pen(id, CUT, n); rim([a, b], look.edge); }
        k.pen(id);
        if (n === NONE) strip(a, b, look.edge, 0.9, low && side[i] === 0 && (p.cover === 'tile' || p.cover === 'tile_dark') ? { p: 'eave', slot: 'roof', run: 0 } : undefined);
      });
    } else {
      corners.forEach((a, i) => {
        const b = corners[(i + 1) % corners.length]!, n = nb[side[i]!]!, frayed = p.cover === 'thatch' && side[i]! % 2 === 1, line = n !== NONE ? torn(a, b, frayed ? 'crack' : look.tear, frayed ? [0.34, 0.17] : look.tooth, 0.2, 700 + r.plane) : [a, b];
        k.pen(id); put([mid, ...line], T, look.top); put([mid, ...line], 0, under, 0.4); if (n !== NONE) { k.pen(id, CUT, n); rim(line, look.edge); }
        k.pen(id);
        if (n === NONE) strip(a, b, look.edge, 0.9, low && side[i] === 0 && (p.cover === 'tile' || p.cover === 'tile_dark') ? { p: 'eave', slot: 'roof', run: 0 } : undefined);
      });
    }
    if (look.wood && !p.lined && (!this.closed || eave)) {
      const s0 = Math.min(c[0][0], c[3][0]), s1 = Math.max(c[1][0], c[2][0]), under = (s: number): P2 => { let from = 0, to = 1; for (const [a, b] of [[s - c[0][0], s - c[3][0]], [c[1][0] - s, c[2][0] - s]] as const) { const t = (0.05 - a) / (b - a); if (a < 0.05 && b < 0.05) to = 0; else if (a < 0.05) from = Math.max(from, t); else if (b < 0.05) to = Math.min(to, t); } return [from, to]; };
      for (let s = Math.ceil(s0 / 0.8) * 0.8; s < s1; s += 0.8) {
        const [from, to] = under(s), v0 = lerp(c[0][1], c[3][1], from) + (low ? 0.04 : 0), v1 = lerp(c[0][1], c[3][1], to), beam = (a: number, b: number, w: number, h: number, ao: number, caps = false): void => { if (b - a > 0.05) k.beam(pos([s, a], -h / 2), pos([s, b], -h / 2), w, h, N, BEAM, { ao, open: 'top', caps }); };
        k.pen(id);
        beam(v0, v1, 0.1, 0.15, 0.5);
        if (!this.fine) continue;
        const rnd = dice(id, s);
        if (nb[2] !== NONE && from < to && to === 1) { k.pen(id, CUT, nb[2]); beam(c[2][1], c[2][1] + 0.25 + rnd() * 0.6, 0.095, 0.14, 0.6, true); }
        if (nb[0] !== NONE && from < to && from === 0) { k.pen(id, CUT, nb[0]); beam(c[0][1] - 0.2 - rnd() * 0.5, c[0][1], 0.095, 0.14, 0.6, true); }
      }
      if (this.fine) for (const [n, dir, e] of [[nb[1], 1, 1], [nb[3], -1, 0]] as const) if (n !== NONE) for (let v = Math.ceil(c[0][1] / 0.6) * 0.6; v < c[2][1]; v += 0.6) {
        const rnd = dice(id, v, e), f = (v - c[0]![1]) / (c[3]![1] - c[0]![1]), s = e ? lerp(c[1]![0], c[2]![0], f) : lerp(c[0]![0], c[3]![0], f);
        k.pen(id, CUT, n); k.beam(pos([s, v], T * 0.3), pos([s + dir * (0.08 + rnd() * 0.45), v + (rnd() - 0.5) * 0.06], T * 0.3), 0.05, 0.03, N, BEAM, { caps: false, open: 'bottom' });
      }
    }
    k.pen(id);
    if (p.ridge && r.q1 > 1 - 1e-6 && gap(c[2]!, c[3]!) > 0.05) {
      const top = (T * slant) / p.run, out = (T * p.rise + 0.2 * p.run) / slant, foot = top - (out * p.rise) / p.run - 0.01, [a, b] = [pos(c[3]!, 0), pos(c[2]!, 0)], at = (q: V3, o: number, y: number): V3 => [q[0] + p.n[0] * o, q[1] + y, q[2] + p.n[1] * o];
      const g = look.top.layer === 'tile' || look.top.layer === 'tile_dark' ? this.pic({ p: 'ridge', slot: 'roof', run: 0, part: [0, 0, 1, 0.5] }) : null, x0 = c[3]![0], x1 = c[2]![0];
      k.poly([at(a, out, foot), at(b, out, foot), at(b, 0, top + 0.06), at(a, 0, top + 0.06)], g ? g.sf : look.edge, { face: [p.n[0], 1.4, p.n[1]], uv: g ? [g.uv(x0, 0), g.uv(x1, 0), g.uv(x1, 1), g.uv(x0, 1)] : undefined });
      k.poly([at(a, out, foot), at(b, out, foot), at(b, 0, top + 0.06), at(a, 0, top + 0.06)], look.edge, { face: [-p.n[0], -1.4, -p.n[1]], ao: 0.6 });
      for (const [q, end, e] of [[a, first, -1], [b, last, 1]] as const) if (end) k.poly([at(q, 0, 0), at(q, out, foot), at(q, 0, top + 0.06)], look.edge, { face: [p.u[0] * e, 0, p.u[1] * e], ao: 0.8 });
    }
    if (first && p.in0 > 0.05) this.hip(pos(c[0]!, T), pos(c[3]!, T), look.edge);
    if (!this.fine) return;
    if ((first && p.end0 > 0.05) || (last && p.end1 > 0.05)) for (const [on, a, b, e] of [[first && p.end0 > 0.05, c[0], c[3], -1], [last && p.end1 > 0.05, c[1], c[2], 1]] as const) if (on && look.wood) {
      const s = a[0] + e * 0.04, carve = this.shape.style.snow > 0, h0 = T - (carve ? 0.3 : 0.24), g = this.pic({ p: carve ? 'barge' : 'beam', slot: 'trim', run: 0 }), sd: V3 = [along[0] * e, 0, along[2] * e], back = a[0] - e * 0.01;
      k.poly([pos([s, a[1]], h0), pos([s, b[1]], h0), pos([s, b[1]], T + 0.02), pos([s, a[1]], T + 0.02)], g.sf, { face: sd, uv: [g.uv(a[1], 0), g.uv(b[1], 0), g.uv(b[1], 1), g.uv(a[1], 1)] });
      k.poly([pos([back, a[1]], h0), pos([back, b[1]], h0), pos([s, b[1]], h0), pos([s, a[1]], h0)], WHITE, { face: down, ao: 0.6 });
      k.poly([pos([back, a[1]], h0), pos([back, b[1]], h0), pos([back, b[1]], 0), pos([back, a[1]], 0)], WHITE, { face: [-sd[0], 0, -sd[2]], ao: 0.6 });
      k.poly([pos([back, a[1]], T + 0.02), pos([back, b[1]], T + 0.02), pos([s, b[1]], T + 0.02), pos([s, a[1]], T + 0.02)], look.edge, { face: N });
    }
    if (low && this.shape.style.gutters && p.run > 0.4 && p.over > 0.1) {
      const y = pos([0, c[0][1]], 0), g = (s: number): V3 => { const q = pos([s, c[0][1]], 0); return [q[0] + p.n[0] * 0.07, y[1] - 0.03, q[2] + p.n[1] * 0.07]; };
      const q = this.pic({ p: 'gutter', slot: 'none', run: 0 }), a = g(c[0][0]), b = g(c[1]![0]), lift = (v: V3, y: number, o: number): V3 => [v[0] + p.n[0] * o, v[1] + y, v[2] + p.n[1] * o], n: V3 = [p.n[0], 0, p.n[1]];
      k.poly([lift(a, -0.05, 0.065), lift(b, -0.05, 0.065), lift(b, 0.05, 0.065), lift(a, 0.05, 0.065)], q.sf, { face: n, uv: [q.uv(c[0]![0], 0), q.uv(c[1]![0], 0), q.uv(c[1]![0], 1), q.uv(c[0]![0], 1)] });
      k.poly([lift(a, -0.05, -0.065), lift(b, -0.05, -0.065), lift(b, -0.05, 0.065), lift(a, -0.05, 0.065)], GUTTER, { face: [0, -1, 0], ao: 0.6 });
      k.poly([lift(a, 0.03, -0.065), lift(b, 0.03, -0.065), lift(b, 0.03, 0.065), lift(a, 0.03, 0.065)], IRONWORK, { face: [0, 1, 0], ao: 0.4 });
    }
  }
  private snow(id: number, p: Plane, c: readonly P2[], nb: readonly number[], at: { low: boolean; first: boolean; last: boolean; top: boolean }, T: number) {
    const k = this.k.pen(id), l = Math.hypot(p.run, p.rise), h = this.shape.style.snow * clamp(1.75 - p.rise / p.run, 0.35, 1), far = !this.fine, seed = this.shape.seed % 17;
    const N = unit([p.n[0] * p.rise, p.run, p.n[1] * p.rise]), along: V3 = [p.u[0], 0, p.u[1]], slope = unit([-p.n[0] * p.run, p.rise, -p.n[1] * p.run]), add = (a: V3, b: V3, t: number): V3 => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t];
    const swell = (s: number, v: number) => 1 + 0.13 * Math.sin(s * 0.9 + seed + v * 0.4) + 0.08 * Math.sin(v * 1.7 - s * 0.5 + seed * 2), rim: readonly (readonly [number, number])[] = far ? [[-0.1, 0], [-0.14, 0.75], [0.3, 1]] : [[-0.08, 0], [-0.17, 0.42], [-0.1, 0.82], [0.32, 1]];
    interface Line { t: number; d: number; f: number; }
    const line = (edge0: boolean, edge1: boolean, size: number, ext0: number, ext1: number): Line[] => {
      const n = far || size < 1.8 ? 0 : Math.min(3, Math.floor(size / 1.8));
      return [...(edge0 ? rim.map(([d, f]) => ({ t: 0, d: Math.min(d, size * 0.4), f })) : [{ t: 0, d: -ext0, f: 1 }]), ...Array.from({ length: n }, (_, i) => ({ t: (i + 1) / (n + 1), d: 0, f: 1 })), ...(edge1 ? [...rim].reverse().map(([d, f]) => ({ t: 1, d: -Math.min(d, size * 0.4), f })) : [{ t: 1, d: ext1, f: 1 }])];
    };
    const wide = Math.max(gap(c[0], c[1]), gap(c[2], c[3])), rows = line(at.low, false, c[3][1] - c[0][1], 0, at.top && p.ridge ? (h * p.rise) / p.run : 0), hip0 = at.first && p.in0 > 0.05, hip1 = at.last && p.in1 > 0.05, cols = line(at.first && !hip0, at.last && !hip1, wide, hip0 ? h * 0.7 : 0, hip1 ? h * 0.7 : 0);
    const base = T * 0.3, top: V3[][] = rows.map(() => []), foot: V3[][] = rows.map(() => []), ids = rows.map((a, i) => cols.map((b) => {
      const v = lerp(c[0][1], c[3][1], a.t) + a.d, s = lerp(lerp(c[0]![0], c[3]![0], a.t), lerp(c[1]![0], c[2]![0], a.t), b.t) + b.d, f = Math.min(a.f, b.f), up = lerp(base, T + h * swell(s, v), f), e = 0.05;
      top[i]!.push(this.onPlane(p, s, v / l, up)); foot[i]!.push(this.onPlane(p, s, v / l, a.d || b.d ? base : T));
      let n: V3 = N;
      if (f > 0.99) n = add(add(N, along, (-h * (swell(s + e, v) - swell(s, v))) / e), slope, (-h * (swell(s, v + e) - swell(s, v))) / e);
      else { n = add([0, 0, 0], N, f * 1.1 - 0.15); if (a.f < 1) n = add(n, slope, a.f - 1.05); if (b.f < 1) n = add(n, along, (b.t < 0.5 ? -1 : 1) * (1.05 - b.f)); }
      return k.vert(top[i]![top[i]!.length - 1]!, unit(n), s, v, DRIFT, 0.65 + 0.15 * f, 0);
    }));
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < cols.length; j++) { const [a, b, d, e] = [ids[i][j], ids[i][j + 1], ids[i + 1][j + 1], ids[i + 1][j]]; k.tri(a, b, d); k.tri(a, d, e); }
    const m = rows.length - 1, w = cols.length - 1, face = (o: V3, z: number): V3 => [o[0] * z, o[1] * z, o[2] * z];
    for (const [i, out] of [face(slope, -1), along, slope, face(along, -1)].entries()) {
      const n = nb[i]!, back = [false, hip1, at.top, hip0][i]!;
      if ((n === NONE && !back) || gap(c[i]!, c[(i + 1) % 4]!) < 0.02) continue;
      k.pen(id, back ? SOLID : CUT, n);
      for (let j = 0; j < (i % 2 ? m : w); j++) { const [y0, x0, y1, x1] = i % 2 ? [j, i === 1 ? w : 0, j + 1, i === 1 ? w : 0] : [i ? m : 0, j, i ? m : 0, j + 1]; k.poly([foot[y0]![x0]!, foot[y1]![x1]!, top[y1]![x1]!, top[y0]![x0]!], DRIFT, { face: out, ao: 0.9 }); }
    }
    k.pen(id).poly([foot[0]![0]!, foot[0]![w]!, foot[m]![w]!, foot[m]![0]!], DRIFT, { face: face(N, -1), ao: 0.45 });
    if (at.low && this.fine) {
      const rnd = dice(id, 91);
      for (let s = c[0]![0] + 0.1; s < c[1]![0] - 0.1; s += 0.2 + rnd() * 0.3) {
        const len = 0.06 + 0.55 * rnd() ** 3, w = 0.014 + len * 0.045, o = this.onPlane(p, s, c[0][1] / l, 0.01), tip: V3 = [o[0], o[1] - len, o[2]], q = [0, 2.1, 4.2].map((g): V3 => [o[0] + Math.sin(g) * w, o[1], o[2] + Math.cos(g) * w]);
        if (rnd() < 0.45) for (let i = 0; i < 3; i++) k.poly([q[i]!, tip, q[(i + 1) % 3]!], ICICLE, { face: [Math.sin(i * 2.1 + 1.05), 0, Math.cos(i * 2.1 + 1.05)] });
      }
    }
  }
  private hip(a: V3, b: V3, s: Surf): void { this.k.beam([a[0], a[1] + 0.01, a[2]], [b[0], b[1] + 0.01, b[2]], 0.2, 0.09, [0, 1, 0], s, { caps: false, open: 'bottom' }); }

  private floor(id: number, cell: Cell, f: Extract<Cell['form'], { t: 'floor' }>) {
    const k = this.k.pen(id), wood = f.mat === 'timber', look = f.cover ? COVER_LOOK[f.cover] : null, T = cell.h[1] * 2, top = look ? look.top : wood ? BOARDS : SLAB, under = !wood ? SLAB : this.shape.walls.some((w) => w.look === 'adobe' || w.look === 'log' || w.look === 'planks') ? BOARDS : CEILING, edge = wood ? BEAM : RUBBLE, y = f.y - (f.deck ? 0 : this.fine ? 0.015 : 0.06), cut = this.clip([[f.x0, f.z0], [f.x1, f.z0], [f.x1, f.z1], [f.x0, f.z1]], f.wing);
    const nb = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dz]) => this.floorCell(f.y, (f.x0 + f.x1) / 2 + dx * (f.x1 - f.x0), (f.z0 + f.z1) / 2 + dz * (f.z1 - f.z0)));
    if (cut.length < 3) return;
    const flat = (q: readonly P2[], h: number, s: Surf, ao: number) => k.poly(q.map(([x, z]) => [x, h, z] as V3), s, { face: [0, h === y ? 1 : -1, 0], along: f.joists === 'x' ? [0, 0, 1] : [1, 0, 0], ao });
    const mid: P2 = [cut.reduce((a, c) => a + c[0], 0) / cut.length, cut.reduce((a, c) => a + c[1], 0) / cut.length], tear: Tear = wood ? 'splinter' : 'crack';
    if (!this.jagged && (!f.deck || cut.length === 4)) {
      if (f.deck) k.pen(id); else this.indoors(id, [mid[0], y, mid[1]]);
      flat(cut, y, top, f.deck ? 1 : 0.55);
      flat(cut, y - T, under, 0.62);
    }
    cut.forEach((a, i) => {
      const b = cut[(i + 1) % cut.length], m = mix(a, b, 0.5), on = Math.abs(m[1] - f.z0) < 0.01 ? 0 : Math.abs(m[0] - f.x1) < 0.01 ? 1 : Math.abs(m[1] - f.z1) < 0.01 ? 2 : Math.abs(m[0] - f.x0) < 0.01 ? 3 : -1, n = on < 0 ? NONE : nb[on], across = f.joists === 'x' ? on === 1 || on === 3 : on === 0 || on === 2, line = n === NONE || !this.jagged ? [a, b] : torn(a, b, wood && !across ? 'none' : tear, [0.2 * Math.max(1, this.step / 2), 0.22], 0.25, Math.round(f.y * 10));
      if (this.jagged || (f.deck && cut.length !== 4)) {
        if (f.deck) k.pen(id); else this.indoors(id, [(mid[0] + a[0] + b[0]) / 3, y, (mid[1] + a[1] + b[1]) / 3]);
        flat([mid, ...line], y, top, on < 0 || !f.deck ? 0.55 : 1); flat([mid, ...line], y - T, under, 0.62);
      }
      if (n === NONE || !this.clean || n === LOST) {
        k.pen(id, n === NONE ? SOLID : CUT, n);
        k.band(line.map(([x, z]) => [x, y, z] as V3), line.map(([x, z]) => [x, y - T, z] as V3), edge, { uv: [...line.map(([x, z]): P2 => [x + z, 0]), ...line.map(([x, z]): P2 => [x + z, T])], face: [m[0] - mid[0], 0, m[1] - mid[1]], ao: 0.6 });
      }
      if (!this.fine || n === NONE) return;
      const len = gap(a, b), dir: P2 = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len], sg = (m[0] - mid[0]) * dir[0] + (m[1] - mid[1]) * dir[1] < 0 ? -1 : 1, step = (wood ? 0.6 : 0.5) * Math.max(1, this.step / 2);
      if (wood && !across) return;
      for (let t = step / 2; t < len; t += step) { const p = mix(a, b, t / len), rnd = dice(id, t, i), l = (wood ? 0.2 : 0.12) + rnd() * (wood ? 0.6 : 0.45), h = wood ? y - T * 0.55 : y - T * (rnd() < 0.5 ? 0.25 : 0.75), sag = wood ? 0 : rnd() * 0.18; k.beam([p[0], h, p[1]], [p[0] + dir[0] * sg * l, h - sag, p[1] + dir[1] * sg * l], wood ? 0.09 : 0.022, wood ? T * 0.75 : 0.022, [0, 1, 0], wood ? BEAM : surf('corrugated_rust', { k: 0.6 }), { ao: 0.7, caps: wood, open: wood ? 'top' : 'bottom' }); }
    });
  }
  private readonly floors = new Map<string, number>();
  private floorCell(y: number, x: number, z: number) {
    const key = (a: number, b: number, c: number) => `${Math.round(a * 20)}|${Math.round(b * 5)}|${Math.round(c * 5)}`;
    if (!this.floors.size) for (const { id, cell } of this.cells) if (cell.form.t === 'floor') { const f = cell.form; for (const i of [-0.1, 0.1]) for (const j of [-0.1, 0.1]) this.floors.set(key(f.y, (f.x0 + f.x1) / 2 + i, (f.z0 + f.z1) / 2 + j), id); }
    return this.floors.get(key(y, x, z)) ?? NONE;
  }
  private clip(q: P2[], wing: number): P2[] {
    for (const w of this.shape.walls) if (w.wing === wing && w.bend && !w.inner) {
      const side = (p: P2) => (p[0] - w.o[0]) * w.n[0] + (p[1] - w.o[1]) * w.n[1] + w.thick * 0.97, out: P2[] = [];
      q.forEach((a, i) => { const b = q[(i + 1) % q.length], x = side(a), y = side(b); if (x <= 0) out.push(a); if ((x < 0 && y > 0) || (x > 0 && y < 0)) out.push(mix(a, b, x / (x - y))); });
      q = out;
    }
    return q;
  }
  private chimney(id: number, cell: Cell, f: Extract<Cell['form'], { t: 'chimney' }>) {
    const k = this.k.pen(id), look = WALL_LOOK[f.look], [x, , z] = cell.c;
    k.box(x, f.y0, z, f.w, f.y1 - f.y0, f.d, cell.yaw, f.look === 'brick' ? surf('brick', { k: 0.85 }) : look.out);
    if (!f.top || !this.fine) return;
    k.box(x, f.y1 - 0.24, z, f.w + 0.1, 0.09, f.d + 0.1, cell.yaw, look.out, { foot: true });
    k.box(x, f.y1 - 0.06, z, f.w + 0.14, 0.08, f.d + 0.14, cell.yaw, surf('trim', { k: 0.8 }), { foot: true });
    for (const i of f.w > 0.8 ? [-1, 1] : [0]) k.lathe(x + (i * f.w) / 4, z, [[f.y1, 0.12], [f.y1 + 0.28, 0.095], [f.y1 + 0.32, 0.12], [f.y1 + 0.36, 0.12]], 8, surf('tile', { k: 1.4 }));
  }
  private dormer(id: number, f: Extract<Cell['form'], { t: 'dormer' }>, p: Plane) {
    const k = this.k.pen(id), look = COVER_LOOK[p.cover], h = f.h, w = f.w / 2, back = p.run * f.q, deep = Math.min(p.run * (1 - f.q), ((h + 0.35) * p.run) / p.rise) + 0.15, foot = p.o[1] + p.rise * f.q, P = (s: number, y: number, d: number): V3 => [p.o[0] + p.u[0] * (f.s + s) - p.n[0] * (back + d), foot + y, p.o[2] + p.u[1] * (f.s + s) - p.n[1] * (back + d)], n: V3 = [p.n[0], 0, p.n[1]], u: V3 = [p.u[0], 0, p.u[1]], cheek = surf('stucco', { slot: 'wall' }), e = h * 0.72;
    k.poly([P(-w, -0.3, 0), P(w, -0.3, 0), P(w, e, 0), P(0, h, 0), P(-w, e, 0)], cheek, { face: n });
    for (const s of [-1, 1]) k.poly([P(s * w, -0.3, 0), P(s * w, e, 0), P(s * w, e, deep), P(s * w, -0.3, deep)], cheek, { face: [u[0] * s, 0, u[2] * s] });
    for (const s of [-1, 1]) { const a = P(0, h + 0.06, -0.15), b = P(s * (w + 0.14), e - 0.06, -0.15), c = P(s * (w + 0.14), e - 0.06, deep), d = P(0, h + 0.06, deep); k.poly([a, b, c, d], look.top, { face: [u[0] * s, 1.5, u[2] * s], uv: [[0, 0.7], [0, 0], [deep, 0], [deep, 0.7]] }); k.poly([a, b, P(s * (w + 0.14), e - 0.16, -0.15), P(0, h - 0.06, -0.15)], surf('timber', { slot: 'trim' }), { face: n }); }
    k.poly([P(-w, -0.3, deep), P(w, -0.3, deep), P(w, e, deep), P(0, h, deep), P(-w, e, deep)], cheek, { face: [-n[0], 0, -n[2]], ao: 0.7 });
    const g = w * 0.68;
    const { sf, uv } = this.pic({ p: 'small_a', slot: 'trim' }), put = (d: number): void => k.poly([P(-g, 0.08, d), P(g, 0.08, d), P(g, e - 0.04, d), P(-g, e - 0.04, d)], sf, { face: n, uv: [uv(0, 0), uv(1, 0), uv(1, 1), uv(0, 1)], room: [[-g, 0.8], [g, 0.8], [g, 1.8], [-g, 1.8]] });
    put(this.fine ? -0.03 : -0.1);
  }
  private balcony(id: number, w: Wall, q: Opening): void {
    const k = this.k.pen(id), a = q.s0 - 0.45, b = q.s1 + 0.45, y = q.y0 - 0.02, at = (s: number, h: number, d: number): V3 => this.at(w, s, h, d), up: V3 = [0, 1, 0];
    this.strip(w, a, b, y - 0.16, y, 1.0, surf('trim', { slot: 'trim', k: 0.9 }));
    const f: Pic = { p: this.shape.seed % 2 ? 'rail_a' : 'rail_b', slot: 'none', cut: true }, { sf, uv } = this.pic(f), u: V3 = [w.u[0], 0, w.u[1]], deep = 0.95 / KIT[f.p][1], side = (s: number, z: number): void => k.poly([at(s, y, 0), at(s, y, -0.95), at(s, y + 1, -0.95), at(s, y + 1, 0)], sf, { face: [u[0] * z, 0, u[2] * z], uv: [uv(0, 0), uv(deep, 0), uv(deep, 1), uv(0, 1)] });
    this.card(w, f, a, b, y, y + 1, -0.95); side(a, -1); side(b, 1);
    this.card(w, f, a, b, y, y + 1, -0.95, { back: true }); side(a, 1); side(b, -1);
    if (!this.fine) return;
    for (const s of [a + 0.3, b - 0.3]) k.beam(at(s, y - 0.5, 0), at(s, y - 0.16, -0.7), 0.1, 0.12, up, surf('trim', { slot: 'trim', k: 0.8 }), { caps: false });
  }

  private heap(cell: Cell, id: number): void {
    const at = spill(this.shape, cell);
    if (!at?.stone) return;
    this.k.pen(id === LOST ? NONE : id, id === LOST ? SOLID : GHOST);
    const { foot, a, b, top } = mound(at, id), spoil: Surf = { ...at.stone.grit, tri: true };
    for (let i = 0; i < SIDES; i++) { const j = (i + 1) % SIDES, g = (i / SIDES) * Math.PI * 2, f: V3 = [Math.cos(g), 1, Math.sin(g)]; this.k.poly([foot[i]!, foot[j]!, a[j]!, a[i]!], spoil, { face: f, ao: 0.8 }); this.k.poly([a[i]!, a[j]!, b[j]!, b[i]!], spoil, { face: f, ao: 0.8 }); this.k.poly([b[i]!, b[j]!, top], spoil, { face: [0, 1, 0], ao: 0.9 }); }
  }
  private ground(): void {
    const k = this.k.pen(NONE);
    for (const g of this.shape.grounds) {
      const pts: P2[] = g.round ? Array.from({ length: g.round }, (_, i) => { const a = ((i + 0.5) / g.round) * Math.PI * 2; return [g.x + (Math.sin(a) * g.w) / 2, g.z + (Math.cos(a) * g.w) / 2] as P2; }) : [[g.x - g.w / 2, g.z - g.d / 2], [g.x + g.w / 2, g.z - g.d / 2], [g.x + g.w / 2, g.z + g.d / 2], [g.x - g.w / 2, g.z + g.d / 2]];
      const slab = (q: readonly P2[]) => { this.indoors(NONE, [q.reduce((s, c) => s + c[0], 0) / q.length, 0, q.reduce((s, c) => s + c[1], 0) / q.length]).poly(q.map(([x, z]) => [x, 0.03, z]), surf('floor', { k: 2.6 }), { face: [0, 1, 0], ao: 0.6 }); };
      const nx = this.lean ? 1 : Math.ceil(g.w / 3), nz = this.lean ? 1 : Math.ceil(g.d / 3), at = (i: number, j: number): P2 => [g.x + (i / nx - 0.5) * g.w * 0.985, g.z + (j / nz - 0.5) * g.d * 0.985];
      if (!this.closed) {
        if (g.round) pts.forEach((c, i) => slab([[g.x, g.z], c, pts[(i + 1) % pts.length]!].map(([x, z]) => [g.x + (x! - g.x) * 0.985, g.z + (z! - g.z) * 0.985])));
        else for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) slab([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
      }
      k.pen(NONE);
      pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]!, m = mix(a, b, 0.5); k.poly([[a[0], -4, a[1]], [b[0], -4, b[1]], [b[0], 0.03, b[1]], [a[0], 0.03, a[1]]], this.shape.style.plinth > 0 ? surf('trim', { slot: 'trim', k: 0.6 }) : WALL_LOOK[g.look].out, { face: [m[0] - g.x, 0, m[1] - g.z], ao: 0.8 }); });
    }
    if (!this.fine) return;
    for (const w of this.shape.walls) {
      if (w.inner || w.levels[0] > 0.05) continue;
      const look = WALL_LOOK[w.look];
      if (look.tear === 'splinter' || look.core.layer === 'zinc') continue;
      const cut = w.bend ? 0 : w.trim, L = w.length - 2 * cut, n = Math.max(2, Math.round(L / 0.45)), T = w.thick - 0.04, rnd = dice(w.o[0], w.o[1], w.length), hs = Array.from({ length: n }, () => 0.08 + rnd() * rnd() * 0.42);
      for (let i = 0; i < n; i++) {
        const a = cut + (L * i) / n, b = cut + (L * (i + 1)) / n, m = (a + b) / 2, h = hs[i];
        if (w.openings.some((q) => q.y0 < 0.3 && m > q.s0 - 0.2 && m < q.s1 + 0.2)) continue;
        const f = (p: readonly (readonly [number, number, number])[], face: V3): void => k.poly(p.map(([s, y, d]) => this.at(w, s, y, d)), look.core, { face, ao: 0.8 });
        f([[a, 0, 0.02], [b, 0, 0.02], [b, h, 0.02], [a, h, 0.02]], [w.n[0], 0, w.n[1]]); f([[a, 0, T], [b, 0, T], [b, h, T], [a, h, T]], [-w.n[0], 0, -w.n[1]]); f([[a, h, 0.02], [b, h, 0.02], [b, h, T], [a, h, T]], [0, 1, 0]);
        for (const [s, o, e] of [[a, hs[i - 1] ?? 0, -1], [b, hs[i + 1] ?? 0, 1]] as const) if (o < h) f([[s, o, 0.02], [s, h, 0.02], [s, h, T], [s, o, T]], [w.u[0] * e, 0, w.u[1] * e]);
      }
    }
  }
}

const MOST_TRIS = 60000;
export function drawShape(shape: BuildingShape, detail: Detail, lean = false, clean = false): Shell {
  let step = shape.cells.length > 150 ? 1.5 : 1, k = new Drawer(shape, detail, step, lean, clean).draw();
  while (detail === 'broken' && k.tris > MOST_TRIS && step < 6) k = new Drawer(shape, detail, (step *= 1.6), lean, clean).draw();
  return k;
}
