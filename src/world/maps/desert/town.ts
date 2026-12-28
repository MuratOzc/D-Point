import { Rng } from '../../../core/math.ts';
import { alongX, clamp, type Pt } from '../../terrain/grid.ts';
import type { Plan } from '../../design/plan.ts';
import type { Scatter } from '../../design/scatter.ts';
import type { BuildingShape } from '../../structures/index.ts';
import { TOWN, type Layout } from './layout.ts';
import { PI, Stage } from './stage.ts';
import { CITADEL, GATE_TOWER, HOUSES, MINARET, MOSQUE, RUINS, SHOPS, TOWER, WALL, WALL_LOW, mudSkin } from './shapes.ts';

type Rect = readonly [u0: number, u1: number, v0: number, v1: number];
type Rot = 0 | 1 | 2 | 3;
export interface Lot { u: number; v: number; hu: number; hv: number; h: number; rot: Rot; shop: boolean; ruin: boolean; }
interface Alley { a: Pt; b: Pt; width: number; }

const RING: readonly Pt[] = [[-142, -102], [-60, -107], [62, -105], [142, -98], [145, -42], [143, 50], [132, 103], [60, 109], [-52, 107], [-142, 102], [-145, 44], [-145, -46]].map(([x, z]) => ({ x: x, z: z }));
const SIDES: readonly { gate?: number; breach?: number }[] = [{}, { gate: 52 }, { breach: 20 }, { breach: 24 }, { gate: 42 }, {}, {}, { gate: 52 }, { breach: 20 }, { breach: 24 }, { gate: 42 }, {}];
const GATE = 11, STEP = 14;
const PICKS = [0, 0, 0, 1, 1, 1, 2, 3, 3, 4, 5, 6, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 12, 13, 13, 14, 14] as const;

