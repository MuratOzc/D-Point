import { Rng } from '../../../core/math.ts';
import { alongX, local, type Pt } from '../../terrain/grid.ts';
import type { ClutterKind } from '../../props/clutter.ts';
import type { Road } from '../../design/plan.ts';
import type { Frame, Scatter } from '../../design/scatter.ts';
import { URBAN, type UrbanKind } from '../../props/urban.ts';
import type { Town } from './build.ts';
import type { Plots } from './plots.ts';
import { inPark } from './cover.ts';
import { H } from './houses.ts';
import { COPING, PARK, SQUARE, STATION, WORKS, type Layout } from './layout.ts';

const ANYWHERE = -20, TURN = Math.PI * 2;

export class Dresser {
  private readonly s: Scatter;
  private readonly L: Layout;
  private readonly town: Town;
  private readonly plots: Plots;
  private readonly rng = new Rng(815);
  constructor(s: Scatter, L: Layout, town: Town, plots: Plots) { this.s = s; this.L = L; this.town = town; this.plots = plots; }
  run() {
    this.lots();
    this.squares();
    this.traffic();
    this.rail();
    this.works();
    this.canal();
    this.streets();
    this.park();
    this.plots.dress();
    this.yards();
    this.spawns();
  }
  private thing(kind: ClutterKind, x: number, z: number, yaw?: number, variant?: number, gap = ANYWHERE, margin = 0.25) { return this.s.thing(kind, x, z, yaw, { variant, gap, margin }); }
  private urban(kind: UrbanKind, x: number, z: number, yaw: number, o: { variant?: number; gap?: number; margin?: number; shore?: number; y?: number; scale?: number } = {}) {
    const c = URBAN[kind], k = o.scale ?? 1;
    return this.s.put({ kind, x, z, yaw, half: [c.half[0] * k, c.half[1] * k, c.half[2] * k], crushT: c.crushT, hp: c.hp, solid: c.solid, variant: o.variant ?? this.rng.int(c.variants), scale: k, y: o.y }, { gap: o.gap ?? ANYWHERE, margin: o.margin ?? 0.2, shore: o.shore ?? 1 });
  }
  private wall(x: number, z: number, yaw: number, high: boolean, brick: boolean) {
    const v = high ? (brick ? 3 + this.rng.int(3) : this.rng.int(3)) : (brick ? 3 + this.rng.int(2) : this.rng.int(3));
    return !!this.urban(high ? 'shard' : 'stubwall', x, z, yaw, { variant: v, gap: 2.6, margin: 0 });
  }

