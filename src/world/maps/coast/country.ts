import { levelPlot, trackFrom, type Plot } from '../../design/graveyard.ts';
import type { ClutterKind } from '../../props/clutter.ts';
import { crags } from '../../design/crags.ts';
import { alongX, lerp, local, ranked, smooth, type Pt } from '../../terrain/grid.ts';
import { hash2 } from '../../terrain/noise.ts';
import { PLANTS, type PlantKind } from '../../props/plants.ts';
import type { Road } from '../../design/plan.ts';
import type { Claim, Scatter } from '../../design/scatter.ts';
import type { BuildingShape } from '../../structures/index.ts';
import { airfield, landmark, skin, works } from './houses.ts';
import { FIELDS, VINEYARDS } from './fields.ts';
import { RUNWAY, TUNNEL, type Layout } from './layout.ts';

const INF = Infinity, W = -Math.PI / 2, E = Math.PI / 2, TREES = 2600, OLIVES = 1750, SCRUB = 1500, VINES = 1900;
type Yard = 'masseria' | 'pagliara' | 'cantina' | 'cappella';
const HOMES: readonly (readonly [number, number, number, Yard])[] = [
  [-96, 556, 2.2, 'masseria'], [246, 636, 0.4, 'masseria'], [430, 474, -0.5, 'masseria'], [716, 402, -1.3, 'cantina'], [884, 330, -2.2, 'masseria'], [1010, 640, 0.6, 'masseria'], [1196, 520, -1.7, 'cantina'],
  [-360, 482, -1.3, 'pagliara'], [-520, 508, -1.4, 'masseria'], [-300, 700, 2.4, 'pagliara'], [120, 420, -1.4, 'cappella'], [330, 236, -1.5, 'masseria'], [250, 160, -1.6, 'pagliara'], [520, 612, 0.3, 'pagliara'], [668, 226, -1.4, 'pagliara'],
  [842, 120, 2.8, 'pagliara'], [1010, 190, -1.8, 'masseria'], [812, 716, 0.8, 'cappella'], [590, 786, -2.8, 'masseria'], [24, 836, 1.8, 'pagliara'], [-430, 780, 2.6, 'pagliara'], [-600, 640, -1.4, 'masseria'], [1086, 820, -2.4, 'masseria'], [300, 1010, 2.4, 'masseria'], [-420, 1080, -0.4, 'masseria'], [1290, 180, -1.6, 'pagliara'], [560, 1090, -0.2, 'cantina'],
];

