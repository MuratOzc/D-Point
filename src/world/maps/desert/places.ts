import { levelPlot } from '../../design/graveyard.ts';
import { alongX, smooth, type Pt } from '../../terrain/grid.ts';
import { hash2 } from '../../terrain/noise.ts';
import type { Scatter } from '../../design/scatter.ts';
import type { BuildingShape } from '../../structures/index.ts';
import type { PlantKind } from '../../props/plants.ts';
import { PANS, TAG, type Land } from './land.ts';
import { GRAVES, RUNWAY, type Layout } from './layout.ts';
import { BARRACK, BUNKER, CONTROL, HANGAR, HOUSES, POST, RANGE, RANGE_RUIN, RUINS, TANK_RUST, TOMB, TOWER, WALL_LOW, WATCH, WORKSHOP, mudSkin } from './shapes.ts';
import { PI, Stage } from './stage.ts';

const KIN: readonly (readonly [u: number, v: number, n: number])[] = [
  [-26, -23, 4], [-15, -21, 3], [8, -23, 5], [21, -20, 2], [-25, -16, 6], [9, -17, 6], [-24, -7, 3], [-15, -8, 4], [5, -8, 4], [-26, -1, 5], [-11, -1, 3], [7, 0, 5], [-23, 7, 7], [5, 7, 5], [-26, 14, 4], [-14, 15, 4], [4, 14, 3], [13, 16, 4], [-20, 21, 5], [4, 21, 3], [16, 22, 4],
];

export class Places {
  private readonly s: Scatter;
  private readonly L: Layout;
  private readonly land: Land;
  private readonly w: Stage;
  private k = 0;
  constructor(s: Scatter, L: Layout, land: Land) { this.s = s; this.L = L; this.land = land; this.w = new Stage(s); }
  private skin(shape: BuildingShape) { return mudSkin(1700 + this.k++, shape, 0xebe4da); }

