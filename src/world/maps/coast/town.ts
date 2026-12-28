import type { V3 } from '../../../core/types/ids.ts';
import type { ClutterKind } from '../../props/clutter.ts';
import type { Pt } from '../../terrain/grid.ts';
import { PAVEMENT } from '../../design/plan.ts';
import type { Claim, Scatter } from '../../design/scatter.ts';
import { SEASIDE } from '../../props/seaside.ts';
import type { BuildingShape } from '../../structures/index.ts';
import { house, landmark, skin } from './houses.ts';
import { ROWS, TOWN_Z, type Layout } from './layout.ts';

type Seaside = keyof typeof SEASIDE;
export type SetOptions = Claim & { wade?: boolean; variant?: number; scale?: number; lift?: number; y?: number };
export function set(s: Scatter, kind: Seaside, x: number, z: number, yaw: number, o: SetOptions = {}): boolean {
  const c = SEASIDE[kind], k = o.scale ?? 1, half: V3 = [c.half[0] * k, c.half[1] * k, c.half[2] * k];
  if (o.wade ? !s.free(x, z, yaw, half[0], half[2]) : !s.claim(x, z, yaw, half[0], half[2], { margin: 0.2, shore: 1, ...o })) return false;
  if (o.wade) s.mark(x, z, yaw, half[0], half[2]);
  s.add({ kind, x, z, yaw, half, crushT: c.crushT, hp: c.hp, solid: c.solid, variant: o.variant ?? s.rng.int(c.variants), scale: k, lift: o.lift, y: o.y });
  return true;
}
const BACK = 5.2;
const SQUARE = { u0: -214, u1: -141, z: 50 } as const;
const FRONT = ['albergo', 'corallo', 'torre', 'portico', 'altana', 'palazzo', 'vicolo', 'corallo', 'bottega', 'torre', 'duo', 'altana', 'portico', 'vicolo', 'loggia', 'corallo', 'casa3', 'torre'] as const;
const MIDDLE = ['trio', 'vicolo', 'nonna', 'altana', 'terrazza', 'torre', 'rovina', 'scala', 'corallo', 'casa', 'duo', 'vicolo', 'loggia', 'arco', 'torre', 'rovina2', 'casa3', 'nonna', 'tetto', 'altana', 'bottega', 'terrazza'] as const;
const HIGH = ['nonna', 'tetto', 'terrazza', 'casa', 'torre', 'scala', 'duo', 'rovina', 'arco', 'vicolo', 'loggia', 'bottega', 'nonna'] as const;
const CLIMB = ['corallo', 'vicolo', 'portico', 'torre', 'bottega', 'nonna', 'altana', 'loggia', 'terrazza', 'palazzo', 'casa'] as const;
const STEEP = ['vicolo', 'casa', 'torre', 'nonna', 'casa3', 'rovina', 'tetto'] as const;
const SMALL = ['casa', 'tetto', 'arco', 'torre', 'vicolo', 'rovina'] as const;

interface Spot { x: number; z: number; yaw: number; nx: number; nz: number; g: number; }

export class Town {
  private readonly s: Scatter;
  private readonly L: Layout;
  private readonly yards: { x: number; z: number; yaw: number; w: number }[] = [];
  private k = 0;
  constructor(s: Scatter, L: Layout) { this.s = s; this.L = L; }