export class Country {
  private readonly s: Scatter;
  private readonly L: Layout;
  private readonly graves: Plot[] = [];
  private readonly homes: { x: number; z: number; yaw: number; what: Yard; hx: number; hz: number }[] = [];
  constructor(s: Scatter, L: Layout) { this.s = s; this.L = L; }
  private put(shape: BuildingShape, x: number, z: number, yaw: number, o: Claim = {}) { return this.s.building(shape, x, z, yaw, { gap: 1.2, margin: 1, soft: 7, shore: 8, ...o, skin: skin(Math.round(x * 3 + z)) }); }
  private thing(kind: ClutterKind, x: number, z: number, yaw = this.s.rng.range(0, 6.283), variant?: number, gap = 0.8) { return this.s.thing(kind, x, z, yaw, { variant, gap }) !== null; }
  build() {
    this.abbey();
    this.farms();
    this.camps();
    this.airfields();
  }
  private abbey() {
    const o: Claim = { soft: 4 };
    this.put(landmark.abbey(), 502, 30, E, o);
    this.put(landmark.cloister(34), 590, -55, 0, o); this.put(landmark.cloister(26), 611.5, -34, W, o); this.put(landmark.cloister(24), 568, -36, E, { ...o, gap: 3 });
    this.put(works('cantina'), 592, 44, Math.PI, o);
    this.put(works('masseria'), 600, 20, W, { ...o, gap: 2 });
    this.put(works('pagliara'), 480, 54, 2.6, o);
    this.put(works('cappella'), 494, -58, 0, o);
  }
  private farms(): void {
    for (const [x0, z0, yaw0, what] of HOMES) for (const e of [1, -1]) {
      const shape = works(what), turn = e > 0 ? yaw0 : Math.PI - yaw0;
      for (let k = 0; k < 40; k++) {
        const r = k * 1.6, a = k * 2.4, x = x0 + Math.cos(a) * r, z = z0 * e + Math.sin(a) * r;
        if (this.L.terraced(x, z) > 0.5 && what !== 'pagliara') continue;
        if (what === 'cappella' ? !this.chapel(shape, x, z, turn) : this.s.t.slope(x, z, 8) > 0.3 || !this.put(shape, x, z, turn, { gap: 5, margin: 2, soft: 9 })) continue;
        if (what !== 'cappella') this.homes.push({ x, z, yaw: turn, what, hx: shape.half[0], hz: shape.half[2] });
        break;
      }
    }
  }
  private chapel(shape: BuildingShape, x: number, z: number, yaw: number) {
    const { s } = this, hx = 12, hz = 15, back = -hz + shape.half[2] + 4.6, plot = { x, z, yaw, hx, hz }, at = (u: number, v: number) => local(x, z, yaw, u, v), h = at(0, back);
    if (s.t.slope(x, z, 14) > 0.16 || !s.dry(x, z, 30) || !s.free(x, z, yaw, hx + 4, hz + 4, 4)) return false;
    levelPlot(s.t, plot, 12);
    if (!this.put(shape, h.x, h.z, yaw, { gap: 5, soft: 0 })) return false;
    this.wall([at(-2, hz), at(-hx, hz), at(-hx, -hz), at(hx, -hz), at(hx, hz), at(2, hz)], 1, 1);
    trackFrom(s, plot);
    this.graves.push(plot);
    return true;
  }
  private rest({ x, z, yaw, hx, hz }: Plot) {
    const { s } = this, rng = s.rng, at = (u: number, v: number) => local(x, z, yaw, u, v);
    for (const e of [1, -1]) {
      for (const [u, v] of [[hx - 1.6, hz - 1.8], [hx - 1.6, -hz + 2]] as const) { const p = at(e * u, v); this.tree('cypress', p.x, p.z, rng.range(0.85, 1.1), 1, 0.4); }
      for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { const p = at(e * (3.4 + i * 2.5) + rng.range(-0.12, 0.12), -1.6 + j * 3.4); if (!rng.chance(0.16)) s.thing('grave', p.x, p.z, yaw + rng.range(-0.05, 0.05), { margin: 0.1, variant: rng.int(3) }); }
    }
    const p = at(2.6, hz - 1.4);
    s.thing('bench', p.x, p.z, yaw + Math.PI, { margin: 0.1 });
    s.mark(x, z, yaw, hx, hz);
  }
  private camps() {
    const { s } = this;
    for (const e of [1, -1]) for (const p of s.plan.spawns[e > 0 ? 'blue' : 'red'].ground) {
      this.put(works('cantina'), p.x + 6, p.z + 58 * e, e > 0 ? Math.PI : 0, { gap: 3 });
      this.put(works('pagliara'), p.x - 54, p.z + 22 * e, E, { gap: 3 });
    }
  }
  private airfields() {
    const { s } = this, rng = s.rng;
    for (const e of [1, -1]) {
      const z0 = RUNWAY.z * e, x = RUNWAY.x - 122 * e, yaw = e > 0 ? E : W, far = (shape: BuildingShape, px: number, pz: number, turn: number) => { s.building(shape, px, pz, turn, { gap: -99, soft: 0, shore: -INF }); };
      for (let k = 0; k < 4; k++) far(airfield.hangar(k & 1), x, z0 + (k - 1.5) * 62, yaw);
      far(airfield.tower(), x + 28 * e, z0 + 170, yaw); far(airfield.hut(), x, z0 + 205, yaw); far(airfield.hut(), x, z0 - 170, yaw);
      for (let k = 0; k < 6; k++) far(airfield.tank(), x - 42 * e, z0 - 40 + (k - 2.5) * 9, 0);
      for (let k = 0; k < 20; k++) s.add({ kind: 'crate', x: x + (24 + rng.range(0, 10)) * e, z: z0 + rng.range(-130, 130), yaw: rng.range(0, 3), half: [0.8, 0.8, 0.8], crushT: 4, hp: 0.5, variant: rng.int(4) });
    }
  }