  build() {
    this.caravanserai(true);
    this.cemetery(true);
    for (const e of [1, -1]) { this.checkpoint(e, true); this.fort(e, true); }
    this.village(true);
    this.camp(true);
    this.oilCamp(true);
    this.table();
    this.airfields();
    this.guns();
  }
  dress() {
    this.caravanserai(false);
    this.cemetery(false);
    for (const e of [1, -1]) { this.checkpoint(e, false); this.fort(e, false); this.tents(e); }
    this.village(false);
    this.camp(false);
    this.oilCamp(false);
    this.plane();
    this.convoys();
    this.pipeline();
    this.lines();
    this.wayside();
    this.stones();
    this.wild();
  }
  private caravanserai(build: boolean) {
    const q = new Stage(this.s, -412, 58, 0.36);
    if (build) {
      const o = { gap: 1, soft: 5, margin: 0.2 };
      q.house(RANGE, -9, -20, 0, o); q.house(RANGE_RUIN, 12, -20, 0, o);
      q.house(RANGE, -9, 20, PI, o); q.house(RANGE_RUIN, 13, 20, PI, o);
      q.house(RANGE, -26, 0, PI / 2, o); q.house(TOWER, -25, -20.5, 0, o); q.house(TOWER, -25, 20.5, 0, o);
      q.house(RANGE_RUIN, 27, -8, -PI / 2, o);
      q.crater(22, 8, 3.6); q.crater(4, 4, 3);
      return;
    }
    q.put('well', -4, -2); q.put('trough', -0.6, -2.4); q.put('spoil', 26, 12, 0.6); q.put('spoil', 32, 4, 2);
    q.put('cart', -14, 8, 0.4, { variant: 2 }); q.put('hulk', 10, -6, 2.6, { variant: 1 }); q.put('stall', -14, -12, 0);
    for (let k = 0; k < 9; k++) { q.put('jars', q.range(-20, 20), q.range(-14, 14)); q.put('wares', q.range(-20, 20), q.range(-14, 14)); }
    for (const [u, v] of [[-34, 14], [-36, -10], [38, 16], [6, 32], [-12, 31]] as const) q.palm(u, v);
    q.put('blacktent', 4, 38, 0.2); q.put('car', 42, -14, 0.7, { variant: 4 });
    q.line('mudwall', [[-31, 12], [-48, 12], [-48, -15], [-31, -15]], { keep: 0.84, variant: (k) => k % 3 });
    q.line('mudwall', [[-16, 25], [-16, 36], [-2, 36]], { keep: 0.8, variant: (k) => (k % 2 ? 2 : 0) });
    for (const [u, v, r] of [[-40, 8, 0], [-44, -9, PI / 2], [-19, 27, 0.1], [2, -26, 0.05]] as const) q.put('palmfence', u, v, r);
    for (const [u, v] of [[-31.5, 6], [-31.5, -7], [-14, -26], [0, 26], [-20, 26], [14, 27]] as const) { q.put('jars', u, v, q.range(0, 6)); q.crate(u + 1.9, v - 0.5); q.put('wares', u - 1.8, v + 0.4, q.range(0, 6)); }
    q.put('trough', -42, 2, PI / 2); q.put('haystack', -44, 6); q.put('cart', -37, -11, 1.1, { variant: 1 }); q.put('woodpile', -34, -26, 0.2); q.put('spoil', 4, 28, 0.4); q.put('spoil', -36, 26, 1.1);
    for (const [u, v] of [[-52, 6], [-44, 18], [-40, -20], [-20, -29], [22, -29], [20, 33]] as const) q.palm(u, v);
  }
  private cemetery(build: boolean) {
    const q = new Stage(this.s, GRAVES.x, GRAVES.z, GRAVES.yaw), { hx, hz } = GRAVES;
    if (build) { levelPlot(this.s.t, GRAVES, 30); q.house(TOMB, 0, -16, 0, { soft: 6, gap: 1 }); q.house(TOMB, 24, 8, -PI / 2, { soft: 6, gap: 1 }); return; }
    KIN.forEach(([u, v, n], k) => {
      const turn = 0.34 * (hash2(k, 1, 21) - 0.5), look = Math.floor(3 * hash2(k, 2, 21));
      let along = 0;
      for (let i = 0; i < n; i++) {
        const h = (m: number) => hash2(k * 16 + i, m, 22), child = h(1) < 0.2, step = (child ? 0.95 : 1.15) + 1.1 * h(2) ** 2;
        along += step;
        q.put('grave', u + along * Math.cos(turn), v + along * Math.sin(turn) + 0.9 * (h(3) - 0.5), 0.22 * (h(4) - 0.5), { force: true, margin: 0.5, variant: 4 + (h(5) < 0.7 ? look : Math.floor(3 * h(6))), scale: (child ? 0.66 : 0.9) + 0.16 * h(7) });
        along += step - 0.5;
      }
    });
    for (const [u0, v0, u1, v1] of [[-2.5, hz, -hx, hz], [-hx, hz, -hx, -hz], [-hx, -hz, hx, -hz], [hx, -hz, hx, hz], [hx, hz, 2.5, hz]] as const) q.wall(u0, v0, u1, v1, 0.96);
    for (const [u, v] of [[-22, -18], [12, 18], [-8, -20]] as const) q.palm(u, v);
  }
  private checkpoint(e: number, build: boolean) {
    const hw = this.L.highway.pts, i = hw.findIndex((p, k) => k > 0 && (e > 0 ? p.z >= 742 : p.z >= -742)), a = hw[i - 1], b = hw[i], q = new Stage(this.s, b.x, b.z, alongX(b.x - a.x, b.z - a.z) + (e > 0 ? 0 : PI));
    if (build) { q.house(POST, -4, 11, PI, { soft: 4, gap: 1 }); q.house(BUNKER, 16, -12, PI / 2, { soft: 4, gap: 1.5 }); q.house(BUNKER, -22, 15, PI / 2, { soft: 4, gap: 1.5 }); return; }
    for (const s of [1, -1]) for (const u of [-12, 12]) { q.put('teeth', u, s * 7.4, PI / 2); q.put('sandbags', u + 6 * s, s * 8.4, PI / 2, { variant: 1 }); q.put('barrel', u + 3, s * 6); }
    q.put('gate', 2, -6.5, PI / 2); q.put('sign', 24, 6.4, PI / 2, { variant: 1 }); q.put('sign', -24, -6.4, PI / 2, { variant: 2 });
    q.put('lorry', 28, 9, 0.2, { variant: 2 }); q.put('car', -30, -9, 0.4, { variant: 5 }); q.put('car', 34, -11, 2.4, { variant: 4 }); q.put('hulk', -44, 12, 0.5, { variant: 0 });
    q.put('tent', -12, 16, 0); for (let k = 0; k < 5; k++) q.crate(q.range(-18, 4), q.range(9, 20)); for (const u of [-6, 8]) q.put('lamp', u, 6, 0, { variant: 1 });
  }
  private fort(e: number, build: boolean) {
    for (const [x, z, a, big] of [[404, 926, 0.4, 1], [-372, 1072, 1.1, 0]] as const) {
      const q = new Stage(this.s, x * e, z * e, a + (e < 0 ? PI : 0));
      if (build) {
        const o = { soft: 5, gap: 2 };
        q.house(WATCH, 0, 0, 0, o);
        if (big) { q.house(WALL_LOW, 12, -4, 0, o); q.house(WALL_LOW, -12, 6, PI / 2, o); q.house(RUINS[1], 14, 9, 0, { ...o, skin: this.skin(RUINS[1]) }); }
        continue;
      }
      q.put('spoil', -9, -8, 0.4); q.put('spoil', 7, 16, 2); q.line('mudwall', [[-16, -14], [22, -14]], { keep: 0.6, variant: () => 2 });
      for (let k = 0; k < 4; k++) q.put('jars', q.range(-12, 14), q.range(-10, 14));
    }
  }
  private village(build: boolean) {
    const q = new Stage(this.s, -598, -446, 0.5);
    if (build) {
      for (const [u, v, r, h] of [[-30, -14, 0, 0], [-8, -16, 0, -1], [14, -18, 0, 1], [34, -12, -0.2, -2], [-28, 16, PI, -3], [-6, 14, PI, 4], [16, 15, PI, -1], [38, 14, PI, 0], [-52, 2, PI / 2, -2], [58, 2, -PI / 2, 1]] as const) { const shape = h < 0 ? RUINS[-h - 1] : HOUSES[h]; q.house(shape, u, v, r, { skin: this.skin(shape), soft: 4, gap: 1.2 }); }
      for (const [u, v, r] of [[2, 0, 3.4], [28, 2, 3], [-18, -34, 4]] as const) q.crater(u, v, r);
      return;
    }
    q.put('well', -16, 0); q.put('cart', 8, -4, 1, { variant: 2 }); q.put('hulk', 46, -30, 1.2, { variant: 1 }); q.put('bones', 60, 30);
    for (const [u, v, h, k] of [[-30, -32, 11, 9], [14, -36, 13, 10], [-6, 32, 12, 9], [36, 34, 13, 10]] as const) q.frame(u, v, q.range(-0.1, 0.1)).plot(h, k, { keep: 0.68 });
    for (const [u, v] of [[-36, 30], [22, 36], [-60, -20], [50, -20], [4, -34]] as const) q.palm(u, v, 0.9);
    for (let k = 0; k < 12; k++) q.put('jars', q.range(-50, 50), q.range(-26, 26));
  }
  private camp(build: boolean) {
    for (const [x, z, a] of [[352, 566, 0.5], [-392, -700, 2.2]] as const) {
      const q = new Stage(this.s, x, z, a);
      if (build) { this.s.t.level(x, z, 28, 62, 0.92); for (let k = 0; k < 2; k++) q.pit(k ? 34 : -34, 22, 0.4 - k); continue; }
      q.put('blacktent', -10, 0, 0.1, { variant: 1 }); q.put('blacktent', 5, -6, -0.2, { variant: 0 }); q.put('blacktent', 16, 5, 0.7, { variant: 0 });
      q.put('well', 0, 16); q.put('trough', 3.5, 17, 0.2); q.put('bones', -26, 14);
      q.line('palmfence', [[-22, -14], [-12, -17], [4, -17], [22, -10]], { keep: 0.9 });
      q.put('car', 24, -6, 0.8, { variant: 1 });
      for (let k = 0; k < 7; k++) { q.put('jars', q.range(-18, 20), q.range(-8, 12)); q.put('wares', q.range(-18, 20), q.range(-10, 12)); }
      q.put('woodpile', -20, 4, 1.2, { scale: 0.7 });
    }
  }
  private oilCamp(build: boolean) {
    for (const e of [1, -1]) {
      const q = new Stage(this.s, 640 * e, 512 * e, 0.3 + (e < 0 ? PI : 0));
      if (build) {
        q.house(BARRACK, -16, -12, 0, { soft: 5, gap: 1.5 }); q.house(BARRACK, 6, -12, 0, { soft: 5, gap: 1.5 }); q.house(WORKSHOP, 30, 4, -PI / 2, { soft: 5, gap: 1.5 }); q.house(TANK_RUST, -34, 8, 0, { soft: 5, gap: 1.5 });
        q.crater(4, 6, 3.6);
        continue;
      }
      q.put('derrick', -8, 24, 0.2);
      for (const [u, v, r] of [[10, 18, 0], [10, 23, 0], [10, 28, 0.05]] as const) q.put('woodpile', u, v, r, { stretch: [1.9, 1.7, 1.6] });
      q.put('lorry', 16, 2, 1.7, { variant: 1 }); q.put('lorry', -20, 2, 0.3, { variant: 2 }); q.put('watertank', 20, -22);
      for (let k = 0; k < 14; k++) q.put('barrel', q.range(-30, 34), q.range(-6, 34)); for (let k = 0; k < 8; k++) q.crate(q.range(-20, 20), q.range(-6, 34));
    }
  }
  private table() {
    const q = new Stage(this.s, -1650, 398, 0.7), o = { soft: 4, gap: 2 };
    q.house(TOWER, 0, 0, 0, o); q.house(WALL_LOW, 14, -8, PI / 2, o); q.house(WALL_LOW, -13, 5, PI / 2, o); q.house(RUINS[2], 6, 14, 0.2, { ...o, skin: this.skin(RUINS[2]) });
  }
  private plane() {
    for (const [x, z, a] of [[1046, 132, 0.5], [-1010, -118, 2.7]] as const) {
      const q = new Stage(this.s, x, z, a);
      q.put('planewreck', 0, 0, 0, { variant: 0 }); q.put('planewreck', 3, 10.5, 0.9, { variant: 1, stretch: [0.9, 0.5, 1] }); q.put('planewreck', -15, -3, -0.6, { variant: 2, stretch: [0.6, 1.5, 1] });
      for (let k = 0; k < 8; k++) q.crate(q.range(-26, 14), q.range(-12, 14)); q.put('barrel', 10, -5); q.put('bones', 14, 7);
    }
  }
  private convoys() {
    const { s, L } = this, along = (pts: readonly Pt[], from: number, to: number, step: number, seed: number) => {
      for (let i = Math.floor(pts.length * from), k = 0; i < pts.length * to; i += step, k++) {
        const a = pts[Math.max(0, i - 1)], b = pts[i], h = hash2(i, k, seed), q = new Stage(s, b.x, b.z, alongX(b.x - a.x, b.z - a.z)), v = (h > 0.5 ? 1 : -1) * (5.4 + 3 * hash2(k, i, seed));
        if (h < 0.3 || h > 0.86) q.put('lorry', 0, v, (h - 0.5) * 0.8, { variant: 2 }); else if (h < 0.5) q.put('car', 0, v, h * 3, { variant: 4 + (k & 1) }); else if (h < 0.66) q.put('hulk', 0, v * 1.2, h * 5); else q.put('barrel', 0, v);
      }
    };
    along(L.caravan.pts, 0.12, 0.8, 7, 31);
    along(L.refinery.pts, 0.1, 0.62, 8, 33);
    along(L.highway.pts, 0.24, 0.42, 9, 35);
    along(L.highway.pts, 0.58, 0.76, 9, 37);
    for (const [k, p] of L.pistes.entries()) if (k < 6) along(p.pts, 0.12, 0.9, 26, 41 + k);
  }
  private pipeline() {
    const { w } = this, laid = (pts: readonly (readonly [number, number])[]) => { w.line('pipe', pts, { keep: 0.96, variant: (k) => (k % 23 === 11 ? 2 : 0), gap: 2.4, slope: 0.42, shore: -3 }); };
    laid([[880, -190], [1010, -128], [1190, -60], [1400, 60], [1640, 240], [1860, 420]]);
    laid([[560, -250], [470, -280], [372, -262], [262, -236]]);
    laid([[700, -372], [640, -520], [470, -640], [250, -760], [60, -900]]);
    laid([[742, -92], [700, 40], [660, 200], [560, 330], [420, 440]]);
  }
  private wayside() {
    const { s, L } = this;
    let n = 0;
    for (const r of [L.highway, L.refinery, ...L.trails]) s.beside(r, { off: 11, gap: 96, sides: [1, -1], put: (x, z, yaw, side) => {
      if (Math.max(Math.abs(x), Math.abs(z)) > 1720 || (side < 0 && hash2(n, 3, 91) < 0.5)) return false;
      const q = new Stage(s, x, z, yaw + (side > 0 ? 0 : PI));
      if (s.t.edge(x, z) < 6 || !s.free(x, z, yaw, 6, 4, 3) || s.t.slope(x, z) > 0.3 || s.t.tag[s.t.cell(x, z)] === TAG.town) return false;
      this.scene(q, n++ % 9);
      return true;
    } });
  }
  private scene(q: Stage, kind: number) {
    const { s } = this, grow = (n: number, r: number) => { for (let k = 0; k < n; k++) { const p = q.at(q.range(-r, r), q.range(-r * 0.6, r)); if (s.claim(p.x, p.z, 0, 0.5, 0.5, { gap: 2, margin: 0.2, shore: 1 })) s.plant(k % 4 ? 'scrub' : 'bush', p.x, p.z, { scale: q.range(0.6, 1.4) }); } };
    const boulder = (u: number, v: number, r: number) => { const p = q.at(u, v); if (s.claim(p.x, p.z, 0, r * 0.8, r * 0.8, { gap: 2, margin: 0.2, shore: 1 })) s.add({ kind: 'rock', x: p.x, z: p.z, yaw: q.range(0, 6), half: [r * q.range(0.9, 1.3), r * q.range(0.6, 0.9), r], crushT: r > 1.4 ? Infinity : 30, hp: r > 1.4 ? Infinity : 3, variant: q.int(10) }); };
    if (kind === 0) { boulder(0, 0, 2.1); boulder(3.4, 1.2, 1.2); boulder(-2.8, 1.8, 0.9); boulder(1, 3.6, 0.7); grow(6, 9); }
    else if (kind === 1) { q.put('hulk', 0, 2, q.range(0, 6)); q.put('barrel', 4, 0); q.put('barrel', -4, 3); q.crate(4.6, 3); grow(3, 9); }
    else if (kind === 2) { const p = q.at(0, 2); if (s.claim(p.x, p.z, 0, 0.8, 0.8, { gap: 2 })) s.plant('acacia', p.x, p.z, { scale: q.range(1, 1.4) }); boulder(3, 4, 1); q.put('bones', -4, 0, q.range(0, 6)); grow(8, 11); }
    else if (kind === 3) { q.line('mudwall', [[-8, 0], [4, 0]], { keep: 0.9, variant: (k) => (k % 2 ? 2 : 1) }); q.line('mudwall', [[-8, 0.6], [-8, 9]], { keep: 0.9, variant: () => 2 }); q.put('spoil', 2, 6, q.range(0, 6)); q.put('jars', -5, 3); grow(4, 10); }
    else if (kind === 4) { q.put('shrine', -5, -3, 0, { variant: 1 }); q.put('lorry', 1, 2, q.range(-0.5, 0.5), { variant: 2 }); q.put('barrel', 6, 1); grow(4, 9); }
    else if (kind === 5) { for (const u of [-5, 0, 5]) q.put('palmfence', u, 1 + Math.abs(u) * 0.2, q.range(-0.1, 0.1)); boulder(-1, 5, 1.6); grow(7, 10); }
    else if (kind === 6) { q.put('sandbags', -1.7, 0, 0, { variant: 1 }); q.put('sandbags', 1.7, 0, 0, { variant: 0 }); q.put('sandbags', -4, 2, 1.2); q.put('fieldgun', 0, 3.6, PI / 2); q.crate(4, 4); q.crate(5, 2.4); grow(3, 9); }
    else if (kind === 7) { q.put('car', 0, 1, q.range(0, 6), { variant: 5 }); q.put('sign', -6, -3, 0, { variant: 2 }); q.put('sign', 7, -3, 0, { variant: 2 }); boulder(4, 5, 1.5); grow(5, 9); }
    else { q.put('trough', 0, 0); q.put('well', -3, 1.5); q.put('cart', 4.5, 2.5, q.range(0, 6), { variant: 2 }); q.put('spoil', -4, 7, q.range(0, 6)); grow(5, 10); }
  }
  private lines() {
    const { s, L } = this, set = (x: number, z: number, yaw: number) => {
      if (!s.claim(x, z, 0, 0.2, 0.2, { gap: 2, margin: 0.3, shore: 3 })) return false;
      s.add({ kind: 'pole', x, z, yaw: yaw + PI / 2, half: [0.16, 4, 0.16], crushT: 6, hp: 0.4 });
      return true;
    };
    s.beside(L.highway, { off: 7, gap: 46, sides: [1], put: set });
    s.beside(L.refinery, { off: 6, gap: 44, sides: [-1], to: 0.55, put: set });
    s.beside(L.caravan, { off: 6, gap: 46, sides: [-1], put: set });
    let last: Pt | null = null;
    for (let k = 0; k <= 26; k++) {
      const x = -1980 + k * 150, z = -960 + 0.24 * k * 150 + 26 * Math.sin(k * 0.7);
      if (x > 640) break;
      const yaw = last ? alongX(x - last.x, z - last.z) : 0;
      last = { x, z };
      this.w.put('pylon', x, z, yaw + PI / 2, { gap: 3 });
    }
  }
  private tents(e: number) {
    for (const p of this.s.plan.spawns[e > 0 ? 'blue' : 'red'].ground) {
      const q = new Stage(this.s, p.x, p.z, e > 0 ? 0 : PI);
      for (const [u, v] of [[-48, 30], [-52, 42], [48, 34], [54, 46], [-46, 54]] as const) q.put('tent', u, v, q.range(-0.4, 0.4));
      for (const [u, v, r] of [[50, 8, 1.4], [-50, 12, 1.7]] as const) q.put('lorry', u, v, r, { variant: q.int(2) });
      for (let k = 0; k < 12; k++) { const a = q.range(0.2, 2.94), r = q.range(46, 66); q.crate(Math.cos(a) * r, Math.sin(a) * r); }
      for (let k = 0; k < 8; k++) q.put('barrel', q.range(-60, 60), q.range(46, 60));
      for (const u of [-44, -30, 30, 44]) { q.put('sandbags', u, -48, 0, { variant: 1 }); q.put('sandbags', u + 3.3, -48, 0); }
      q.put('fieldgun', -37, -54, PI / 2, { variant: 0 }); q.put('fieldgun', 37, -54, PI / 2, { variant: 1 });
    }
  }
  private guns() {
    for (const e of [1, -1]) for (const [x, z, a] of [[-300, 412, PI], [-470, 300, PI - 0.3], [40, 520, PI], [330, 262, PI + 0.3], [560, 160, PI + 0.4], [900, 170, PI + 0.2], [-840, 640, PI], [940, 420, PI], [-140, 330, PI], [170, 330, PI], [-560, 640, PI], [520, 900, PI], [1090, -10, PI + 0.5], [-1140, 560, PI - 0.4]] as const) this.w.pit(x * e, z * e, a + (e < 0 ? PI : 0));
    for (let k = 0; k < 90; k++) { const a = this.w.range(0, 6.28), r = this.w.range(180, 900); this.w.crater(Math.cos(a) * r, Math.sin(a) * r, this.w.range(2, 5)); }
  }
  private airfields() {
    const { s } = this;
    for (const e of [1, -1]) {
      const x0 = RUNWAY.x * e, z0 = RUNWAY.z * e, q = new Stage(s, x0, z0, e > 0 ? 0 : PI), o = { force: true, shore: 0 };
      for (let k = 0; k < 3; k++) q.house(HANGAR, 156, (k - 1) * 74, -PI / 2, o);
      q.house(CONTROL, 118, 176, -PI / 2, o); q.house(BARRACK, 160, 172, 0, o); q.house(BARRACK, 184, 172, 0, o);
      for (let k = 0; k < 4; k++) q.house(TANK_RUST, 212, -60 + k * 19, 0, o);
    }
  }
  private stones(): void {
    const { s, land, L } = this, rng = s.rng, rock = (x: number, z: number, r: number): void => {
      const half: [number, number, number] = [r * rng.range(0.8, 1.25), r * rng.range(0.55, 1), r * rng.range(0.8, 1.2)], big = r > 1.5;
      if (!s.claim(x, z, 0, half[0] * 0.8, half[2] * 0.8, { gap: 1.6, margin: 0.2, shore: 0 })) return;
      s.add({ kind: 'rock', x, z, yaw: rng.range(0, 6.28), half, crushT: big ? Infinity : r > 0.8 ? 34 : 12, hp: big ? Infinity : 3, solid: r > 0.7, variant: rng.int(10) });
    };
    for (let k = 0; k < 2600; k++) {
      const x = rng.range(-1880, 1300), z = rng.range(-1850, 1850), t = s.t.slope(x, z), h = L.hamada(x, z), w = L.wadi.dist(x, z), foot = smooth(420, 240, Math.hypot(x + 1500, z - 440)), want = 0.55 * foot + 0.32 * h + 0.5 * h * smooth(0.12, 0.35, t) + 0.35 * smooth(60, 20, w) + 0.04;
      if (land.sand(x, z) > 0.12 || rng.next() > want) continue;
      const r = rng.range(0.4, 1.1) + (rng.next() < 0.22 + 0.3 * foot ? rng.range(0.6, 2.4) : 0);
      rock(x, z, r);
      if (r > 1.4) for (let i = 0; i < 3; i++) rock(x + rng.range(-5, 5), z + rng.range(-5, 5), rng.range(0.35, 0.9));
    }
  }
  private wild() {
    const { s, land, L } = this, rng = s.rng, set = (kind: PlantKind, x: number, z: number, scale: number, r = 0.5) => { if (s.claim(x, z, 0, r, r, { gap: 1.2, margin: 0.3, shore: 1, slope: 0.4 })) s.plant(kind, x, z, { scale }); };
    for (let k = 0; k < 9000 && s.props.length < 21500; k++) {
      const x = rng.range(-1890, 1890), z = rng.range(-1890, 1890), i = Math.round(x / 90), j = Math.round(z / 90), patch = hash2(i, j, 61), sand = land.sand(x, z), tag = s.t.tag[s.t.cell(x, z)], w = L.wadi.dist(x, z);
      if (tag !== TAG.none || PANS.some((p) => Math.hypot(x - p.x, z - p.z) < p.r)) continue;
      const near = smooth(1900, 700, Math.hypot(x, z)), want = (sand > 0.5 ? 0.05 : sand > 0.1 ? 0.34 : 0.2) * (0.3 + 1.4 * patch) * (0.4 + 0.6 * near) + 0.5 * smooth(70, 25, w);
      if (rng.next() > want) continue;
      const tree = rng.next() < (w < 60 ? 0.3 : sand < 0.1 ? 0.055 : 0.012);
      if (tree) set('acacia', x, z, rng.range(0.7, 1.35), 0.8);
      else for (let n = 1 + rng.int(4); n > 0; n--) set(rng.next() < 0.86 ? 'scrub' : 'bush', x + rng.range(-5, 5), z + rng.range(-5, 5), rng.range(0.55, 1.35));
    }
  }
}
