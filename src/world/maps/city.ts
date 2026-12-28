import { clamp, lerp, smooth, type MapSize } from '../terrain/grid.ts';
import { Noise } from '../terrain/noise.ts';
import { live, type Habits } from '../props/lived.ts';
import type { MapRecipe } from '../design/recipe.ts';
import { camps } from './camps.ts';
import { Town } from './city/build.ts';
import { cover } from './city/cover.ts';
import { Dresser } from './city/dress.ts';
import { Plots } from './city/plots.ts';
import { wideOf } from './city/wide.ts';
import { BED, Layout, QUAY, STRIP, TAG, WATER, riverOf } from './city/layout.ts';

const LIVED: Habits = { street: { bicycle: 0.05, dustbin: 0.04, cafe: 0.14, newsstand: 0.06, flowerbox: 0.05 }, yard: { dustbin: 0.08, bicycle: 0.05, ladder: 0.03 }, open: { laundry: 0.25, handpump: 0.04 } };

const SIZE: MapSize = { ground: 660, air: 7000, core: 896, cell: 1, cover: 2, nav: 8 };

export const recipe: MapRecipe = {
  id: 'city',
  seed: 21,
  size: SIZE,
  water: WATER,
  design(plan) {
    const n = new Noise(plan.seed), L = new Layout(plan), { canal } = L, town = { it: null as Town | null, plots: null as Plots | null };
    const river = riverOf(canal);
    const relief = (x: number, z: number): number => {
      const r = Math.hypot(x, z), d = Math.max(0, river(x, z)), flat = QUAY + 7.5 * smooth(40, 520, d) * (0.8 + 0.4 * n.n(x / 330, z / 330)), out = smooth(700, 5200, r);
      const y = flat + out * (26 * smooth(100, 1500, d) + 90 * smooth(400, 3200, d) * (0.45 + n.fbm(x / 1700, z / 1700, 4)) + 340 * smooth(6500, 14000, r) * n.ridged(x / 5200, z / 5200, 4));
      return canal.half(z) > 20 ? lerp(-3.2, y, smooth(-6, 26, river(x, z))) : y;
    };
    return {
      rough: 0.35,
      erosion: { near: 6000, strength: 0.5 },
      relief,
      far: (x, z, y) => {
        const k = (1 - smooth(220, 620, Math.abs(x))) * (1 - smooth(720, 1250, Math.abs(Math.abs(z) - STRIP.z)));
        return lerp(y, STRIP.y, k);
      },
      sculpt: (t) => {
        for (const p of [...plan.spawns.blue.ground, ...plan.spawns.red.ground]) t.level(p.x, p.z, 44, 74, 0.96);
        for (const h of L.heaps) t.rect(h.x, h.z, h.yaw, h.hx, h.hz, 3, (y, _out, u, v, o) => {
          const r = Math.hypot(u / h.hx, v / h.hz), k = clamp(1 - r, 0, 1);
          if (k > 0) t.tag[o] = TAG[h.kind];
          return y + h.h * Math.min(1, k * 1.7) * (0.86 + 0.14 * n.n((h.x + u) / 7, (h.z + v) / 7));
        });
      },
      finish: (t) => {
        const { n: N, cell, half } = t.g;
        for (let j = 0; j < N; j++) {
          const z = j * cell - half, cx = canal.x(z), h = canal.half(z);
          if (h > 20) continue;
          for (let i = Math.max(0, Math.floor((cx - h - 14 + half) / cell)), e = Math.min(N - 1, Math.ceil((cx + h + 14 + half) / cell)); i <= e; i++) {
            const x = i * cell - half, d = Math.abs(canal.off(x, z)) - h, o = j * N + i, y = t.core[o], quay = Math.max(y, lerp(QUAY, y, smooth(3, 13, d)));
            t.core[o] = lerp(BED - 0.3 * n.n(x / 9, z / 9) - 0.25 * smooth(0, -8, d) + 0.5 * smooth(-3.5, 0, d) * (0.5 + n.n(x / 14, z / 14)), quay, clamp(d - 1, 0, 1));
          }
        }
        for (const r of L.ramps) {
          const p = r.pts, s0 = 14, run = (QUAY - BED) / 0.15;
          let len = 0;
          for (let i = 1; i < p.length; i++) len += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z);
          t.along(p, 5.2, (y, d, _side, s) => {
            const m = r.through ? Math.min(s, len - s) : s, top = lerp(QUAY, y, 1 - smooth(0, 8, m)), h = m < s0 ? top : Math.max(BED + 0.1, QUAY - (m - s0) * ((QUAY - BED) / run));
            return lerp(h, y, smooth(3.3, 5.2, d));
          });
        }
      },
      shore: river,
      wide: wideOf(n, canal, plan.seed, relief),
      build: (s) => { town.it = new Town(s, L); town.it.build(); town.plots = new Plots(s, L); town.plots.lay(town.it); },
      cover: (c) => cover(c, L, n),
      woodFar: (x, z, y) => {
        const out = smooth(1500, 2100, Math.hypot(x, z)), low = 1 - smooth(420, 620, y), dry = out && low && smooth(10, 80, river(x, z));
        return dry && smooth(0.08, 0.35, n.fbm(x / 900, z / 900, 4)) * out * low * dry;
      },
      dress: (s) => { new Dresser(s, L, town.it!, town.plots!).run(); camps(s); live(s, LIVED); },
      scenery: { kinds: ['baretree', 'deadtree'], half: 3000, step: 24, pick: (x, z, _y, r) => (Math.hypot(x, z) > 1500 && r < 0.6 ? (r < 0.52 ? 0 : 1) : -1) },
    };
  },
};