export class Town {
  readonly lots: Lot[] = [];
  readonly courts: Rect[] = [];
  readonly alleys: Alley[] = [];
  private readonly L: Layout;
  private readonly rng = new Rng(40711);
  private s!: Scatter;
  private k = 0;
  constructor(plan: Plan, L: Layout) {
    this.L = L;
    const T = (u: number, v: number): Pt => L.townPt(u, v), lane = (...p: [number, number][]) => { plan.road('lane', 3.6, p.map(([u, v]) => T(u, v))); };
    lane([-148, 2], [-128, 2], [-90, 2], [-46, 2], [-14, 2], [10, 1]);
    lane([148, 0], [128, -2], [90, -2.5], [46, -2.5], [24, -2], [10, 1]);
    lane([-8, -114], [-8, -90], [-7, -64], [-5, -50], [-5, -24], [2, -6], [10, 1]);
    lane([8, 114], [7, 92], [6.5, 66], [11, 53], [11, 30], [10, 14], [10, 1]);
  }
  private at(u: number, v: number): Pt { return this.L.townPt(u, v); }
  private put(shape: BuildingShape, u: number, v: number, rot: Rot, o: { shop?: boolean; ruin?: boolean; soft?: number; yaw?: number; keep?: boolean } = {}) {
    const p = this.at(u, v), q = rot & 1;
    this.s.building(shape, p.x, p.z, o.yaw ?? TOWN.a + (rot * Math.PI) / 2, { skin: o.keep ? undefined : mudSkin(this.k++, shape), force: true, margin: 0.2, soft: o.soft ?? 2.2, shore: 0 });
    this.lots.push({ u, v, hu: shape.half[q ? 2 : 0], hv: shape.half[q ? 0 : 2], h: shape.half[1] * 2, rot, shop: !!o.shop, ruin: !!o.ruin });
  }
  build(s: Scatter) {
    this.s = s;
    this.landmarks();
    this.strips();
    this.wall();
  }
  private landmarks() {
    this.put(CITADEL, -106, -76, 0, { keep: true, soft: 5 });
    this.put(TOWER, -122, -60, 0, { keep: true });
    this.put(MOSQUE, 17, -36, 0, { keep: true, soft: 5 });
    this.put(MINARET, 36.5, -32, 0, { keep: true, soft: 4 });
    for (const [k, u, v, rot] of [[0, -26, -13, 1], [1, -26, 15, 1], [2, 32, 9, 3], [0, 32, 21, 3]] as const) this.put(SHOPS[k], u, v, rot, { shop: true });
  }
  private strips() {
    this.strip([-78, -12, -90, -57], { south: true, north: true });
    this.strip([-126, -10, -52, -25], { south: true, north: true });
    this.strip([-126, -32, -20, -3.5], { south: true, souk: [-100, -32] });
    this.strip([-2, 126, -90, -56], { south: true, north: true, wide: true });
    this.strip([51, 127, -51, -30], { south: true, north: true });
    this.strip([51, 127, -25, -8], { south: true, souk: [51, 90] });
    this.strip([38, 126, 3, 25], { north: true, south: true, souk: [38, 72] });
    this.strip([16.5, 126.5, 30, 56], { north: true, south: true, souk: [16, 30] });
    this.strip([14, 126, 62.5, 91], { north: true, south: true, wide: true });
    this.strip([-126, -32, 7.5, 24.5], { north: true, souk: [-90, -32] });
    this.strip([-126, 6, 29.5, 56], { north: true, south: true, souk: [-24, 6] });
    this.strip([-126, 1, 61, 91], { north: true, south: true });
  }
  private strip([u0, u1, v0, v1]: Rect, o: { north?: boolean; south?: boolean; wide?: boolean; souk?: readonly [number, number] }) {
    const cuts = [u0], n = Math.max(1, Math.round((u1 - u0) / (o.wide ? 42 : 36)));
    for (let k = 1; k < n; k++) cuts.push(2 * Math.round((u0 + ((u1 - u0) * (k + this.rng.range(-0.2, 0.2))) / n) / 2));
    cuts.push(u1);
    const main = 1 + this.rng.int(Math.max(1, n - 1));
    for (let k = 0; k < n; k++) {
      const gap = (j: number): number => (j === main ? 4 : 2.6), a = cuts[k] + (k ? gap(k) : 0), b = cuts[k + 1] - (k < n - 1 ? gap(k + 1) : 0);
      if (k) this.alleys.push({ a: { x: cuts[k], z: v0 }, b: { x: cuts[k], z: v1 }, width: gap(k) * 2 });
      this.block([a, b, v0, v1], o);
    }
    if (o.north) this.alleys.push({ a: { x: u0, z: v0 - 2.5 }, b: { x: u1, z: v0 - 2.5 }, width: 5 });
  }
  private block(r: Rect, o: { north?: boolean; south?: boolean; souk?: readonly [number, number] }) {
    const [u0, u1, v0, v1] = r, h = v1 - v0, two = o.north && o.south, deep = two ? Math.min(12, h / 2) : Math.min(12, h - 4);
    let n = 0, s = 0;
    if (o.north) n = this.houses(u0, u1, v0, 1, deep, o.souk);
    if (o.south) s = this.houses(u0, u1, v1, -1, two ? Math.min(12, h - n) : deep, two ? undefined : o.souk);
    const court: Rect = [u0, u1, v0 + (o.north ? n : 0), v1 - (o.south ? s : 0)];
    this.courts.push(court);
  }
  private houses(u0: number, u1: number, v: number, dir: 1 | -1, deep: number, souk?: readonly [number, number]): number {
    const { rng } = this, rot: Rot = dir > 0 ? 2 : 0;
    let u = u0, most = 0;
    while (u1 - u >= 7.9) {
      const left = u1 - u;
      if (left > 18 && rng.next() < 0.11) { this.yard(u, u + 8, v, dir, Math.min(deep, 9)); u += 8; continue; }
      const market = souk && u + 6 > souk[0] && u + 6 < souk[1] && left >= 12, hit = rng.next() < 0.1 + 0.5 * this.shelled(u + 5, v);
      const list = market ? [...SHOPS] : hit ? [...RUINS] : PICKS.map((k) => HOUSES[k]), fit = list.filter((q) => { const w = q.half[0] * 2, rest = left - w; return q.half[2] * 2 <= deep + 0.01 && (Math.abs(rest) < 0.05 || rest >= 7.9); });
      const pool = fit.length ? fit : HOUSES.filter((q) => q.half[0] * 2 <= left + 0.01 && q.half[2] * 2 <= deep + 0.01);
      const q = pool[rng.int(pool.length)], w = q.half[0] * 2, d = q.half[2] * 2;
      this.put(q, u + w / 2, v + (dir * d) / 2, rot, { shop: !!market, ruin: hit && !market });
      most = Math.max(most, d);
      u += w;
    }
    if (u1 - u > 1.5) this.yard(u, u1, v, dir, 6);
    return most;
  }
  private shelled(u: number, v: number) { return clamp(Math.max(1 - Math.hypot(u - 78, v + 72) / 46, 1 - Math.hypot(u + 74, v - 76) / 46, 0.8 - Math.hypot(u - 22, v - 40) / 40), 0, 1); }
  private yard(u0: number, u1: number, v: number, dir: 1 | -1, depth: number) { this.courts.push(dir > 0 ? [u0, u1, v, v + depth] : [u0, u1, v - depth, v]); }

