import { hash2 } from '../../terrain/noise.ts';
import type { Scatter } from '../../design/scatter.ts';
import type { BuildingShape } from '../../structures/index.ts';
import { TAG } from './land.ts';
import { poolAt, type Layout } from './layout.ts';
import { HOUSES, RUINS, TOMB, WATCH, mudSkin } from './shapes.ts';
import { PI, Stage, type Stuff } from './stage.ts';

const PLOTS: readonly (readonly [number, number, number, number, number])[] = [
  [52, -66, 17, 13, 0.1], [54, -104, 16, 15, 0.16], [22, -112, 13, 15, 0.1], [-20, -98, 16, 14, -0.1], [-22, -134, 15, 14, -0.05], [60, 62, 17, 14, -0.12], [58, 98, 16, 14, -0.18],
  [22, 96, 14, 15, -0.06], [-12, 92, 14, 14, 0], [24, 134, 16, 14, -0.1], [-18, 128, 15, 14, 0.06], [96, -78, 14, 15, 0.2], [98, 70, 14, 16, -0.2],
  [-134, -96, 15, 16, 0.08], [-132, -56, 15, 15, 0.05], [-138, 70, 15, 15, -0.1], [-140, 108, 15, 16, -0.12], [-166, -76, 11, 15, 0.1], [-172, 88, 11, 15, -0.1], [-150, 34, 12, 12, 0],
];

const HOMES: readonly (readonly [number, number, number, number])[] = [[46, -30, PI, 0], [58, -30, PI, 1], [70, -31, PI, 0], [84, -30, PI, 4], [84, 18, 0, 1], [72, 17, 0, 0], [98, 16, 0.1, 3], [46, 26, 0, 8], [30, -42, -PI / 2, 1], [28, 48, PI / 2, 0], [-30, -52, 0.1, 0], [-28, 52, PI, 1], [-112, 20, PI / 2, 0], [-110, -22, PI / 2, 1], [-122, -26, PI / 2, 4]];

export class Oasis {
  private readonly q: Stage;
  private readonly L: Layout;
  private k = 0;
  constructor(s: Scatter, L: Layout) { this.L = L; this.q = new Stage(s, -712, 230, 0); }

  build() {
    const { q } = this, place = (shape: BuildingShape, u: number, v: number, r: number) => q.house(shape, u, v, r, { skin: mudSkin(900 + this.k++, shape, 0xeee8e0), soft: 4, gap: 1.2 });
    for (const [u, v, r, h] of HOMES) place(HOUSES[h], u, v, r);
    for (const [u, v, r, h] of [[112, -34, 0.3, 0], [-124, 34, 1.7, 1], [6, 62, 0, 2]] as const) place(RUINS[h], u, v, r);
    q.house(TOMB, 64, -152, PI, { soft: 8 });
    q.house(WATCH, -168, 8, PI / 2, { soft: 6 });
    for (const p of PLOTS) q.s.t.rect(q.x + p[0], q.z + p[1], p[4], p[2], p[3], 3, (y, out, _u, _v, c) => { if (out < 0.5 && q.s.t.tag[c] === TAG.none) q.s.t.tag[c] = TAG.garden; return y; });
    for (const [u, v, r] of [[14, -18, 3.4], [-24, 26, 4], [30, 14, 3], [-6, -44, 3.6], [96, -8, 3.2]] as const) q.crater(u, v, r);
    for (const [u, v, r] of [[-36, 150, 0.1], [-40, -166, PI], [130, 22, PI / 2], [122, -52, PI / 2 + 0.3]] as const) q.pit(u, v, r);
  }

