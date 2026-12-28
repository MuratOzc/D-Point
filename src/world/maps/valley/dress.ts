import { alongX, lerp, local, ranked, smooth, type Pt } from '../../terrain/grid.ts';
import { Rng } from '../../../core/math.ts';
import { hash2 } from '../../terrain/noise.ts';
import { PLANTS, type PlantKind } from '../../props/plants.ts';
import type { Road } from '../../design/plan.ts';
import type { Scatter } from '../../design/scatter.ts';
import type { Growth } from './cover.ts';
import type { Layout } from './layout.ts';
import { Placer } from './placer.ts';
import { Sites } from './sites.ts';
import { Town } from './town.ts';

export const TREES = 9400, BUSHES = 1500;
/** The town draws its own numbers, so a change in it leaves the countryside as it is. */
const SEEDS = { sites: 4177081814, streets: 3358513387, land: 3963046627, fields: 982885984 };
const HALF = Math.PI / 2, TREE_KINDS = (Object.keys(PLANTS) as PlantKind[]).filter((k) => PLANTS[k].shape === 'tree');

export class Dresser {
  private readonly s: Scatter;
  private readonly L: Layout;
  private readonly G: Growth;
  private readonly p: Placer;
  private readonly town: Town;
  private readonly sites: Sites;
  constructor(s: Scatter, L: Layout, G: Growth) {
    this.s = s;
    this.L = L;
    this.G = G;
    this.p = new Placer(s, L, 103);
    this.town = new Town(new Placer(s, L));
    this.sites = new Sites(this.p);
  }
  /** Buildings go first: they reshape the ground everything else stands on. */
  build() {
    const { s } = this;
    this.town.build();
    s.rng = new Rng(SEEDS.sites);
    this.sites.build();
    s.rng = new Rng(SEEDS.streets);
    this.town.dress();
    s.rng = new Rng(SEEDS.land);
    this.sites.front();
  }
  dress() {
    this.power();
    this.poles();
    this.avenues();
    this.lanes();
    this.scenes();
    this.s.rng = new Rng(SEEDS.fields);
    this.verges();
    this.boundaries();
    this.riverside();
    this.fields();
    this.rocks();
    this.trees();
    this.undergrowth();
  }
  private power() {
    const { s, L } = this, P = L.power.pts, max = L.power.length;
    const at = (d: number): Pt & { yaw: number } => {
      for (let i = 1; i < P.length; i++) {
        const a = P[i - 1], b = P[i], l = Math.hypot(b.x - a.x, b.z - a.z);
        if (d <= l || i === P.length - 1) return { x: a.x + ((b.x - a.x) * d) / l, z: a.z + ((b.z - a.z) * d) / l, yaw: Math.atan2(b.x - a.x, b.z - a.z) };
        d -= l;
      }
      throw new Error('empty line');
    };
    for (let d = 6; d < max;) {
      let step = 150;
      for (const k of [0, -7, 7, -14, 14, -21, -28]) {
        const q = at(Math.min(max, d + k));
        if (!s.thing('pylon', q.x, q.z, q.yaw, { gap: 3, margin: 1.5, shore: 10 })) continue;
        step += k;
        break;
      }
      d += step;
    }
  }
  private poles() {
    const { s, L } = this;
    for (const [r, side] of [...L.spine.map((q) => [q, 1] as const), ...L.cross.map((q) => [q, -1] as const), [L.east, 1] as const]) {
      s.beside(r, { off: 2.6, gap: 42, sides: [side], put: (x, z, yaw) => {
        if (s.t.edge(x, z) < 1.5 || s.taken(x, z) || !s.dry(x, z, 6)) return false;
        s.add({ kind: 'pole', x, z, yaw: yaw + HALF, half: [0.16, 4, 0.16], crushT: 6, hp: 0.4 });
        s.mark(x, z, 0, 0.5, 0.5);
        return true;
      } });
    }
  }
  private avenue(r: Road, kind: PlantKind, gap: number, from: number, to: number, skip = 0.12, off = 3.6) {
    const { s, p } = this, rng = s.rng;
    s.beside(r, { off, gap, from, to, put: (x, z) => { if (!rng.chance(skip)) p.tree(kind, x + rng.range(-0.4, 0.4), z + rng.range(-0.4, 0.4), rng.range(0.85, 1.12)); } });
  }
  private avenues() {
    const { L } = this;
    for (const r of L.spine) { this.avenue(r, 'poplar', 9.5, 0.3, 0.56); this.avenue(r, 'linden', 12, 0.74, 0.97); }
    for (const [k, r] of L.cross.entries()) { this.avenue(r, 'linden', 13, k ? 0.02 : 0.62, k ? 0.34 : 0.98); this.avenue(r, k ? 'poplar' : 'willow', 12, k ? 0.52 : 0.08, k ? 0.8 : 0.4, 0.3); }
    for (const [from, to, kind] of [[0.12, 0.2, 'birch'], [0.25, 0.36, 'poplar'], [0.42, 0.48, 'linden'], [0.52, 0.58, 'linden'], [0.64, 0.75, 'poplar'], [0.8, 0.88, 'birch']] as const) this.avenue(L.east, kind, 12, from, to);
    for (const [from, to, kind] of [[0.1, 0.2, 'oak'], [0.3, 0.4, 'poplar'], [0.6, 0.7, 'poplar'], [0.8, 0.9, 'oak']] as const) this.avenue(L.west, kind, 13, from, to);
  }
  private lanes() {
    const { s, p } = this, rng = s.rng;
    for (const r of s.plan.roads) {
      if (!r.sink || r.pts.length < 40) continue;
      const n = r.pts.length;
      for (let i = 2; i < n - 2; i++) {
        const a = r.pts[i - 1], b = r.pts[i], cut = r.sink(i / n);
        if (Math.abs(cut) < 0.5) continue;
        const yaw = alongX(b.x - a.x, b.z - a.z);
        for (const side of [1, -1]) {
          const q = local((a.x + b.x) / 2, (a.z + b.z) / 2, yaw, 0, side * (r.width / 2 + 2.2 + cut * 0.9));
          if (rng.chance(0.13)) p.tree(rng.pick(['oak', 'birch', 'linden', 'apple'] as const), q.x, q.z, rng.range(0.8, 1.1), 1.6);
          else if (!rng.chance(0.14) && s.claim(q.x, q.z, yaw, 1.7, 0.6, { gap: 1.2, margin: 0 })) { const h = rng.range(0.9, 1.5); s.plant('hedge', q.x, q.z, { yaw, half: [2.3, h, rng.range(0.8, 1.15)], scale: h / 1.05 }); }
        }
      }
    }
  }
  private scenes(): void {
    const { s, p } = this, rng = s.rng, deck: ((x: number, z: number, yaw: number) => boolean)[] = [
      (x, z, yaw) => { const f = s.frame(x, z, yaw); if (!f.thing('shrine', 0, 0, HALF, { variant: 0 })) return false; f.thing('bench', 2.6, 0.4); this.tuft(f.at(-3.4, 0.5), 'linden', 1.05); return true; },
      (x, z, yaw) => { const f = s.frame(x, z, yaw); if (!f.thing('woodpile', 0, 0)) return false; f.thing('woodpile', 4, 0.4); for (const v of [2.6, 3.7, 4.8]) this.log(f.at(rng.range(-1, 2), v), yaw); return true; },
      (x, z, yaw) => s.thing('cart', x, z, yaw + rng.range(-0.4, 0.4), { variant: 2 }) !== null,
      (x, z, yaw) => { const f = s.frame(x, z, yaw); if (!f.thing('hulk', 0, 1.5, rng.range(-0.6, 0.6))) return false; f.thing('barrel', 4.4, 1); this.tuft(f.at(-5, 3.5), 'deadtree', 1); return true; },
      (x, z, yaw) => { const f = s.frame(x, z, yaw); if (!f.thing('sandbags', 0, 0, HALF, { variant: 1 })) return false; f.thing('sandbags', 1.9, 1.9, 0); f.thing('sandbags', 1.9, -1.4, 0); f.thing('barrel', 1.8, 0.4); p.hedgehog(f.at(-3, 1.5).x, f.at(-3, 1.5).z); return true; },
      (x, z, yaw) => { let n = 0; for (let k = 0; k < 6; k++) { const q = local(x, z, yaw, rng.range(-6, 6), rng.range(0, 5)), r = rng.range(0.6, 1.9); if (s.claim(q.x, q.z, 0, r, r, { gap: 1.4 })) { p.rock(q.x, q.z, r); n++; } } return n > 0; },
      (x, z, yaw) => s.thing('lorry', x, z, yaw + rng.range(-0.35, 0.35), { variant: 2 }) !== null,
      (x, z, yaw) => { const f = s.frame(x, z, yaw); if (!f.thing('haystack', 0, 2.6)) return false; f.thing('haystack', 5.6, 3); f.thing('cart', -5, 2, 0.3, { variant: 1 }); return true; },
      (x, z, yaw) => { const f = s.frame(x, z, yaw); if (!f.thing('fieldgun', 0, 2, rng.range(-0.8, 0.8))) return false; for (const u of [-2.6, 2.6]) f.thing('sandbags', u, 0.2, 0); p.crate(f.at(3.5, 3).x, f.at(3.5, 3).z); return true; },
      (x, z, yaw) => { let n = 0; for (let k = 0; k < 5; k++) if (this.tuft(local(x, z, yaw, k * 5.4 - 11, rng.range(0.5, 4)), 'apple', rng.range(0.85, 1.2))) n++; return n > 1; },
      (x, z, yaw) => { const f = s.frame(x, z, yaw); if (!f.thing('trough', 0, 0.5)) return false; f.thing('well', 3.6, 1.6); this.tuft(f.at(-4, 2), 'willow', 0.95); return true; },
      (x, z, yaw) => s.thing('spoil', x, z, yaw, { variant: rng.int(3), scale: rng.range(0.7, 1) }) !== null,
      (x, z, yaw) => { const q = local(x, z, yaw, 0, 1); if (!this.log(q, yaw + rng.range(-0.3, 0.3))) return false; for (let k = 0; k < 3; k++) { const t = local(x, z, yaw, rng.range(-7, 7), rng.range(3, 7)); if (s.claim(t.x, t.z, 0, 0.6, 0.6)) s.plant('stump', t.x, t.z); } return true; },
      (x, z, yaw) => { const f = s.frame(x, z, yaw); if (!f.thing('car', 0, 0.6, rng.range(-0.5, 0.5), { variant: 4 + rng.int(2) })) return false; f.thing('barrel', 3.2, 1); return true; },
    ];
    const order = deck.map((_, k) => k);
    let next = 0;
    for (const r of s.plan.roads) {
      if (r.kind === 'street' || r.kind === 'rail') continue;
      s.beside(r, { off: 3.6, gap: 62, put: (x, z, yaw, side) => {
        if (rng.chance(0.06) || Math.abs(x) > 1840 || Math.abs(z) > 1860 || s.t.slope(x, z) > 0.32) return true;
        if (next % order.length === 0) for (let i = order.length - 1; i > 0; i--) { const j = rng.int(i + 1), t = order[i]; order[i] = order[j]; order[j] = t; }
        return deck[order[next++ % order.length]](x, z, side > 0 ? yaw : yaw + Math.PI);
      } });
      const n = r.pts.length;
      if (n > 60) for (const [i, back] of [[7, 5], [n - 7, n - 5]] as const) {
        const a = r.pts[i], b = r.pts[back], yaw = alongX(b.x - a.x, b.z - a.z), q = local(a.x, a.z, yaw, 0, r.width / 2 + 1.5);
        s.thing('sign', q.x, q.z, yaw + HALF, { gap: 0.6, variant: 0 });
        const m = local(a.x, a.z, yaw, 0, -r.width / 2 - 1.2);
        if (r.kind === 'main') s.thing('shrine', m.x, m.z, yaw, { gap: 0.5, variant: 1, scale: 0.7 });
      }
    }
  }
  private verges() {
    const { s, p } = this, rng = s.rng;
    for (const [i, r] of s.plan.roads.entries()) {
      if (r.kind === 'street' || r.kind === 'rail') continue;
      let k = i * 7;
      s.beside(r, { off: 4.4, gap: 7, put: (x, z, yaw, side) => {
        const wave = Math.sin(k++ / 9 + side) + Math.sin(k / 23 + i);
        if (wave < 0.5 || rng.chance(0.4) || s.plan.clearance(x, z) < 1 || Math.abs(x) > 1840 || Math.abs(z) > 1900) return true;
        const q = local(x, z, yaw, rng.range(-2, 2), side * rng.range(0, 5));
        if (rng.chance(0.45)) p.tree(wave > 1.2 ? 'birch' : rng.pick(['oak', 'apple', 'linden', 'pine'] as const), q.x, q.z, rng.range(0.75, 1.15));
        else if (s.claim(q.x, q.z, 0, 1, 1, { gap: 1.6 })) s.plant('bush', q.x, q.z, { scale: rng.range(0.7, 1.4) });
        return true;
      } });
    }
  }
  private tuft(q: Pt, kind: PlantKind, scale: number) { return this.p.tree(kind, q.x, q.z, scale, 2) !== null; }
  private log(q: Pt, yaw: number) {
    if (!this.s.claim(q.x, q.z, yaw, 3, 0.4, { gap: 1, margin: 0 })) return false;
    this.s.plant('log', q.x, q.z, { yaw });
    return true;
  }
  private boundaries(): void {
    const { s, p } = this, rng = s.rng, F = this.G.fields, made = [0, 0, 0], cap = [2700, 640, 460], kinds = ['hedge', 'fence', 'wall'] as const, keep = [0.93, 0.92, 0.84];
    const segs: { a: Pt; b: Pt; type: 0 | 1 | 2; r: number }[] = [];
    const push = (a: Pt, b: Pt, key: number, r: number) => {
      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
      if (key > 0.8 || Math.abs(mx) > 1620 || Math.abs(mz) > 1850 || this.G.farmed(mx, mz, s.t.slope(mx, mz), s.g.woodAt(mx, mz)) < 0.5) return;
      segs.push({ a, b, type: key < 0.46 ? 0 : key < 0.66 ? 1 : 2, r: r + 1.1 * smooth(350, 1500, Math.hypot(mx, mz)) });
    };
    for (let row = -14; row < 14; row++) {
      const v = row * F.rowH, w = F.colW(row), off = F.colOff(row);
      for (let u = -2400; u < 2400; u += 60) push(F.toWorld(u, v), F.toWorld(u + 60, v), F.hash(row, Math.floor(u / 240), 7), F.hash(row, Math.floor(u / 240), 8));
      for (let col = -18; col < 18; col++) {
        const u = col * w - off, key = F.hash(row, col, 9), r = F.hash(row, col, 10);
        for (let k = 0; k < 3; k++) push(F.toWorld(u, v + (k * F.rowH) / 3), F.toWorld(u, v + ((k + 1) * F.rowH) / 3), key, r);
        if (F.hash(row, col, 3) < 0.5) for (let k = 0; k < 3; k++) {
          const split = F.hash(row, col, 11) < 0.5, half = split ? w : F.rowH, a = (k * half) / 3, b = ((k + 1) * half) / 3;
          push(split ? F.toWorld(u + a, v + F.rowH * 0.46) : F.toWorld(u + w * 0.54, v + a), split ? F.toWorld(u + b, v + F.rowH * 0.46) : F.toWorld(u + w * 0.54, v + b), F.hash(row, col, 12) * 0.7, F.hash(row, col, 13));
        }
      }
    }
    segs.sort((a, b) => a.r - b.r);
    for (const q of segs) {
      if (made[q.type]! >= cap[q.type]!) continue;
      const yaw = alongX(q.b.x - q.a.x, q.b.z - q.a.z), at = (t: number): Pt => ({ x: lerp(q.a.x, q.b.x, t), z: lerp(q.a.z, q.b.z, t) });
      if (rng.chance(0.34)) { const g = at(rng.range(0.2, 0.8)); s.thing('gate', g.x, g.z, yaw, { margin: 0.6 }); }
      if (q.type === 0) for (let k = 0; k < 3; k++) if (rng.chance(0.42)) { const t = at(rng.next()); p.tree(rng.pick(['oak', 'oak', 'birch', 'linden', 'apple', 'poplar'] as const), t.x, t.z, rng.range(0.8, 1.25)); }
      made[q.type] += p.line([q.a, q.b], kinds[q.type], keep[q.type]);
    }
  }
  private riverside() {
    const { s, L, p } = this, rng = s.rng;
    for (let z0 = -2140; z0 < 2140; z0 += 6.5) {
      for (const e of [1, -1]) {
        const z = z0 + rng.range(-3, 3), x = L.river.x(z) + e * (L.river.half(z) + rng.range(11, 25));
        if (Math.abs(z) < 34 || L.fords.some((f) => Math.abs(f.z - z) < 26) || s.plan.spans.some((b) => Math.abs(b.z - z) < 26)) continue;
        if (rng.chance(0.03) && Math.abs(z) < 1800) { s.thing('boat', L.river.x(z) + e * (L.river.half(z) + 9), z, HALF + rng.range(-0.6, 0.6), { shore: 3 }); continue; }
        if (rng.chance(0.5)) continue;
        const k = rng.next() + 0.35 * Math.sin(z / 95 + e);
        p.tree(k < 0.55 ? 'willow' : k < 0.8 ? 'poplar' : 'birch', x, z, rng.range(0.75, 1.2));
      }
    }
  }
  private fields() {
    const { s, p } = this, rng = s.rng, F = this.G.fields;
    let hay = 110, work = 46;
    for (let k = 0; k < 9000 && hay + work > 0; k++) {
      const x = rng.range(-1450, 1450), z = rng.range(-1700, 1700), f = F.at(x, z), yaw = -F.angle + (rng.chance(0.5) ? Math.PI : 0) + rng.range(-0.15, 0.15);
      if (f.edge < 14 || this.G.farmed(x, z, s.t.slope(x, z), s.g.woodAt(x, z)) < 0.8) continue;
      if (f.kind === 3 && f.id > 0.3 && f.id < 0.48 && hay > 0) { if (p.hay(x, z, rng.range(0, 6.28), 1, 4)) hay--; }
      else if (work > 0 && f.kind !== 3) {
        const kind = f.kind === 2 ? rng.pick(['tractor', 'implement', 'implement'] as const) : rng.pick(['haystack', 'haystack', 'trough', 'cart'] as const), q = local(x, z, yaw, -3.4, 0);
        if (!s.thing(kind, x, z, yaw, { gap: 4 })) continue;
        if (kind === 'tractor') s.thing('implement', q.x, q.z, yaw, { variant: rng.int(2) });
        work--;
      }
    }
  }
  private rocks() {
    const { s, p } = this, rng = s.rng, shore = (x: number, z: number) => this.L.river.dist(x, z) - this.L.river.half(z);
    let made = 0;
    for (let k = 0; k < 60000 && made < 620; k++) {
      const x = rng.range(-2080, 2080), z = rng.range(-2080, 2080), d = shore(x, z), slope = s.t.slope(x, z);
      const chance = smooth(0.2, 0.6, slope) * 0.5 + (d > 12 && d < 20 ? 0.05 : 0) + 0.0025;
      if (rng.next() > chance || !s.dry(x, z, 10) || s.plan.clearance(x, z) < 0.9 || s.t.edge(x, z) < 2.6 || s.taken(x, z)) continue;
      for (let n = slope > 0.34 ? 2 + rng.int(5) : 1; n > 0; n--) {
        const q = 0.5 + rng.next() ** 3 * 2.2, px = x + (n > 1 ? rng.range(-6, 6) : 0), pz = z + (n > 1 ? rng.range(-6, 6) : 0);
        if (s.t.edge(px, pz) < q + 1.4 || s.taken(px, pz)) continue;
        p.rock(px, pz, q);
        made++;
      }
    }
  }
  private species(x: number, z: number, r: number): PlantKind {
    const y = this.s.t.at(x, z), mix = 0.5 + 0.5 * Math.sin(x / 210 + 2 * Math.sin(z / 260)) + 0.25 * smooth(20, 55, y), stand = Math.sin(x / 130 + 1.3 * Math.sin(z / 170 + 2));
    if (mix > 0.72) return r < 0.62 ? 'spruce' : r < 0.86 ? 'pine' : r < 0.95 ? 'birch' : 'deadtree';
    if (stand > 0.62) return r < 0.82 ? 'birch' : r < 0.92 ? 'spruce' : 'oak';
    if (stand < -0.7) return r < 0.7 ? 'pine' : r < 0.9 ? 'oak' : 'birch';
    return r < 0.52 ? 'oak' : r < 0.74 ? 'birch' : r < 0.86 ? 'linden' : r < 0.96 ? 'spruce' : 'deadtree';
  }
  private trees() {
    const { s, p } = this, rng = s.rng, seed = s.plan.seed, half = s.t.g.half, cand: { x: number; z: number; k: number; f: number }[] = [], step = 6.4, n = Math.floor((2 * half - 40) / step);
    for (let k = 0; k < 620; k++) {
      const x = rng.range(-1700, 1700), z = rng.range(-1850, 1850), q = this.G.fields.at(x, z);
      if ((q.edge > 4 && rng.next() > 0.035) || s.g.woodAt(x, z) > 0.1 || s.plan.clearance(x, z) < 1.05) continue;
      p.tree(rng.chance(0.75) ? 'oak' : 'linden', x, z, rng.range(0.9, 1.35), 3, 14);
    }
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = 20 - half + (i + 0.12 + 0.76 * hash2(i, j, seed)) * step, z = 20 - half + (j + 0.12 + 0.76 * hash2(i, j, seed + 1)) * step, f = s.g.woodAt(x, z);
        if (f < 0.05) continue;
        const e = Math.max(Math.abs(x), Math.abs(z));
        if (e > s.plan.size.ground + 50) continue;
        cand.push({ x, z, f, k: hash2(i, j, seed + 2) / Math.max(f * (f < 0.75 ? 1.6 : 1) * (1 - 0.9 * smooth(1250, 1700, e)) * (1 + 2 * (1 - smooth(650, 1250, Math.hypot(x, z)))), 1e-3) });
      }
    }
    let left = TREES - s.count(...TREE_KINDS);
    for (const c of ranked(cand)) {
      if (left <= 0) break;
      if (s.t.slope(c.x, c.z) > 0.72) continue;
      const qx = Math.round(c.x * 8), qz = Math.round(c.z * 8);
      if (p.tree(this.species(c.x, c.z, hash2(qx, qz, 3)), c.x, c.z, lerp(0.7, 1.28, hash2(qz, qx, 5)) * (c.f < 0.6 ? 0.88 : 1.05), 2.4, 12)) left--;
    }
  }
  private undergrowth() {
    const { s } = this, rng = s.rng;
    let left = BUSHES - s.count('bush'), dead = 320;
    for (let k = 0; k < 90000 && left > 0; k++) {
      const x = rng.range(-1950, 1950), z = rng.range(-2000, 2000), f = s.g.woodAt(x, z), d = this.L.river.dist(x, z) - this.L.river.half(z);
      const chance = smooth(0.08, 0.3, f) * (1 - smooth(0.6, 0.95, f)) * 0.8 + (d > 10 && d < 26 ? 0.4 : 0) + 0.012;
      if (dead > 0 && f > 0.4 && rng.chance(0.06) && s.plan.clearance(x, z) > 1) {
        const yaw = rng.range(0, 6.28);
        if (rng.chance(0.45) ? this.log({ x, z }, yaw) : s.claim(x, z, 0, 0.7, 0.7, { gap: 1.5 }) && s.plant('stump', x, z)) dead--;
        continue;
      }
      if (rng.next() > chance || s.plan.clearance(x, z) < 1 || !s.dry(x, z, 9) || s.t.edge(x, z) < 2 || s.taken(x, z)) continue;
      s.plant('bush', x, z, { scale: rng.range(0.6, 1.35) });
      s.mark(x, z, 0, 1, 1);
      left--;
    }
  }
}
