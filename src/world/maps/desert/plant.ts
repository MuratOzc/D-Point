import type { Scatter } from '../../design/scatter.ts';
import { PLANT, type Layout } from './layout.ts';
import { BARRACK, CONTROL, HOUSES, SHED, TANK, TANK_BURNT, TANK_RUST, WORKSHOP } from './shapes.ts';
import { PI, Stage } from './stage.ts';

export class Plant {
  private readonly q: Stage;
  private readonly s: Scatter;
  private readonly L: Layout;
  constructor(s: Scatter, L: Layout) { this.s = s; this.L = L; this.q = new Stage(s, PLANT.x, PLANT.z, PLANT.a); }

  build() {
    const { q } = this, o = { gap: 1.5, soft: 5 };
    for (const [u, v, k] of [[82, -62, 0], [114, -62, 0], [82, -96, 1], [116, -97, 0], [92, 44, 1], [119, 48, 0], [118, 82, 2], [88, 76, 1]] as const) {
      const shape = [TANK, TANK_RUST, TANK_BURNT][k];
      if (q.house(shape, u, v, 0.4 * u, { ...o, soft: 3 })) q.bund(u, v, shape.half[0] + 3.6, shape.half[2] + 3.6, 1.35);
    }
    q.house(SHED, -96, 44, PI / 2, o);
    q.house(SHED, -96, 86, PI / 2, o);
    q.house(WORKSHOP, -56, 74, PI, o);
    q.house(CONTROL, -62, -46, 0, o);
    q.house(WORKSHOP, -106, -52, PI / 2, o);
    for (const [u, v, r] of [[-10, 104, 0], [14, 104, 0], [-10, 118, PI], [14, 118, PI], [40, 110, PI / 2]] as const) q.house(BARRACK, u, v, r, { ...o, gap: 1 });
    q.house(HOUSES[0], -36, 112, PI / 2, o);
    q.house(TANK_RUST, -118, -96, 0, o);
    q.house(TANK_RUST, -98, -98, 0, o);
    for (const [u, v, r] of [[26, 34, 4.2], [-30, 28, 3.4], [44, -24, 3.8], [-14, -30, 3], [60, 12, 4.4], [-60, 14, 3.6], [8, 62, 3.8]] as const) q.crater(u, v, r);
    for (const [u, v, r] of [[-140, 6, -PI / 2], [138, -8, PI / 2], [10, 138, 0], [-46, -136, PI]] as const) q.pit(u, v, r);
  }