  private wall() {
    RING.forEach((a, i) => {
      const b = RING[(i + 1) % RING.length], side = SIDES[i], dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len, yaw = TOWN.a + alongX(ux, uz);
      const spot = (t: number): Pt => ({ x: a.x + ux * t, z: a.z + uz * t }), lay = (from: number, to: number, keep: 0 | 1) => {
        const n = Math.floor((to - from + 0.3) / STEP), rest = to - from - n * STEP, start = keep ? from : from + rest;
        for (let k = 0; k < n; k++) { const p = spot(start + (k + 0.5) * STEP); this.put(WALL, p.x, p.z, 0, { yaw, keep: true, soft: 1.5 }); }
        if (rest > 1.2) this.crack(spot(keep ? to - rest / 2 : from + rest / 2), yaw, rest);
      };
      this.put(TOWER, a.x, a.z, 0, { yaw: TOWN.a + 0.3 * i, keep: true });
      const from = 3.6, to = len - 3.6;
      if (side.gate !== undefined) {
        const g = side.gate, reach = GATE / 2 + 6;
        for (const s of [-1, 1]) { const p = spot(g + s * (GATE / 2 + 3)); this.put(GATE_TOWER, p.x, p.z, 0, { yaw, keep: true }); }
        lay(from, g - reach, 0);
        lay(g + reach, to, 1);
        const p = spot(g), q = this.at(p.x, p.z), y = this.s.t.at(q.x, q.z);
        this.s.plan.span({ x: q.x, z: q.z, yaw, length: GATE + 0.8, width: 5.6, deckY: y + 9.4, thick: 4.6, kind: 'gatearch', under: true, hp: 7 });
      } else if (side.breach) {
        const mid = len / 2, w = side.breach / 2;
        lay(from, mid - w, 1);
        lay(mid + w, to, 0);
      } else lay(from, to, 1);
    });
  }
  private crack(p: Pt, yaw: number, wide: number) {
    if (wide >= 11) this.put(WALL_LOW, p.x, p.z, 0, { yaw, keep: true });
    else { const q = this.at(p.x, p.z), n = Math.max(1, Math.round(wide / 6)); for (let k = 0; k < n; k++) { const c = this.s.t, off = (k - (n - 1) / 2) * 5.5, x = q.x + Math.cos(yaw) * off, z = q.z - Math.sin(yaw) * off; if (c.cell(x, z) >= 0) this.s.add({ kind: 'spoil', x, z, yaw: yaw + this.rng.range(-0.2, 0.2), half: [3.2, 1.1, 2.6], variant: this.rng.int(3) }); } }
  }