  dress() {
    this.tunnel();
    this.cloisterYard();
    this.yards();
    this.vines();
    this.windbreaks();
    this.avenues();
    this.olives();
    this.edges();
    this.fronts();
    this.poles();
    this.rocks();
    this.trees();
    this.scrub();
  }
  private tunnel() {
    const { s, L } = this, V = L.viaduct;
    for (let k = 1; k < 8; k++) {
      const z = V.z - V.length / 2 + k * 18, foot = Math.min(...[-1, 1].flatMap((a) => [-1, 1].map((b) => s.t.at(V.x + a * V.width / 2, z + b * 2)))) - 1, top = V.deckY - 7.5;
      if (top - foot > 1) s.add({ kind: 'stonepier', x: V.x, z, yaw: Math.PI / 2, y: foot, half: [1.75, (top - foot) / 2, V.width / 2 - 0.3] });
    }
    const T = TUNNEL, n = 6, l = T.length / n, y = T.y - 0.4, high = (T.top - y) / 2;
    for (const e of [1, -1]) {
      for (const q of [1, -1]) s.ledges.floor(T.x + q * 15.1, T.z + e * (T.length / 2 - 1), 0, 2.2, 1.3, false, T.top, false);
      for (let k = 0; k < n; k++) s.add({ kind: 'tunnel', x: T.x + e * 6.7, z: T.z + (k - (n - 1) / 2) * l, yaw: e * W, half: [l / 2, high, 0.6], variant: 1, y });
      for (const q of [1, -1]) s.add({ kind: 'tunnel', x: T.x + q * 11.6, z: T.z + e * (T.length / 2 + 0.6), yaw: e > 0 ? 0 : Math.PI, half: [5.4, high + 0.8, 0.9], variant: q === e ? 3 : 2, y });
    }
  }
  private wall(pts: readonly Pt[], keep: number, variant: number, high = 0.75, gap = 1) {
    const { s } = this;
    s.run(pts, { piece: 4.5, keep, gap, slope: 0.4, put: (x, z, yaw) => { s.add({ kind: 'wall', x, z, yaw, half: [2.3, high, 0.3], crushT: 28, hp: 1.1, variant }); } });
  }
  private cloisterYard() {
    const { s } = this, rng = s.rng, ring: Pt[] = [{ x: 468, z: 66 }, { x: 612, z: 66 }, { x: 626, z: 52 }, { x: 626, z: -52 }, { x: 612, z: -66 }, { x: 468, z: -66 }, { x: 456, z: -52 }, { x: 456, z: 52 }, { x: 468, z: 66 }];
    this.wall(ring, 0.84, 1, 1.25, 1.4);
    this.thing('well', 590, -34, 0); this.thing('well', 523, 12, 0, undefined, 0.2);
    for (const [x, z] of [[582, -44], [598, -44], [582, -26], [598, -26], [516, 44], [516, 16]] as const) this.tree('cypress', x, z, rng.range(0.75, 1.05), 1);
    for (const [k, x, z, yaw, v] of [['sandbags', 527, -8, W, 1], ['sandbags', 527, -4.6, W, 0], ['sandbags', 553, 12, 0.3, 1], ['sandbags', 536, 24, 0, 1], ['sandbags', 562, -14, 0.8, 0], ['hulk', 524, -22, 0.5, 1], ['lorry', 572, 26, 0.2, 0], ['fieldgun', 520, 0, W, 1], ['cart', 584, 28, 0.4, 0], ['tent', 474, 12, 0, 0], ['tent', 474, 4, 0, 1], ['tent', 474, -8, 0, 0], ['bench', 512, 41, 0, 0], ['bench', 592, -30, 0, 0], ['shrine', 532, -38, 0, 0]] as const) this.thing(k, x, z, yaw, v, 0.3);
    for (let k = 0; k < 40; k++) { const x = rng.range(462, 620), z = rng.range(-60, 60); if (rng.chance(0.5)) this.crate(x, z, rng.range(0.4, 0.75)); else this.thing('barrel', x, z, 0, 3); }
    for (const [x0, x1, z0, z1] of [[462, 494, 6, 22], [600, 622, 28, 40], [462, 486, -46, -18]] as const) for (let x = x0; x <= x1; x += 6.5) for (let z = z0; z <= z1; z += 6.5) if (rng.chance(0.8)) this.tree('olive', x + rng.range(-1, 1), z + rng.range(-1, 1), rng.range(0.75, 1.05));
  }
  private crate(x: number, z: number, q: number, gap = 1) {
    const { s } = this, yaw = s.rng.range(0, 3);
    if (s.claim(x, z, yaw, q, q, { gap, margin: 0.4 })) s.add({ kind: 'crate', x, z, yaw, half: [q, q, q], crushT: 4, hp: 0.45, variant: s.rng.int(4) });
  }
  private tree(kind: PlantKind, x: number, z: number, scale: number, gap = 2.2, room = 0.8) {
    const { s } = this;
    if (s.t.edge(x, z) < gap || s.taken(x, z) || !s.dry(x, z, 9)) return false;
    s.plant(kind, x, z, { scale });
    s.mark(x, z, 0, room, room);
    return true;
  }
  private yards() {
    const { s } = this, rng = s.rng;
    for (const g of this.graves) this.rest(g);
    for (const h of this.homes) {
      const at = (u: number, v: number) => local(h.x, h.z, h.yaw, u, v), small = h.what === 'pagliara', a = h.hx + (small ? 5 : 9), b = h.hz + (small ? 7 : 13);
      this.wall([at(-a, -h.hz - 4), at(-a, b), at(-3.4, b)], 0.85, 1); this.wall([at(3.4, b), at(a, b), at(a, -h.hz - 4), at(-a, -h.hz - 4)], 0.8, 1);
      for (const [u, v] of [[-a + 2.5, b - 2.5], [a - 2.5, b - 2.5], [a - 2, -h.hz - 1]] as const) { const p = at(u, v); this.tree(rng.pick(['cypress', 'stonepine', 'olive', 'apple'] as const), p.x, p.z, rng.range(0.8, 1.1), 1); }
      const list: ClutterKind[] = small ? ['cart', 'woodpile', 'trough', 'barrel'] : ['well', 'cart', 'haystack', 'woodpile', 'tractor', 'trough', 'barrel', 'barrel', 'implement', 'haystack', 'gate'];
      for (const k of list) { if (rng.chance(0.24)) continue; const p = at(rng.range(-a + 2, a - 2), rng.range(h.hz + 2, b - 2)); this.thing(k, p.x, p.z, h.yaw + rng.range(-0.5, 0.5)); }
      for (let k = 0; k < (small ? 2 : 5); k++) { const p = at(rng.range(-a, a), rng.range(h.hz + 1, b)); this.crate(p.x, p.z, rng.range(0.35, 0.7)); }
      for (let k = 0; k < (small ? 5 : 9); k++) { const p = at(rng.range(-a - 14, a + 14), rng.range(-h.hz - 18, b + 12)); this.tree(rng.chance(0.55) ? 'olive' : rng.chance(0.5) ? 'apple' : 'cypress', p.x, p.z, rng.range(0.75, 1.1)); }
    }
  }
  private vines() {
    const { s } = this, rng = s.rng, step = 4.6, long = 3.6;
    let left = VINES;
    for (const p of VINEYARDS) {
      for (let v = -p.hz + 2; v < p.hz - 1; v += step) for (let u = -p.hx + long; u <= p.hx - long + 0.1; u += 2 * long) {
        const q = local(p.x, p.z, p.yaw, u, v);
        if (left <= 0 || rng.chance(0.05) || !s.free(q.x, q.z, p.yaw, long - 0.4, 0.4, 2) || s.t.slope(q.x, q.z, 4) > 0.42) continue;
        s.plant('vine', q.x, q.z, { yaw: p.yaw, half: [long, rng.range(0.72, 0.9), 0.45] });
        s.mark(q.x, q.z, p.yaw, long - 0.4, 0.4);
        left--;
      }
      const c = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => local(p.x, p.z, p.yaw, a * (p.hx + 3), b * (p.hz + 3)));
      this.wall(c, 0.72, 1, 0.62, 2);
    }
  }
  private windbreaks() {
    const { s } = this, rng = s.rng;
    FIELDS.forEach((p, i) => {
      const kind = i % 5 === 4 ? 'olive' : 'cypress', at = (u: number, v: number) => local(p.x, p.z, p.yaw, u, v);
      for (let v = -p.hz; v <= p.hz; v += kind === 'olive' ? 9 : 6.4) if (rng.chance(0.9)) { const q = at(-p.hx - 3, v + rng.range(-0.6, 0.6)); this.tree(kind, q.x, q.z, rng.range(0.75, 1.15), 1.6); }
      if (i % 3 === 0) this.wall([at(-p.hx, -p.hz - 2.5), at(p.hx, -p.hz - 2.5)], 0.75, 1, 0.6, 2);
      else for (let u = -p.hx; u <= p.hx; u += 13) if (rng.chance(0.75)) { const q = at(u + rng.range(-2, 2), -p.hz - 3); this.tree(rng.chance(0.6) ? 'apple' : 'olive', q.x, q.z, rng.range(0.7, 1.05), 1.6); }
      if (FIELDS[i].crop === 'stubble') for (let k = 0; k < 7; k++) { const q = at(rng.range(-0.8, 0.8) * p.hx, rng.range(-0.8, 0.8) * p.hz); this.thing('haystack', q.x, q.z); }
    });
  }
  private avenues() {
    const { s, L } = this, rng = s.rng, R = L.roads;
    const line = (r: Road, kind: PlantKind, gap: number, from: number, to: number, off = 2.6, sides: readonly (1 | -1)[] = [1, -1]) => { s.beside(r, { off, gap, from, to, sides, put: (x, z) => this.tree(kind, x, z, rng.range(0.82, 1.12), 1.6) }); };
    line(R.avenue, 'cypress', 11, 0.12, 0.93);
    for (const r of [R.eastS, R.eastN]) { line(r, 'cypress', 13, 0.7, 0.93); line(r, 'stonepine', 21, 0.1, 0.36, 4.5); line(r, 'olive', 12, 0.42, 0.66, 4); }
    for (const r of [R.midS, R.midN]) { line(r, 'stonepine', 19, 0.06, 0.3, 4.5); line(r, 'cypress', 15, 0.7, 0.9); line(r, 'olive', 13, 0.36, 0.6, 4); }
    for (const r of [R.coastS, R.coastN]) line(r, 'stonepine', 23, r === R.coastS ? 0.28 : 0.02, 0.96, 3.6, r === R.coastS ? [-1] : [1]);
    s.beside(R.front, { off: 1.2, gap: 15, sides: [1, -1], put: (x, z) => (x < -548 - L.bend(z) ? this.tree('palm', x, z, rng.range(0.85, 1.15), 0.6) : false) });
    for (const r of [R.altaS, R.altaN]) line(r, 'agave', 9, 0.1, 0.9, 1.8);
  }
  private olives(): void {
    const { s, L } = this, rng = s.rng, steps = L.risers.filter((r) => !r.town), cand: { x: number; z: number; k: number }[] = [];
    steps.forEach((r, i) => {
      const next = steps[i + 1]?.u ?? r.u + 20, wide = next - r.u, lines = wide > 17 ? [0.3, 0.72] : [0.5];
      for (const f of lines) for (let z = -690; z < 690; z += 9.4) {
        const q = z + rng.range(-1.6, 1.6), x = L.xOf(r.u + wide * f, q) + rng.range(-0.9, 0.9);
        if (L.terraced(x, q) > 0.6) cand.push({ x, z: q, k: hash2(Math.round(x), Math.round(q), 5) + 0.5 * smooth(-0.1, 0.5, L.n.n(x / 90, q / 90 + 70)) });
      }
    });
    let left = OLIVES - s.count('olive');
    for (const c of ranked(cand)) {
      if (left <= 0) break;
      const lemon = L.n.n(c.x / 120 + 8, c.z / 120) > 0.42;
      if (this.tree(lemon ? 'apple' : rng.chance(0.03) ? 'cypress' : 'olive', c.x, c.z, lemon ? rng.range(0.7, 0.95) : rng.range(0.78, 1.25), 2.2)) left--;
    }
  }
  private edges() {
    const { s, L } = this, side = (r: Road, from: number, to: number, keep: number, sides: readonly (1 | -1)[] = [1, -1], off = 1.9) => {
      const n = r.pts.length, a = Math.floor(from * (n - 1)), b = Math.floor(to * (n - 1));
      for (const e of sides) {
        const pts: Pt[] = [];
        let last = -9;
        for (let i = Math.max(1, a), run = 0; i < b; i++) {
          run += Math.hypot(r.pts[i].x - r.pts[i - 1].x, r.pts[i].z - r.pts[i - 1].z);
          if (run - last < 9) continue;
          last = run;
          pts.push(local(r.pts[i].x, r.pts[i].z, alongX(r.pts[i].x - r.pts[i - 1].x, r.pts[i].z - r.pts[i - 1].z), 0, e * (r.width / 2 + off)));
        }
        for (let i = 1; i < pts.length; i++) if (s.rng.chance(keep)) this.wall([pts[i - 1], pts[i]], 1, 1, 0.55, off - 0.6);
      }
    };
    for (const r of L.lanes) side(r, 0.04, 0.96, 0.4);
    for (const r of [L.roads.eastS, L.roads.eastN]) side(r, 0.34, 0.74, 0.55);
    for (const r of [L.roads.midS, L.roads.midN]) side(r, 0.3, 0.96, 0.55);
    side(L.roads.altaS, 0.05, 0.95, 0.5); side(L.roads.altaN, 0.05, 0.95, 0.5);
    side(L.roads.coastN, 0.24, 0.9, 0.8, [1], 1.5); side(L.roads.coastS, 0.05, 0.3, 0.8, [1, -1], 1.5);
  }
  private fronts() {
    const { s, L } = this, rng = s.rng;
    for (const e of [1, -1]) {
      for (const p of s.plan.spawns[e > 0 ? 'blue' : 'red'].ground) {
        for (let k = 0; k < 26; k++) {
          const a = rng.range(-1.25, 1.25) + (e * Math.PI) / 2, r = rng.range(44, 66), x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, q = rng.next();
          if (q < 0.4) this.crate(x, z, rng.range(0.5, 0.85)); else this.thing(q < 0.55 ? 'tent' : q < 0.7 ? 'barrel' : q < 0.8 ? 'lorry' : 'sandbags', x, z);
        }
      }
      for (const [r, f] of [[e > 0 ? L.roads.midS : L.roads.midN, 0.34], [e > 0 ? L.roads.midS : L.roads.midN, 0.66], [e > 0 ? L.roads.eastS : L.roads.eastN, 0.4], [e > 0 ? L.roads.eastS : L.roads.eastN, 0.68], [e > 0 ? L.roads.coastS : L.roads.coastN, 0.62], [e > 0 ? L.roads.altaS : L.roads.altaN, 0.5]] as const) {
        const i = Math.floor(f * (r.pts.length - 1)), p = r.pts[i], q = r.pts[i + 1], yaw = alongX(q.x - p.x, q.z - p.z), at = (u: number, v: number) => local(p.x, p.z, yaw, u, v), w = r.width / 2;
        for (const [k, u, v, turn, kind] of [['sandbags', 0, w + 1.6, 0, 1], ['sandbags', 3.4, w + 1.7, 0.1, 0], ['sandbags', -2, w + 3.6, E, 1], ['hulk', 9, w + 2.6, 0.5, rng.int(2)], ['sandbags', 24, -w - 2, 0, 1], ['lorry', -16, -w - 0.4, 0.2, 2], ['car', 30, w - 0.4, 2.2, 5]] as const) { const c = at(u, v); this.thing(k, c.x, c.z, yaw + turn, kind, -9); }
        for (const [u, v] of [[-7, -w - 1.6], [-7, w + 1.4], [18, -w - 1.4]] as const) { const c = at(u, v); s.put({ kind: 'hedgehog', x: c.x, z: c.z, yaw: rng.range(0, 3), half: [0.85, 0.7, 0.85], crushT: 50, hp: 4, variant: rng.int(2) }, { gap: 0.2, margin: 0.2 }); }
      }
    }
    for (let k = 0; k < 24; k++) { const a = rng.range(0, 6.283), r = rng.range(70, 100), x = 540 + Math.cos(a) * r * 1.25, z = Math.sin(a) * r; this.thing(k % 6 === 0 ? 'hulk' : 'sandbags', x, z, -a + E, rng.int(k % 6 === 0 ? 3 : 2)); }
  }
  private poles() {
    const { s, L } = this;
    for (const [r, side] of [[L.roads.coastS, 1], [L.roads.coastN, -1], [L.roads.midS, 1], [L.roads.midN, -1], [L.roads.eastS, -1], [L.roads.eastN, 1]] as const) s.beside(r, { off: 3.1, gap: 40, sides: [side], put: (x, z, yaw) => {
      if (s.t.edge(x, z) < 1.5 || s.taken(x, z) || !s.dry(x, z, 6)) return false;
      s.add({ kind: 'pole', x, z, yaw: yaw + E, half: [0.16, 4, 0.16], crushT: 6, hp: 0.4 });
      s.mark(x, z, 0, 0.5, 0.5);
    } });
  }
  private rocks() {
    const { s, L } = this, rng = s.rng;
    let made = 0;
    for (let k = 0; k < 90000 && made < 900; k++) {
      const shore = k % 3 === 0, z = rng.range(-1900, 1900), d = rng.range(-26, 46), x = shore ? L.xOfShore(z, d) : rng.range(-1300, 1900);
      const cliff = L.cliff(z) > 5, wet = L.shore(x, z) < 4, p = shore ? (cliff ? (d < 6 ? 0.55 : 0.16) : 0) : smooth(0.24, 0.6, s.t.slope(x, z)) * 0.3 + 0.0022;
      if (rng.next() > p || L.quay(x, z) > -14 || s.taken(x, z) || s.t.edge(x, z) < 2.6 || (!wet && s.t.slope(x, z) > 0.9) || (!shore && (s.plan.clearance(x, z) < 0.9 || L.terraced(x, z) > 0.4 || L.town(x, z) > 0))) continue;
      const q = 0.5 + rng.next() ** (shore ? 1.6 : 3) * (shore ? 3.4 : 2.2), sx = q * rng.range(0.9, 1.4), sz = q * rng.range(0.8, 1.2);
      if (s.t.edge(x, z) < q + 1.4) continue;
      s.add({ kind: 'rock', x, z, yaw: rng.range(0, 6.28), half: [sx, q * rng.range(0.55, 0.9), sz], crushT: q < 0.75 ? 20 : INF, solid: q > 0.6, variant: rng.int(5), scale: q, ...(wet && s.t.height(x, z) < -1.6 && { y: -1.6 - q * 0.3 }) });
      s.mark(x, z, 0, sx, sz);
      made++;
    }
    crags(s, 140, (a, b) => { const z = lerp(-1900, 1900, b); return { x: a < 0.7 ? L.xOfShore(z, a * 60 - 4) : lerp(-1300, 1900, (a - 0.7) / 0.3), z }; });
  }
  private trees() {
    const { s, L } = this, rng = s.rng, seed = s.plan.seed, half = s.t.g.half, step = 7, n = Math.floor((2 * half - 40) / step), cand: { x: number; z: number; k: number }[] = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = 20 - half + (i + 0.12 + 0.76 * hash2(i, j, seed)) * step, z = 20 - half + (j + 0.12 + 0.76 * hash2(i, j, seed + 1)) * step, f = s.g.woodAt(x, z), e = Math.max(Math.abs(x), Math.abs(z));
      if (f < 0.05 || e > s.plan.size.ground + 50) continue;
      cand.push({ x, z, k: hash2(i, j, seed + 2) / Math.max(f * (1 - 0.8 * smooth(1500, 1800, e)), 1e-3) });
    }
    let left = TREES;
    for (const c of ranked(cand)) {
      if (left <= 0) break;
      if (s.t.slope(c.x, c.z) > 0.72) continue;
      const near = L.natural(c.x, c.z) < 330, r = hash2(Math.round(c.x * 8), Math.round(c.z * 8), 3), kind = near ? (r < 0.86 ? 'stonepine' : 'cypress') : r < 0.46 ? 'stonepine' : r < 0.82 ? 'oak' : 'cypress';
      if (this.tree(kind, c.x, c.z, lerp(0.7, 1.25, hash2(Math.round(c.z * 8), Math.round(c.x * 8), 5)) * (kind === 'oak' ? 0.8 : 1), 2.4)) left--;
    }
    for (let k = 0; k < 1500; k++) {
      const x = rng.range(-1000, 1800), z = rng.range(-1800, 1800);
      if (s.g.woodAt(x, z) > 0.1 || L.quay(x, z) > -12 || L.terraced(x, z) > 0.2 || L.town(x, z) > 0 || s.plan.clearance(x, z) < 1.05 || s.t.slope(x, z) > 0.5 || VINEYARDS.some((p) => Math.hypot(x - p.x, z - p.z) < 60)) continue;
      const q = rng.next();
      this.tree(q < 0.4 ? 'olive' : q < 0.62 ? 'cypress' : q < 0.82 ? 'stonepine' : 'oak', x, z, rng.range(0.75, 1.15), 3);
    }
  }
  private scrub() {
    const { s, L } = this, rng = s.rng;
    let left = SCRUB;
    const grow = (x: number, z: number, big: number) => {
      if (s.plan.clearance(x, z) < 0.95 || s.t.edge(x, z) < 1.8 || s.taken(x, z) || L.town(x, z) > 0 || !s.dry(x, z, 7) || s.t.slope(x, z) > 0.9) return;
      const q = rng.range(0.7, 1.5) * big, kind = rng.chance(0.1) ? 'agave' : rng.chance(0.3) ? 'bush' : 'scrub';
      s.plant(kind, x, z, { scale: q * (kind === 'bush' ? 0.8 : 1) });
      s.mark(x, z, 0, PLANTS[kind].half[0] * q * 0.8, PLANTS[kind].half[2] * q * 0.8);
      left--;
    };
    for (const e of [1, -1]) for (let k = 0; k < 74; k++) {
      const x0 = rng.range(-1290, -930), z0 = e * 885 + rng.range(-150, 150), n = 2 + rng.int(5);
      if (L.natural(x0, z0) > 8) for (let i = 0; i < n; i++) grow(x0 + rng.gauss() * 3.4, z0 + rng.gauss() * 3.4, 1.15);
    }
    for (let k = 0; k < 120000 && left > 0; k++) {
      const x = rng.range(-1330, 1880), z = rng.range(-1880, 1880), d = L.natural(x, z);
      if (d < 7 || Math.abs(z) > 1880) continue;
      const wood = s.g.woodAt(x, z), brow = L.cliff(z) > 5 ? 1 - smooth(20, 120, d) : 0, p = 0.03 + 0.34 * brow + 0.3 * smooth(0.05, 0.3, wood) + 0.4 * smooth(0.18, 0.45, s.t.slope(x, z, 6)) + 0.3 * smooth(0.1, 0.5, L.n.n(x / 60 + 12, z / 60)) - 0.2 * L.terraced(x, z);
      if (rng.next() < p) grow(x, z, 1);
    }
  }
}