  private lots() {
    const { rng } = this;
    this.town.gaps.forEach((g, i) => {
      const brick = i % 3 === 1, full = g.walls ? 1 : 0.45, n = Math.max(1, Math.floor(g.width / 6.8)), P = (u: number, v: number) => local(g.x, g.z, g.yaw, u, v);
      for (let k = 0; k < n; k++) { const p = P((k - (n - 1) / 2) * 6.7, 5.2); if (rng.chance(0.86 * full)) this.wall(p.x, p.z, g.yaw, rng.chance(g.walls ? 0.72 : 0.2), brick); }
      for (const e of [-1, 1]) if (rng.chance(0.7 * full)) { const p = P(e * (g.width / 2 - 0.5), 1.4); this.wall(p.x, p.z, g.yaw + (e * Math.PI) / 2, rng.chance(0.65), brick); }
      for (let k = 0; k < n; k++) { const p = P((k - (n - 1) / 2) * 6.7 + rng.range(-1, 1), -5.6); if (rng.chance(0.55 * full)) this.wall(p.x, p.z, g.yaw + Math.PI, rng.chance(0.4), brick); }
      if (rng.chance(0.5)) { const p = P(rng.range(-3, 3), rng.range(-2, 1.5)); this.thing('spoil', p.x, p.z, undefined, undefined, 3); }
      if (rng.chance(0.3)) { const p = P(rng.range(-4, 4), rng.range(-3, 3)); this.urban('rebar', p.x, p.z, rng.range(0, TURN), { gap: 3 }); }
    });
  }
  private at(r: Road, f: number, off: number): Pt & { yaw: number } {
    const n = r.pts.length - 1, i = Math.min(n - 1, Math.max(0, Math.floor(f * n))), a = r.pts[i], b = r.pts[i + 1], t = f * n - i, yaw = alongX(b.x - a.x, b.z - a.z), p = local(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, yaw, 0, off);
    return { ...p, yaw };
  }
  private traffic(): void {
    const { rng } = this, q = this.L.streets, trams: Pt[] = [], lorries: Pt[] = [], free = (p: Pt, d: number): boolean => trams.every((t) => Math.hypot(t.x - p.x, t.z - p.z) > d);
    for (const [r, f, off, turn, v] of [[q.alleeS, 0.2, 0, 0, 0], [q.alleeS, 0.46, 0, 0.05, 2], [q.alleeS, 0.485, 1.6, 0.5, 3], [q.alleeS, 0.83, 0, 0, 1], [q.alleeN, 0.2, 0, -0.04, 1], [q.alleeN, 0.5, 0, 0, 2], [q.alleeN, 0.53, -1.7, -0.45, 3], [q.alleeN, 0.8, 0, 0, 0], [q.bahnE, 0.42, 0, 0.03, 0], [q.bahnE, 0.47, 0, 0, 2], [q.bahnW, 0.14, 0, 0, 1], [q.bahnW, 0.82, 0.4, 0.2, 3]] as const) {
      const p = this.at(r, f, off);
      this.urban('tram', p.x, p.z, p.yaw + turn, { variant: v, margin: 0.4 });
      trams.push(p);
    }
    for (const r of Object.values(q)) this.s.beside(r, { off: -1.25, gap: 31, put: (x, z, yaw) => {
      const k = rng.next();
      if (!free({ x, z }, 17)) return true;
      if (k < 0.34) this.thing('car', x, z, yaw + rng.range(-0.25, 0.25) + (rng.chance(0.5) ? Math.PI : 0)); else if (k < 0.4) { this.thing('lorry', x, z, yaw + rng.range(-0.1, 0.1)); lorries.push({ x, z }); } else if (k < 0.45) this.thing('cart', x, z, yaw + rng.range(-0.6, 0.6)); else return k < 0.7;
      return true;
    } });
    for (const [r, f] of [[q.alleeS, 0.3], [q.alleeS, 0.67], [q.alleeN, 0.34], [q.alleeN, 0.7], [q.bahnE, 0.7], [q.bahnW, 0.25], [q.buch, 0.5], [q.huetten, 0.3], [q.huetten, 0.7], [q.ring, 0.3], [q.ring, 0.7], [q.crossS, 0.72], [q.crossN, 0.72], [q.parkN, 0.4], [q.gerber, 0.6], [q.gerberN, 0.4]] as const) {
      const side = rng.chance(0.5) ? 1 : -1, w = r.width / 2;
      const c = this.at(r, f, 0);
      if (!free(c, 24) || lorries.some((t) => Math.hypot(t.x - c.x, t.z - c.z) < 16)) continue;
      for (let k = 0; k < 2; k++) { const p = this.at(r, f, side * (w - 1.6 - k * 4.2)); if (Math.abs(w - 1.6 - k * 4.2) > 0 && k * 4.2 < w) this.thing(k ? 'sandbags' : 'barricade', p.x, p.z, p.yaw + Math.PI / 2 + rng.range(-0.15, 0.15)); }
      const h = this.at(r, f + 0.012, side * (w - 0.6));
      this.s.put({ kind: 'hedgehog', x: h.x, z: h.z, yaw: rng.range(0, 3), half: [0.75, 0.65, 0.75], crushT: 46, hp: 2.5 }, { gap: ANYWHERE });
    }
  }
  private rail() {
    const { rng } = this, E = Math.PI / 2;
    this.urban('steamer', 429, -20, E, { variant: 0 });
    for (const [x, z, v] of [[429, -34, 1], [429, 33, 1], [451.5, 26, 0], [451.5, 35, 1], [451.5, -28, 1]] as const) this.thing('wagon', x, z, E, v);
    for (const x of [476, 482.5, 496, 502.5]) for (let z = -232; z < 214; z += 8.9) if (Math.abs(z - 10) > 26 && Math.sin(z / 31 + x) + rng.range(-0.7, 0.7) > 0.25) this.thing('wagon', x, z, E);
    this.urban('steamer', 482.5, -170, E, { variant: 1 });
    this.urban('steamer', 496, 178, -E, { variant: 0 });
    for (const z of [-104, 128]) for (const x of [432, 455, 489]) this.urban('signal', x + 4, z, z > 0 ? Math.PI : 0);
    for (const t of this.L.tracks) for (const [a, b] of [[t.pts[0], t.pts[3]], [t.pts.at(-1)!, t.pts.at(-4)!]] as const) if (Math.abs(a.x + 536) > 1 && Math.abs(a.x + 402) > 1) this.urban('bufferstop', a.x, a.z, alongX(b.x - a.x, b.z - a.z));
    for (let z = -536; z <= 536; z += 11) for (let x = 462; x <= 578; x += 12) {
      const px = x + rng.range(-5, 5), pz = z + rng.range(-5, 5), k = rng.next(), yaw = rng.range(0, 3);
      if (this.s.t.edge(px, pz) < 2 || this.s.taken(px, pz)) continue;
      if (k < 0.09) for (let i = 0; i < 3; i++) this.s.put({ kind: 'crate', x: px + (i % 2) * 1.7, z: pz + (i >> 1) * 1.8, yaw: yaw * 0.1, half: [0.7, 0.7, 0.7], crushT: 3, hp: 0.12, variant: i }, { gap: 1.5, margin: 0.05 });
      else if (k < 0.18) this.thing('barrel', px, pz, undefined, undefined, 1.5); else if (k < 0.25) this.thing('woodpile', px, pz, E, undefined, 1.5); else if (k < 0.32) this.thing('spoil', px, pz, yaw, undefined, 2); else if (k < 0.36) this.urban('rebar', px, pz, yaw, { gap: 2 });
      else if (k < 0.4) this.thing('wagon', px, pz, yaw, undefined, 2); else if (k < 0.43) this.thing('hulk', px, pz, yaw, undefined, 2); else if (k < 0.5) this.s.plant('scrub', px, pz, { scale: rng.range(0.6, 1) }); else if (k < 0.53) this.wall(px, pz, yaw, false, true);
    }
  }
  private works() {
    const { rng } = this, { x, z } = WORKS;
    for (const [dx, dz, v] of [[-52, 20.5, 0], [-43, 20.3, 0], [-20, 19.5, 2], [28, 19, 1]] as const) this.thing('wagon', x + dx, z + dz, 0, v);
    for (const [dx, dz, yaw] of [[-30, -10, 0.4], [16, -14, 1.2], [30, 34, 2], [-66, 46, 0.8]] as const) this.thing('spoil', x + dx, z + dz, yaw);
    for (const [dx, dz, yaw, v] of [[-10, -8, 0.3, 0], [34, -6, 1.5, 1], [-24, 34, 0, 0]] as const) this.thing('sandbags', x + dx, z + dz, yaw, v);
    this.thing('lorry', x + 14, z + 10, 0.4, 2);
    this.thing('shovel', x - 60, z - 2, 0.7);
    this.thing('conveyor', x - 84, z + 100, 1.2);
    for (let k = 0; k < 30; k++) { const px = x + rng.range(-110, 60), pz = z + rng.range(-110, 130); if (rng.chance(0.5)) this.thing('barrel', px, pz, undefined, undefined, 1.5); else this.urban('rebar', px, pz, rng.range(0, 6), { gap: 2 }); }
  }
  private canal() {
    const { canal } = this.L, { t, ledges } = this.s, { step, front, back, top } = COPING, edge = t.g.half - 2;
    for (const e of [1, -1] as const) for (let z = -edge; z < edge; z += step) {
      if (!canal.walled(z, z + step, e, (x, y) => t.height(x, y))) continue;
      const d = e * (canal.half(z) + (front + back) / 2), a = canal.beside(z, d), b = canal.beside(z + step, d);
      ledges.floor((a.x + b.x) / 2, (a.z + b.z) / 2, alongX(b.x - a.x, b.z - a.z), Math.hypot(b.x - a.x, b.z - a.z) / 2 + 0.05, (back - front) / 2, false, top, true);
    }
    for (const [z, d, turn, v] of [[-330, -7, 0, 1], [-120, 7.5, 0.05, 0], [262, 7.4, -0.04, 1], [400, -7.4, 0, 0], [20, -7.6, 0.03, 0]] as const) {
      const p = canal.beside(z, d), s = canal.slope(z);
      const c = URBAN.barge, yaw = alongX(s, 1) + turn;
      this.s.add({ kind: 'barge', x: p.x, z: p.z, yaw, half: [...c.half], crushT: c.crushT, hp: c.hp, variant: v, y: v ? -0.72 : -0.55 });
    }
    for (const z of [-300, -96, 44, 352]) { const e = z % 8 ? 16.6 : -16.6, p = canal.beside(z, e); this.urban('quaycrane', p.x, p.z, e > 0 ? Math.PI / 2 : -Math.PI / 2, { shore: 0.5 }); }
    for (const e of [1, -1] as const) for (let z = -420; z < 470; z += 14) { const p = canal.beside(z, e * (canal.half(z) + 2.5)); if (canal.walled(z - step, z + step, e, (x, y) => t.height(x, y)) && !this.s.taken(p.x, p.z) && t.edge(p.x, p.z) > 1) this.s.add({ kind: 'bollard', x: p.x, z: p.z, half: [0.3, 0.32, 0.3], hp: 4 }); }
  }
  private streets() {
    const { rng } = this, q = this.L.streets;
    for (const road of [q.alleeS, q.alleeN]) this.s.beside(road, { off: 1.3, gap: 15, put: (x, z) => { if (!this.s.taken(x, z) && rng.chance(0.62)) { this.s.plant(rng.chance(0.78) ? 'baretree' : 'deadtree', x, z, { scale: rng.range(0.55, 0.78) }); this.s.mark(x, z, 0, 0.5, 0.5); } } });
    for (const road of [q.alleeS, q.alleeN, q.bahnE, q.bahnW]) this.s.beside(road, { off: 0.8, gap: 34, put: (x, z, yaw, side) => { if (!this.s.taken(x, z)) this.urban('mast', x, z, yaw + (side * Math.PI) / 2); } });
    for (const [k, r] of Object.entries(q)) if (!k.startsWith('allee') && !k.startsWith('bahn')) this.s.beside(r, { off: 0.6, gap: 27, put: (x, z, yaw, side) => { if (!this.s.taken(x, z) && rng.chance(0.72)) this.thing('lamp', x, z, side > 0 ? yaw + Math.PI : yaw); } });
    for (const r of [q.alleeS, q.alleeN, q.bahnE, q.crossS, q.crossN, q.ring]) this.s.beside(r, { off: 1.5, gap: 74, put: (x, z) => { if (!this.s.taken(x, z)) this.urban('adpillar', x, z, rng.range(0, 6)); } });
    for (const r of Object.values(q)) this.s.beside(r, { off: 1.2, gap: 16, put: (x, z, yaw) => {
      const k = rng.next();
      if (this.s.taken(x, z)) return;
      if (k < 0.12) this.thing('spoil', x, z, yaw + rng.range(-0.5, 0.5), undefined, 0.2); else if (k < 0.2) this.urban('rebar', x, z, rng.range(0, 6), { gap: 0.2 }); else if (k < 0.27) this.thing('sandbags', x, z, yaw + rng.range(-0.3, 0.3), undefined, 0.2); else if (k < 0.32) this.thing('bench', x, z, yaw, undefined, 0.2); else if (k < 0.36) this.thing('stall', x, z, yaw, undefined, 0.2); else if (k < 0.42) this.thing('barrel', x, z, undefined, undefined, 0.2);
    } });
  }
  private squares() {
    const { rng } = this, S = this.s.frame(SQUARE.x, SQUARE.z, 0), F = this.s.frame(STATION.x - 54, STATION.z, 0), put = (f: Frame, u: number, v: number, turn: number, kind: ClutterKind, variant?: number) => { const p = f.at(u, v); this.thing(kind, p.x, p.z, turn, variant, 0.4, 0.1); };
    for (const [u, v, turn, variant] of [[-33, 17, 0.42, 0], [-22, 22, 0.34, 2], [31, -21, -0.5, 3], [13, 34, 1.75, 1]] as const) { const p = S.at(u, v); this.urban('tram', p.x, p.z, turn, { variant, margin: 0.3 }); }
    for (const [u, v, turn, kind, variant] of [
      [-12, -26, 0.2, 'barricade', 0], [-18, -25, 0.5, 'barricade', 1], [-6, -27.5, -0.1, 'sandbags', 0], [27, 14, 1.3, 'sandbags', 1], [30, 19, 1.0, 'sandbags', 0], [-30, -10, 1.6, 'sandbags', 0], [38, 2, 1.5, 'barricade', 0],
      [-40, -4, 1.4, 'car', 4], [22, -34, 0.7, 'car', 1], [-26, 34, 2.3, 'car', 5], [40, 30, 0.4, 'lorry', 2], [-8, 38, 0.1, 'stall', 0], [-2, 41, 0.25, 'stall', 1], [9, 44, 3.0, 'cart', 0], [44, -12, 0.3, 'hulk', 0],
      [-38, 6, 0.5, 'bench', 0], [18, 29, 1.0, 'bench', 0], [-17, 13, 0.4, 'bench', 0], [-31, -24, 0.9, 'spoil', 0], [35, -31, 2.1, 'spoil', 1], [-42, 25, 0.3, 'spoil', 0], [15, -40, 1.4, 'fieldgun', 0],
    ] as const) put(S, u, v, turn, kind, variant);
    for (const [u, v, turn, kind, variant] of [
      [-13, -38, 1.5, 'car', 0], [-13, -31, 1.62, 'car', 4], [-12.5, -24, 1.5, 'car', 2], [-13, 27, 1.7, 'lorry', 1], [-12, 37, 1.4, 'car', 5], [2, -16, 1.7, 'sandbags', 0], [2, -11, 1.5, 'sandbags', 0], [2.5, 13, 1.45, 'sandbags', 1], [2, 18.5, 1.6, 'barricade', 1],
      [-4, 44, 0.2, 'stall', 0], [8, 32, 1.5, 'bench', 0], [8, -34, 1.5, 'bench', 0], [-2, -48, 0.6, 'spoil', 1], [7, 50, 1.9, 'spoil', 0], [-6, 5, 0.8, 'hulk', 0], [9, 24, 0.4, 'cart', 1],
    ] as const) put(F, u, v, turn, kind, variant);
    for (const [f, u, v] of [[S, -28, 5], [S, 26, 26], [S, 24, -28], [F, -8, -20], [F, -8, 21]] as const) { const p = f.at(u, v); this.thing('lamp', p.x, p.z, rng.range(0, TURN), undefined, 0.3); }
    for (const [f, u, v] of [[S, -14, 32], [S, 41, 14], [F, -4, -30], [F, 10, 40]] as const) { const p = f.at(u, v); this.urban('adpillar', p.x, p.z, rng.range(0, TURN), { gap: 0.3 }); }
    for (const [f, u, v] of [[S, -20, -31], [S, 33, 8], [S, 6, 30], [F, 0, 30], [F, -10, -4]] as const) { const p = f.at(u, v); this.urban('rebar', p.x, p.z, rng.range(0, TURN), { gap: 0.3 }); }
    for (const [u, v] of [[-14, -31], [-3, -32], [33, 0], [33, 5], [34, -5]] as const) { const p = S.at(u, v); this.s.put({ kind: 'hedgehog', x: p.x, z: p.z, yaw: rng.range(0, 3), half: [0.75, 0.65, 0.75], crushT: 46, hp: 2.5 }, { gap: ANYWHERE }); }
    this.urban('statue', SQUARE.x + 19, SQUARE.z + 20, 0.5, { margin: 1, gap: 0.5 });
  }
  private park() {
    const { rng } = this, x0 = PARK.x + 26, z0 = PARK.z;
    this.s.around(x0, z0, 124, 210, (x, z) => { if (inPark(x, z) > 0.8 && this.s.claim(x, z, 0, 0.6, 0.6, { gap: 4, margin: 3.2 })) this.s.plant(rng.chance(0.86) ? 'baretree' : 'deadtree', x, z, { scale: rng.range(0.75, 1.15) }); });
    this.s.around(x0, z0, 124, 90, (x, z) => { if (inPark(x, z) > 0.8 && this.s.claim(x, z, 0, 1.1, 1.1, { gap: 2 })) this.s.plant(rng.chance(0.3) ? 'log' : rng.chance(0.4) ? 'stump' : 'scrub', x, z); });
    for (const [x, z, yaw, v] of [[x0 - 40, z0 - 8, 0.4, 0], [x0 + 32, z0 + 20, 1.9, 1]] as const) this.thing('fieldgun', x, z, yaw, v);
  }
  private yards() {
    const { rng } = this, { stands } = this.town;
    let look = 0;
    const brickwall = (x: number, z: number, yaw: number) => { const v = 2 + rng.int(2); this.s.add({ kind: 'wall', x, z, yaw, half: [2.25, 1.0, 0.22], crushT: 14, hp: 0.5, variant: (look ||= v) }); };
    for (const b of stands) {
      look = 0;
      const h = H[b.id].half, P = (u: number, v: number) => local(b.x, b.z, b.yaw, u, v), deep = rng.range(9, 20);
      if (h[1] < 3 || this.plots.has(b) || rng.chance(0.25)) continue;
      const e = rng.chance(0.5) ? 1 : -1;
      this.s.run([P(e * h[0], -h[2] - 0.6), P(e * h[0], -h[2] - deep)], { piece: 4.5, depth: 0.25, keep: 0.82, gap: 2.6, shore: 2, put: brickwall });
      if (rng.chance(0.5)) this.s.run([P(e * h[0], -h[2] - deep), P(-e * h[0], -h[2] - deep)], { piece: 4.5, depth: 0.25, keep: 0.75, gap: 2.6, shore: 2, put: brickwall });
      for (let k = 0, n = 2 + rng.int(4); k < n; k++) {
        const p = P(rng.range(-h[0] + 1.5, h[0] - 1.5), -h[2] - rng.range(2, deep - 1)), t = rng.next();
        if (t < 0.24) { if (this.s.claim(p.x, p.z, 0, 0.6, 0.6, { gap: 3, margin: 0.6 })) this.s.plant(rng.chance(0.8) ? 'baretree' : 'deadtree', p.x, p.z, { scale: rng.range(0.5, 0.85) }); } else if (t < 0.4) this.thing('barrel', p.x, p.z, undefined, undefined, 3); else if (t < 0.55) this.thing('woodpile', p.x, p.z, b.yaw, undefined, 3); else if (t < 0.66) this.thing('cart', p.x, p.z, undefined, undefined, 3); else if (t < 0.8) this.urban('rebar', p.x, p.z, rng.range(0, 6), { gap: 3 }); else if (t < 0.92) this.s.plant('scrub', p.x, p.z, { scale: rng.range(0.6, 1) }); else this.thing('trough', p.x, p.z, undefined, undefined, 3);
      }
    }
    for (let z = -644; z <= 644; z += 13) for (let x = -644; x <= 644; x += 13) {
      const px = x + rng.range(-5, 5), pz = z + rng.range(-5, 5), k = rng.next();
      if (this.s.t.edge(px, pz) < 11.5 || inPark(px, pz) > 0.1 || this.s.taken(px, pz) || Math.abs(px - WORKS.x) < 100 && Math.abs(pz - WORKS.z) < 110 || Math.abs(px - 492) < 72 && Math.abs(pz) < 330) continue;
      const yaw = rng.range(0, 6);
      if (k < 0.2) { if (this.s.claim(px, pz, 0, 0.7, 0.7, { margin: 1 })) this.s.plant(rng.chance(0.8) ? 'baretree' : 'deadtree', px, pz, { scale: rng.range(0.55, 1) }); } else if (k < 0.3) this.wall(px, pz, yaw, rng.chance(0.4), rng.chance(0.5)); else if (k < 0.42) this.thing('spoil', px, pz); else if (k < 0.5) this.urban('rebar', px, pz, yaw); else if (k < 0.64) { if (Math.hypot(px - SQUARE.x, pz - SQUARE.z) > 60) for (let i = 0, m = 1 + rng.int(4); i < m; i++) { const bx = px + rng.range(-3, 3), bz = pz + rng.range(-3, 3); if (!this.s.taken(bx, bz) && this.s.t.edge(bx, bz) > 3) this.s.plant('scrub', bx, bz, { scale: rng.range(0.6, 1.2) }); } } else if (k < 0.66) this.thing('car', px, pz, yaw, 4 + rng.int(2)); else if (k < 0.69) this.thing('hulk', px, pz, yaw); else if (k < 0.74) this.thing('woodpile', px, pz);
    }
  }
  private spawns() {
    const { rng } = this, brickwall = (x: number, z: number, yaw: number) => { this.s.add({ kind: 'wall', x, z, yaw, half: [2.25, 1.0, 0.22], crushT: 14, hp: 0.5, variant: 2 }); };
    for (const team of ['blue', 'red'] as const) this.s.plan.spawns[team].ground.forEach((p, i) => {
      const f = this.s.frame(p.x, p.z, p.yaw), put = (kind: ClutterKind, u: number, v: number, turn = 0, variant?: number) => { const q = f.at(u, v); this.thing(kind, q.x, q.z, p.yaw + turn, variant, 1); };
      this.s.run([f.at(-49, -46), f.at(49, -46)], { piece: 4.5, depth: 0.25, keep: 0.86, gap: 2, shore: 3, put: brickwall });
      for (const e of [1, -1]) {
        this.s.run([f.at(e * 51, -46), f.at(e * 51, 26)], { piece: 4.5, depth: 0.25, keep: 0.74, gap: 3, shore: 3, put: brickwall });
        put('sandbags', e * 19, 45.5, 0, 1); put('sandbags', e * 25, 44.5, e * 0.4, 0); put('barricade', e * 32, 45, 0.1 * e, i % 2);
        for (let k = 0; k < 3; k++) put('lorry', e * 46.5, -34 + k * 9 + rng.range(-1, 1), Math.PI / 2 + rng.range(-0.06, 0.06), k % 2);
        put('lamp', e * 45, 8);
      }
      for (let k = 0; k < 5; k++) put(i === 0 ? 'tent' : i === 1 ? 'wagon' : 'woodpile', -34 + k * 16, -54, 0, i === 1 ? k % 2 : undefined);
      for (let k = 0; k < 26; k++) {
        const e = rng.chance(0.5) ? 1 : -1, q = f.at(e * rng.range(43.5, 60), rng.range(-42, 40));
        if (rng.chance(0.6)) this.s.put({ kind: 'crate', x: q.x, z: q.z, yaw: rng.range(0, 3), half: [0.8, 0.7, 0.8], crushT: 3, hp: 0.12, variant: k }, { gap: 2, margin: 0.05 }); else this.thing('barrel', q.x, q.z, undefined, undefined, 2);
      }
    });
  }
}