  dress(s: Scatter) {
    const q = new Stage(s, TOWN.x, TOWN.z, TOWN.a);
    this.square(q);
    this.yards(q);
    this.streets(q);
    this.bridges(q);
    this.souk(q);
    this.breaches(q);
  }
  private roof(u: number, v: number) { for (const l of this.lots) if (Math.abs(u - l.u) < l.hu && Math.abs(v - l.v) < l.hv) return l.ruin ? 1 : l.h; return 0; }
  private square(q: Stage) {
    q.put('well', -9, 18.5); q.put('trough', -5.6, 19, 0.1);
    for (const [u, v, r, k] of [[-6, -13, 0.3, 0], [20, 12, 1.9, 1]] as const) q.put('hulk', u, v, r, { variant: k });
    for (const [u, v, r] of [[-13, -9, 1.4], [18, -14, 0.2], [-16, 10, 1.7], [20, 20, 0.4], [1, 12, 0.1], [22, -9.5, 0]] as const) { q.put('sandbags', u, v, r, { variant: 1 }); q.put('sandbags', u + Math.cos(r) * 3.25, v - Math.sin(r) * 3.25, r, { variant: 2 }); }
    for (const [u, v, r] of [[-15, 15.5, 0.6], [15, 7, 1.1], [-3, -17, 2]] as const) q.put('spoil', u, v, r);
    for (const [u, v, r] of [[-17, -14, 1.57], [-17, 20, 1.57], [-12, 24.5, 0], [22, 24, 0], [25, 12, 1.57]] as const) { q.put('stall', u, v, r); q.put('wares', u + 0.5, v + 2.2, r + 0.3); }
    for (const [u, v] of [[-10, 14], [-12, -17], [24, -16], [16, 17], [5, -23], [41, -23], [29, -23], [44, -44], [4, -46]] as const) q.palm(u, v, q.range(0.85, 1.2));
    q.line('mudwall', [[2, -20.5], [13, -20.5]], { keep: 1, variant: () => 3 });
    q.line('mudwall', [[21, -20.5], [46, -20.5]], { keep: 0.92, variant: () => 3 });
    q.line('mudwall', [[46.5, -20], [46.5, -50]], { keep: 0.9, variant: () => 3 });
    q.put('barricade', -21, -1, PI / 2); q.put('barricade', -21, 5, PI / 2); q.put('car', 6, 22, 1.3, { variant: 5 }); q.put('cart', 14, -10, 0.5, { variant: 2 });
    for (let k = 0; k < 10; k++) { q.put('jars', q.range(-20, 26), q.range(-19, 26)); q.put('barrel', q.range(-20, 26), q.range(-19, 26)); }
  }
  private yards(q: Stage) {
    for (const [u0, u1, v0, v1] of this.courts) {
      const w = u1 - u0, h = v1 - v0;
      if (h < 2.2 || w < 1.5) continue;
      const mid = (v0 + v1) / 2;
      q.wall(u0 + 0.3, v0, u0 + 0.3, v1, 0.9);
      q.wall(u1 - 0.3, v1, u1 - 0.3, v0, 0.9);
      if (h > 4 && (this.roof((u0 + u1) / 2, v0 - 1) === 0)) q.wall(u0, v0 + 0.3, u1, v0 + 0.3, 0.8);
      if (h > 4 && (this.roof((u0 + u1) / 2, v1 + 1) === 0)) q.wall(u0, v1 - 0.3, u1, v1 - 0.3, 0.8);
      for (let u = u0 + q.range(8, 13); u < u1 - 6; u += q.range(9, 16)) if (h > 5) q.wall(u, v0, u, v1, 0.8);
      const n = Math.max(1, Math.round((w * h) / 46));
      for (let k = 0; k < n; k++) {
        const u = q.range(u0 + 1, u1 - 1), v = q.range(v0 + 1, v1 - 1), r = q.s.rng.next();
        if (r < 0.26) q.palm(u, v, q.range(0.6, 1.1), -9); else if (r < 0.5) q.put('jars', u, v, q.range(0, 6), { force: true }); else if (r < 0.66) q.put('wares', u, v, q.range(0, 6), { force: true }); else if (r < 0.74) q.put('woodpile', u, v, 0, { force: true, scale: 0.7 }); else if (r < 0.8) q.put('trough', u, v, 0, { force: true }); else if (r < 0.86) q.put('cart', u, v, q.range(0, 6), { force: true }); else { const p = q.at(u, v); if (q.s.claim(p.x, p.z, 0, 0.6, 0.6, { force: true, margin: 0.1 })) q.s.plant(r < 0.93 ? 'olive' : 'bush', p.x, p.z, { scale: q.range(0.6, 1) }); }
      }
      if (h > 8 && w > 14) q.put('well', (u0 + u1) / 2, mid, 0, { force: true });
    }
  }
  private streets(q: Stage) {
    for (const l of this.lots) {
      if (l.rot === 0 && l.hu > 11) continue;
      const nu = l.rot === 1 ? 1 : l.rot === 3 ? -1 : 0, nv = l.rot === 0 ? 1 : l.rot === 2 ? -1 : 0, front = nu ? l.hu : l.hv, half = nu ? l.hv : l.hu, turn = (l.rot * PI) / 2;
      const spot = (t: number, out: number): [number, number] => (nu ? [l.u + nu * (front + out), l.v - nu * t] : [l.u + nv * t, l.v + nv * (front + out)]);
      if (l.ruin) { const [u, v] = spot(q.range(-half * 0.5, half * 0.5), 0.6); if (q.chance(0.5)) q.put('wares', u, v, q.range(0, 6), { force: true, variant: 3 }); continue; }
      const things = l.shop ? 3 : q.chance(0.72) ? 1 + q.int(2) : 0;
      for (let k = 0; k < things; k++) { const [u, v] = spot(q.range(-half + 1, half - 1), 0.72), kind = q.s.rng.next(); q.put(kind < 0.4 ? 'jars' : kind < 0.8 ? 'wares' : 'bench', u, v, turn, { force: true, margin: 0 }); }
      if (l.shop) for (const t of [-half + 3, half - 3]) { const [u, v] = spot(t, 1.35); q.put('stall', u, v, turn, { force: true, margin: 0 }); }
      if (q.chance(l.shop ? 0.8 : 0.24)) { const [u, v] = spot(q.range(-half + 1.6, half - 1.6), 0.07), p = q.at(u, v); q.s.add({ kind: 'rug', x: p.x, z: p.z, yaw: q.a + turn, half: [1, 1.1, 0.05], crushT: 1, hp: 0.1, solid: false, variant: q.int(5), lift: 1.5 }); }
      if (q.chance(0.12)) { const [u, v] = spot(half - 0.8, 0.8); q.put('lamp', u, v, turn - PI / 2, { force: true, margin: 0, variant: 1 }); }
    }
    for (const [u, v, r] of [[-96, -1, PI / 2], [-58, 6, PI / 2], [64, 0, PI / 2], [106, -5, PI / 2], [-11.2, -76, 0], [0.8, -40, 0], [14.5, 42, 0], [3, 73, 0]] as const) q.put('barricade', u, v, r, { force: true });
    for (const [u, v, r, k] of [[-118, 4.6, 0.2, 4], [78, -5.6, 0.1, 5], [2.4, 86, 1.7, 5], [-4, -98, 0.6, 4], [118, 57, 1.2, 4], [-80, -55, 0.1, 5]] as const) q.put('car', u, v, r, { force: true, variant: k });
    for (const [u, v, r] of [[-131, 58, 1.5], [132, -66, 1.4], [40, 97, 0.1], [-88, -98, 0]] as const) q.put('hulk', u, v, r, { force: true });
    for (const [u, v] of [[-132, -20], [-131, 20], [134, 30], [132, 76], [80, 98], [-30, 100], [-96, 98], [30, -98], [96, -96]] as const) { q.put('cart', u, v, q.range(0, 6)); q.put('haystack', u + 5, v, 0, { scale: 0.7 }); q.put('barrel', u - 4, v + 1); q.crate(u - 4, v - 1.6); }
  }
  private bridges(q: Stage) {
    for (const a of this.alleys) {
      const long = Math.hypot(a.b.x - a.a.x, a.b.z - a.a.z), across = a.a.x === a.b.x;
      if (a.width > 6) continue;
      for (let t = 5, next = 0; t < long - 4; t += 2) {
        if (t < next) continue;
        const u = a.a.x + ((a.b.x - a.a.x) * t) / long, v = a.a.z + ((a.b.z - a.a.z) * t) / long, r = a.width / 2 + 1.4, deep = q.range(4, 7);
        const sides = [-1, 1].map((s) => Math.min(...[-deep / 2 + 0.4, deep / 2 - 0.4].map((d) => (across ? this.roof(u + s * r, v + d) : this.roof(u + d, v + s * r)))));
        if (Math.min(sides[0], sides[1]) < 6.2) continue;
        next = t + q.range(16, 26);
        q.hang({ kind: 'sabat', length: a.width + 0.5, width: deep, thick: 2.5, hp: 1.6, variant: q.int(3) }, u, v, across ? 0 : PI / 2, 6.75);
      }
    }
  }
  private souk(q: Stage) {
    const cloth = (u: number, v: number, turn: number, length: number) => q.hang({ kind: 'awning', length, width: q.range(3, 4.6), thick: 0.5, crushT: 4, hp: 0.06, variant: q.int(5) }, u, v, turn, q.range(5, 5.6));
    for (let u = -86; u < -30; u += q.range(5.4, 8)) if (q.chance(0.86)) cloth(u, 2, PI / 2 + q.range(-0.08, 0.08), 10.6);
    for (let u = 42; u < 72; u += q.range(6, 9)) if (q.chance(0.8)) cloth(u, -2.5, PI / 2 + q.range(-0.08, 0.08), 10.4);
    for (let v = -48; v < -26; v += q.range(6, 8)) cloth(-5, v, q.range(-0.08, 0.08), 9.6);
  }
  private breaches(q: Stage) {
    for (const [u, v, r] of [[92, -101, 0.1], [112, -100, 0.1], [144, -82, 1.5], [143, -58, 1.5], [-88, 104, 0.1], [-110, 103, 0.1], [-143, 84, 1.5], [-144, 60, 1.5]] as const) { q.put('spoil', u, v, r, { force: true }); q.put('spoil', u + q.range(-3, 3), v + (Math.abs(v) > 95 ? -Math.sign(v) * 6 : 5), q.range(0, 6), { force: true }); }
  }
}