  dress() {
    this.units();
    this.pipes();
    this.yard();
    this.edge();
    this.wells();
  }
  private units() {
    const { q } = this;
    for (const [u, v, k, sc] of [[-20, -82, 0, 1.12], [-9, -80, 1, 0.92], [2, -83, 2, 0.7], [16, -80, 1, 0.82], [28, -84, 0, 0.62]] as const) q.put('column', u, v, 0, { variant: k, stretch: [1, sc, 1] });
    for (const [u, v, r] of [[-22, -66, 0], [-8, -66, 0], [30, -66, PI / 2], [42, -84, PI / 2], [44, -66, PI / 2], [-40, -84, PI / 2], [-40, -98, PI / 2]] as const) q.put('vessel', u, v, r);
    for (const [u, v] of [[8, -66], [18, -66], [-30, -72], [36, -98], [6, -98], [-16, -100], [56, -80]] as const) q.put('valves', u, v, PI * 0.5 * q.int(4));
    q.put('flare', 134, -122, 0);
    q.put('flare', -134, -122, 0);
    q.put('flare', 58, -122, 0, { stretch: [1, 0.8, 1] });
    q.put('watertank', -62, 100);
    q.put('watertank', -128, -66);
    q.put('derrick', -140, 112, 0.3);
  }
  private pipes() {
    const { q } = this;
    for (const [u, v, turn, length] of [[4, -48, 0, 104], [-46, -10, PI / 2, 60], [60, -22, PI / 2, 52], [32, 26, 0, 56]] as const) q.hang({ kind: 'piperack', length, width: 4.4, thick: 1.9, piece: 13, hp: 3 }, u, v, turn, 6.6);
    q.line('pipe', [[60, -120], [60, -52]], { keep: 1, variant: () => 1 });
    q.line('pipe', [[64, -36], [128, -36]], { keep: 0.95, variant: () => 0 });
    q.line('pipe', [[70, 24], [132, 24]], { keep: 0.95, variant: (k) => (k === 5 ? 2 : 0) });
    q.line('pipe', [[-86, -112], [-54, -112], [48, -112], [130, -112]], { keep: 0.96, variant: () => 1 });
  }
  private yard() {
    const { q } = this;
    for (const [u, v, turn, k] of [[-36, 14, 0.2, 0], [-28, 22, 0.25, 1], [22, -14, 1.2, 2], [-70, 36, 1.5, 0], [-70, 28, 1.6, 2], [-74, 92, 0, 1], [40, 62, 0.7, 2]] as const) q.put('lorry', u, v, turn, { variant: k });
    for (const [u, v, turn, k] of [[16, 16, 0.9, 0], [-16, -18, 2.4, 1], [48, 40, 2.2, 0], [-120, 20, 0.6, 2]] as const) q.put('hulk', u, v, turn, { variant: k });
    for (const [u, v] of [[-24, -8], [24, 8], [-6, 30], [38, 6], [-46, 30], [6, -20], [-4, 46], [52, -6]] as const) this.stack(u, v);
    for (const [u, v, turn] of [[-34, -26, 0.3], [30, -34, -0.2], [-20, 40, 1.4], [42, 22, 1.7], [0, 26, 0.1], [-52, 2, 1.5], [12, 40, 0]] as const) { q.put('sandbags', u, v, turn, { variant: 1 }); q.put('sandbags', u + Math.cos(turn) * 3.3, v - Math.sin(turn) * 3.3, turn, { variant: 0 }); }
    for (const [u, v] of [[-76, -30], [-44, 48], [20, 88], [-20, 92], [64, 60], [-126, 60], [-82, 8]] as const) q.put('spoil', u, v, q.range(0, 6));
    for (const [u, v, turn] of [[-130, -2, PI / 2], [-130, 14, PI / 2], [130, -4, PI / 2], [130, 12, PI / 2]] as const) q.put('teeth', u, v, turn);
    for (const u of [-112, -76, -40, 40, 76, 112]) q.put('lamp', u, 7, 0, { variant: 1 });
    for (let k = 0; k < 26; k++) q.put('barrel', q.range(-120, 125), q.range(-105, 120));
    for (let k = 0; k < 16; k++) q.crate(q.range(-110, 60), q.range(-40, 120));
  }
  private stack(u: number, v: number) {
    const { q } = this, f = q.frame(u, v, q.range(-0.5, 0.5));
    if (q.chance(0.5)) { f.put('woodpile', 0, 0, 0, { stretch: [1.7, 1.5, 1.5] }); f.put('barrel', 4, 0.6); f.put('barrel', 4.4, -0.4); return; }
    for (const [a, b] of [[-1.7, 0], [0, 0], [1.7, 0.2], [-0.6, 1.7]] as const) f.crate(a, b, 0.8, 0);
    for (let k = 0; k < 4; k++) f.put('barrel', -3.2 - (k % 2) * 0.7, -0.6 + (k >> 1) * 0.7);
  }
  private edge() {
    const { q } = this, U = 146, V = 128;
    q.line('mudwall', [[-U, -V], [U, -V], [U, V], [-U, V], [-U, -V]], { keep: 0.78, variant: () => 3, gap: 3, stretch: [1, 1.15, 1] });
  }
  private wells() {
    const { L, s, q } = this;
    for (const [k, w] of L.wells.entries()) {
      const f = new Stage(s, w.x, w.z, 0.4 + k * 0.9);
      f.put('pumpjack', 0, 0);
      f.put('valves', 6.4, 2.2, 0.2);
      f.put('watertank', -8, 8, 0, { stretch: [1.2, 0.5, 1.2] });
      f.line('pipe', [[8, 2], [26, 6]], { keep: 1, variant: () => 1 });
      for (let i = 0; i < 6; i++) f.put('barrel', q.range(-12, 12), q.range(-12, 12));
      f.crate(q.range(6, 9), q.range(-8, -5));
      if (k % 3 === 0) f.put('car', -5, -9, 0.8, { variant: 4 + (k & 1) });
    }
  }
}