  private spot(u: number, z: number, off = 0): Spot {
    const { L } = this, b = (L.bend(z + 1) - L.bend(z - 1)) / 2, g = Math.hypot(1, b), nx = 1 / g, nz = b / g;
    return { x: u - L.bend(z) + nx * off, z: z + nz * off, yaw: Math.atan2(-nx, -nz), nx, nz, g };
  }
  private put(shape: BuildingShape, x: number, z: number, yaw: number, o: Claim = {}) {
    return this.s.building(shape, x, z, yaw, { gap: 1.3, margin: 0.2, soft: 3, ...o, skin: skin(this.k++) });
  }
  build() {
    this.piazza();
    this.lanes();
    ROWS.forEach((_, i) => { this.row(i); });
    this.between();
  }
  private piazza() {
    const { s } = this, W = -Math.PI / 2;
    s.building(landmark.church(), -121, 0, W, { gap: 2, margin: 1.5, soft: 5 });
    for (const e of [1, -1]) {
      const face = e > 0 ? Math.PI : 0;
      this.put(house('portico'), -196, 58 * e, face);
      this.put(house(e > 0 ? 'albergo' : 'palazzo'), -134, 37 * e, W, { gap: 1 });
      this.put(house('bottega'), -150, 56 * e, face, { gap: 1 });
    }
  }
  private lanes() {
    const { s, L } = this, rng = s.rng;
    for (const r of L.ramps) {
      const wide = r.width > 8, list = wide ? CLIMB : STEEP, len = r.pts.reduce((a, p, i) => a + (i ? Math.hypot(p.x - r.pts[i - 1].x, p.z - r.pts[i - 1].z) : 0), 0), a = r.pts[0], b = r.pts.at(-1)!, dx = (b.x - a.x) / len, dz = (b.z - a.z) / len;
      for (const side of [1, -1]) {
        const nx = -dz * side, nz = dx * side;
        if (Math.abs(a.z) > TOWN_Z - 12 && Math.sign(nz) === Math.sign(a.z)) continue;
        for (let t = 6, k = rng.int(list.length); t < len - 6;) {
          const shape = house(list[k % list.length]), m = t + shape.half[0], off = r.width / 2 + PAVEMENT + 0.5 + shape.half[2], x = a.x + dx * m + nx * off, z = a.z + dz * m + nz * off, u = x + L.bend(z);
          if (m + shape.half[0] > len || (u > SQUARE.u0 - 6 && u < SQUARE.u1 + 40 && Math.abs(z) < SQUARE.z + 12) || !this.put(shape, x, z, Math.atan2(-nx, -nz), { gap: 1, soft: 2.4, margin: 0.1 })) { t += 1.5; if (rng.chance(0.25)) k++; continue; }
          t += 2 * shape.half[0] + (rng.chance(0.7) ? 0.3 : rng.range(3, 6));
          k++;
        }
      }
    }
  }
  private row(i: number) {
    const { s } = this, rng = s.rng, r = ROWS[i], list = i === 0 ? FRONT : i < 6 ? MIDDLE : HIGH, half = i === 0 ? 4.25 : i === 5 ? 4.5 : 3.7, end = TOWN_Z - (i > 5 ? 14 + (i - 5) * 16 : 9);
    let z = -end + rng.range(0, 6), k = rng.int(list.length);
    while (z < end - 5) {
      const shape = house(list[k % list.length]), g = this.spot(r.u, z + shape.half[0]).g, w = (2 * shape.half[0]) / g, m = z + w / 2;
      if (i === 5 && Math.abs(m) < SQUARE.z + 12) { z = Math.max(z + 3, m > 0 ? SQUARE.z + 12 : z + 3); continue; }
      const p = this.spot(r.u, m, half + PAVEMENT + 0.35 + shape.half[2]);
      if (z + w > end + 4 || !this.put(shape, p.x, p.z, p.yaw)) { z += 2.5; if (rng.chance(0.3)) k++; continue; }
      k++;
      const free = rng.next(), gap = free < 0.66 ? 0.3 : free < 0.84 ? rng.range(3.4, 5.5) : rng.range(9, 17);
      if (gap > 8) { const q = this.spot(r.u, z + w + gap / 2 / g, half + PAVEMENT + 1.2); this.yards.push({ x: q.x, z: q.z, yaw: q.yaw, w: gap }); }
      z += w + gap / g;
    }
  }
  private between() {
    const { s, L } = this, rng = s.rng, steps = L.risers.filter((r) => r.town);
    for (let i = 1; i < steps.length; i++) {
      const a = steps[i - 1], b = steps[i], wide = b.u - a.u;
      if (wide < 12 || (wide > 20 && a.u !== -261)) continue;
      const outer = a.u > 0 ? 170 : 226;
      for (const u of wide > 20 ? [a.u + 9, b.u - 9] : [(a.u + b.u) / 2 + 0.6]) for (let z = -outer + rng.range(0, 14); z < outer;) {
        const shape = house(rng.pick(SMALL)), p = this.spot(u, z + shape.half[0]);
        if (Math.abs(p.z) < SQUARE.z && a.u > -220 && a.u < -100) { z += 6; continue; }
        z += rng.chance(0.22) && this.put(shape, p.x, p.z, p.yaw, { gap: 2.2, soft: 0, margin: 0.5 }) ? 2 * shape.half[0] + rng.range(0.4, 18) : rng.range(5, 12);
      }
    }
  }
  dress() {
    this.walls();
    this.square();
    this.gardens();
    this.streets();
  }
  private walls() {
    const { s, L } = this, rng = s.rng, len = 2 * SEASIDE.terrace.half[0];
    for (const r of L.risers) {
      const end = r.town ? TOWN_Z + 12 : 690;
      for (let z = -end; z < end;) {
        const at = (q: number) => (r.town ? r.u - L.bend(q) : L.xOf(r.u, q)), b = (at(z + 1) - at(z - 1)) / -2, g = Math.hypot(1, b), m = z + len / 2 / g, x = at(m), nx = 1 / g, nz = b / g;
        z += len / g;
        if (r.town ? L.town(x, m) < 0.75 : L.terraced(x, m) < 0.62 || L.town(x, m) > 0.02 || L.ramped(m, r.index) > 0.05) continue;
        const px = x - nx * 0.7, pz = m - nz * 0.7, yaw = Math.atan2(-nx, -nz);
        let low = Infinity, high = -Infinity;
        for (const e of [-3.4, 0, 3.4]) {
          low = Math.min(low, s.t.height(px - nx * 1 - nz * e, pz - nz * 1 + nx * e));
          high = Math.max(high, s.t.height(px + nx * BACK - nz * e, pz + nz * BACK + nx * e));
        }
        if (high - low < 1.2 || high - low > 4.6 || !s.free(px, pz, yaw, len / 2 - 0.3, 0.35, r.town ? 0.6 : 1.4)) continue;
        const top = r.town ? high + 0.75 : high + rng.range(0.1, 0.4), c = SEASIDE.terrace;
        if (!r.town && rng.chance(0.06)) continue;
        const wall = s.add({ kind: 'terrace', x: px, z: pz, yaw, half: [len / 2 + 0.05, (top - low + 0.35) / 2, r.town ? 0.34 : c.half[2]], crushT: r.town ? 60 : c.crushT, hp: c.hp, variant: (r.town ? 2 : 0) + rng.int(2), y: low - 0.35 });
        s.ledges.add(wall, BACK, top - (r.town ? 0.6 : 0.1), low);
        s.mark(px, pz, yaw, len / 2 - 0.3, 0.6);
      }
    }
  }
  private clutter(kind: ClutterKind, x: number, z: number, yaw: number, variant?: number, gap = 0.3) { return this.s.thing(kind, x, z, yaw, { gap, variant, margin: 0.2 }) !== null; }
  private square() {
    const { s } = this, rng = s.rng, N = Math.PI / 2;
    this.clutter('well', -182, 0, 0, 0, 2);
    for (const e of [1, -1]) {
      for (const [x, z, k] of [[-188, 22, 0], [-188, 27, 1], [-181, 34, 2], [-188, 39, 0], [-196, 31, 1], [-203, 38, 2]] as const) if (rng.chance(0.85)) this.clutter('stall', x + rng.range(-0.8, 0.8), z * e + rng.range(-0.6, 0.6), rng.chance(0.5) ? 0 : N, k);
      for (const z of [12, 24, 36]) this.clutter('bench', -210.5, z * e, N, 0);
      for (const [x, z] of [[-206, 14], [-206, 30], [-206, 45], [-150, 17], [-150, 46]] as const) this.tree('palm', x, z * e, rng.range(0.85, 1.1), 0.4);
      for (const [x, z] of [[-176, 13], [-176, 47], [-154, 13]] as const) this.clutter('lamp', x, z * e, 0, 0);
      this.clutter('sandbags', -190, 9.5 * e, N, 0);
      this.clutter('sandbags', -186.4, 11.4 * e, 0, 1);
      this.clutter('car', -203, 20 * e, rng.range(0, 3), rng.int(6));
      this.clutter('barricade', -166, 47 * e, 0, e > 0 ? 0 : 1, -20);
      this.clutter('cart', -159, 30 * e, rng.range(0, 3), 1);
    }
    this.clutter('fieldgun', -197, -8, -N, 0);
    this.clutter('hulk', -157, 14, 0.7, 2, 0);
    for (let k = 0; k < 34; k++) this.crate(-178 + rng.gauss() * 16, rng.gauss() * 22, rng.range(0.4, 0.75));
  }
  private crate(x: number, z: number, q: number, gap = 0.4) {
    const { s } = this, yaw = s.rng.range(0, 3);
    if (s.claim(x, z, yaw, q, q, { gap, margin: 0.3 })) s.add({ kind: 'crate', x, z, yaw, half: [q, q, q], crushT: 4, hp: 0.45, variant: s.rng.int(4) });
  }
  private tree(kind: 'palm' | 'cypress' | 'apple' | 'olive' | 'stonepine', x: number, z: number, scale: number, gap = 1.2) {
    const { s } = this, h = (a: number, b: number) => s.t.height(x + a, z + b);
    if (!s.free(x, z, 0, 0.7, 0.7, gap) || Math.hypot(h(1, 0) - h(-1, 0), h(0, 1) - h(0, -1)) > 1) return false;
    s.plant(kind, x, z, { scale });
    s.mark(x, z, 0, 0.7, 0.7);
    return true;
  }
  private gardens() {
    const { s, L } = this, rng = s.rng;
    for (const y of this.yards) {
      const along = (e: number, out: number): Pt => ({ x: y.x + Math.cos(y.yaw) * e - Math.sin(y.yaw) * out, z: y.z - Math.sin(y.yaw) * e - Math.cos(y.yaw) * out }), n = Math.floor((y.w - 3.4) / 3.2);
      for (let k = 0; k < n; k++) {
        const p = along((k - (n - 1) / 2) * 3.2 - 1.2, 0);
        if (s.claim(p.x, p.z, y.yaw, 1.5, 0.2, { gap: 1.6, margin: 0 })) s.add({ kind: 'wall', x: p.x, z: p.z, yaw: y.yaw, half: [1.6, 0.75, 0.2], crushT: 25, hp: 0.9, variant: 2 });
      }
      for (let k = 0; k < y.w / 2.6; k++) { const p = along(rng.range(-0.42, 0.42) * y.w, rng.range(3, 15)); this.tree(rng.chance(0.62) ? 'apple' : rng.chance(0.5) ? 'cypress' : 'palm', p.x, p.z, rng.range(0.65, 1)); }
      const c = along(rng.range(-0.3, 0.3) * y.w, 6);
      this.clutter(rng.pick(['well', 'cart', 'woodpile', 'bench', 'trough'] as const), c.x, c.z, y.yaw + rng.range(-0.3, 0.3));
    }
    for (let k = 0; k < 4200; k++) {
      const u = rng.range(ROWS[0].u + 14, 104), z = rng.range(-TOWN_Z - 4, TOWN_Z + 4), x = u - L.bend(z);
      if ((u > SQUARE.u0 && u < SQUARE.u1 && Math.abs(z) < SQUARE.z) || L.town(x, z) < 0.9 || s.t.edge(x, z) < 1.4 || s.taken(x, z)) continue;
      const q = rng.next();
      if (q < 0.17) this.tree('apple', x, z, rng.range(0.6, 1));
      else if (q < 0.24) this.tree('cypress', x, z, rng.range(0.5, 0.95));
      else if (q < 0.27) this.tree('palm', x, z, rng.range(0.7, 1.05));
      else if (q < 0.33) this.tree('olive', x, z, rng.range(0.7, 1));
      else if (q < 0.42) { s.plant(rng.chance(0.4) ? 'agave' : 'scrub', x, z, { scale: rng.range(0.7, 1.2) }); s.mark(x, z, 0, 0.6, 0.6); }
      else if (q < 0.45) this.crate(x, z, rng.range(0.35, 0.6));
      else if (q < 0.468) this.clutter(rng.pick(['barrel', 'woodpile', 'bench', 'trough'] as const), x, z, rng.range(0, 6));
    }
  }
  private streets() {
    const { s, L } = this, rng = s.rng;
    [L.roads.front, ...L.rows].forEach((r, i) => {
      s.beside(r, { off: 0.9, gap: i === 0 ? 24 : 33, sides: i === 0 ? [-1] : [i % 2 ? 1 : -1], put: (x, z, yaw, side) => {
        if (s.taken(x, z) || s.t.edge(x, z) < 0.5) return false;
        s.add({ kind: 'lamp', x, z, yaw: yaw + (side * Math.PI) / 2, half: [0.14, 2.5, 0.14], crushT: 7, hp: 0.3, solid: false, variant: 0 });
        s.mark(x, z, 0, 0.4, 0.4);
      } });
      s.beside(r, { off: -1.3, gap: 46, sides: [i % 2 ? -1 : 1], put: (x, z, yaw) => {
        if (rng.chance(0.42)) return;
        const kind = rng.pick(['car', 'cart', 'car', 'lorry', 'barrel'] as const);
        this.clutter(kind, x, z, yaw + rng.range(-0.12, 0.12) + (rng.chance(0.5) ? Math.PI : 0), undefined, -9);
      } });
      s.beside(r, { off: 1.1, gap: 27, put: (x, z, yaw) => { if (rng.chance(0.4)) this.clutter(rng.pick(['bench', 'barrel', 'barrel', 'trough', 'stall'] as const), x, z, yaw, undefined, 0.4); else if (rng.chance(0.3)) this.crate(x, z, rng.range(0.35, 0.55)); } });
    });
    for (const e of [1, -1]) for (const i of [0, 5]) {
      const u = ROWS[i].u, p = this.spot(u, (TOWN_Z + 6) * e);
      for (const [a, b] of [[-3.4, 0], [3.2, 2.4 * e]] as const) this.clutter('sandbags', p.x + a, p.z + b, 0, 1, -9);
      for (const a of [-7.5, 7.5]) s.put({ kind: 'hedgehog', x: p.x + a, z: p.z + 4 * e, yaw: rng.range(0, 3), half: [0.85, 0.7, 0.85], crushT: 50, hp: 4, variant: rng.int(2) }, { gap: 0.4, margin: 0.2 });
    }
  }
}