  dress() {
    this.square();
    this.homes();
    this.gardens();
    this.groves();
    this.banks();
  }
  private square() {
    const { q } = this;
    q.put('well', 12, 12, 0.3);
    q.put('trough', 15.5, 14, 0.3);
    for (const [u, v, r, k] of [[-8, -12, 0.4, 0], [24, -20, 1.3, 1], [-18, 10, 1.6, 0], [6, 32, 0.1, 1], [-14, -34, 0.2, 0], [34, 4, 1.5, 0], [20, 32, 0.2, 1]] as const) { q.put('sandbags', u, v, r, { variant: k }); q.put('sandbags', u + Math.cos(r) * 3.3, v - Math.sin(r) * 3.3, r); }
    for (const [u, v, r, k] of [[22, -4, 0.8, 0], [-12, 24, 2.2, 1], [40, -14, 0.2, 2]] as const) q.put('hulk', u, v, r, { variant: k });
    for (const [u, v, r, k] of [[60, -14, 0.1, 2], [104, 4, -0.2, 0]] as const) q.put('lorry', u, v, r, { variant: k });
    for (const [u, v, r] of [[0, -26, 0.5], [30, 22, 2], [-24, -20, 1], [44, 8, 0.2], [-4, 40, 1.4]] as const) q.put('spoil', u, v, r);
    for (const [u, v] of [[52, -18], [58, 6], [78, 6], [90, -18], [40, -26], [-104, 8]] as const) { q.put('cart', u, v, q.range(0, 6)); q.put('wares', u + 3.4, v + 1.5, q.range(0, 6)); q.put('jars', u - 3.2, v + 1.2, q.range(0, 6)); }
    for (const [u, v] of [[64, -20], [70, -20], [76, -20]] as const) q.put('stall', u, v, PI);
    for (const [u, v, r] of [[46, -10, 0.2], [-22, -4, 1.2], [38, 34, 1.5], [12, -36, 0.4], [-30, 38, 0.3]] as const) q.line('mudwall', [[u - 6 * Math.cos(r), v + 6 * Math.sin(r)], [u + 6 * Math.cos(r), v - 6 * Math.sin(r)]], { keep: 0.9, variant: () => q.int(4) % 3, stretch: [1, 0.8, 1] });
  }
  private homes() {
    HOMES.forEach(([u, v, r, h], k) => {
      const f = this.q.frame(u, v, r), [hx, , hz] = HOUSES[h].half, lean = (kind: Stuff, a: number, b: number, turn = f.range(0, 6)) => { const p = f.at(a, b); if (f.s.t.edge(p.x, p.z) > 1.6) f.put(kind, a, b, turn, { force: true, margin: 0 }); };
      for (const side of [1, -1]) {
        const x = side * (hx + 0.75);
        lean('jars', x, f.range(-hz + 1, -0.5));
        lean(this.k++ % 2 ? 'woodpile' : 'bench', x, f.range(1, hz - 1), PI / 2);
      }
      lean('wares', hx * 0.55, hz + 1);
      lean('jars', -hx + 0.8, hz + 0.9);
      lean('jars', f.range(-2, 2), -hz - 0.9);
      if (k % 3) f.line('mudwall', [[-hx, hz + 7], [-hx - 6, hz + 7], [-hx - 6, -hz], [-hx, -hz]], { keep: 0.92, variant: () => f.int(4) % 3, stretch: [1, 0.72, 1] });
      f.palm(hx + 2.4, -hz + 1, f.range(0.7, 1.1)); f.palm(-hx - 2.6, hz - 1, f.range(0.7, 1.1));
      if (k % 2) f.put('palmfence', hx + 2.5, hz + 1.5, f.range(-0.1, 0.1)); else f.put('cart', hx + 3, hz + 2, f.range(0, 6), { variant: k % 3 });
    });
  }
  private gardens() {
    const { q } = this;
    PLOTS.forEach(([u, v, hu, hv, a], k) => {
      const f = q.frame(u, v, a);
      f.plot(hu, hv, { keep: 0.86, open: k % 4 === 1 ? [k % 3] : [] });
      const rows = Math.floor((hu * 2 - 5) / 6.4), cols = Math.floor((hv * 2 - 5) / 6.4);
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
        const x = (i - (rows - 1) / 2) * 6.4 + f.range(-1, 1), y = (j - (cols - 1) / 2) * 6.4 + f.range(-1, 1);
        if (f.chance(0.82)) f.palm(x, y, f.range(0.75, 1.3)); else this.low(f, x, y);
        if (f.chance(0.5)) this.low(f, x + 3.2, y + f.range(-1, 1));
      }
      if (k % 3 === 0) f.put('jars', f.range(-6, 6), f.range(-6, 6));
      if (k % 5 === 2) f.put('well', hu - 4, hv - 4);
      if (k % 4 === 0) f.put('cart', f.range(-4, 4), f.range(-4, 4), f.range(0, 6), { variant: f.int(3) });
    });
  }
  private low(f: Stage, u: number, v: number) {
    const p = f.at(u, v), kind = (['olive', 'bush', 'vine', 'bush', 'agave'] as const)[f.int(5)];
    if (f.s.claim(p.x, p.z, 0, 0.5, 0.5, { gap: 1, margin: 0.3, shore: 0.5 })) f.s.plant(kind, p.x, p.z, { scale: f.range(0.7, 1.05) });
  }
  private groves() {
    const { q, L } = this;
    for (let v = -400; v < 420; v += 6.4) for (let u = -260; u < 170; u += 6.4) {
      const i = Math.round(u / 6.4), j = Math.round(v / 6.4), x = q.x + u + 5.4 * (hash2(i, j, 71) - 0.5), z = q.z + v + 5.4 * (hash2(i, j, 72) - 0.5), pool = poolAt(x, z), bank = Math.abs(L.wadi.dist(x, z) - L.bed(x, z)), near = Math.hypot(u, v);
      if (near < 52 && hash2(i, j, 74) > 0.12) continue;
      const want = Math.max(0.9 * Math.exp(-(((pool - 8) / 26) ** 2)), 0.62 * Math.exp(-((bank / 26) ** 2)) * Math.exp(-((v / 330) ** 2)), 0.3 * Math.exp(-((near / 150) ** 4)));
      if (hash2(i, j, 73) < want && pool > -0.3) q.palm(x - q.x, z - q.z, q.range(0.6, 1.3), 1.2);
    }
  }
  private banks() {
    const { q, L } = this, s = q.s;
    for (let k = 0; k < 700; k++) {
      const x = q.x + q.range(-150, 20), z = q.z + q.range(-240, 180), pool = poolAt(x, z);
      if (pool < 0.4 || pool > 34 || q.s.rng.next() < pool / 44 || !s.claim(x, z, 0, 0.5, 0.5, { gap: 1, margin: 0.2, shore: -1 })) continue;
      s.plant(pool < 6 ? 'bush' : q.chance(0.5) ? 'scrub' : 'bush', x, z, { scale: q.range(0.6, 1.2) });
    }
    for (const [u, v, r] of [[-54, -96, 1.3], [-50, 34, 1.7], [-56, 90, 1.5]] as const) q.put('trough', u, v, r);
  }
}
