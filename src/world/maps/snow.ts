import { LARGE, smooth } from '../terrain/grid.ts';
import { live, welcome, type Habits } from '../props/lived.ts';
import type { MapRecipe } from '../design/recipe.ts';
import { camps } from './camps.ts';
import { cover, coverFar } from './snow/cover.ts';
import { Dresser } from './snow/dress.ts';
import { Land } from './snow/land.ts';
import { Layout } from './snow/layout.ts';
import { wideOf } from './snow/wide.ts';

const LIVED: Habits = { street: { churns: 0.009, bicycle: 0.005, dustbin: 0.01, ladder: 0.008 }, yard: { churns: 0.013, ladder: 0.012, dustbin: 0.01 }, open: { doghouse: 0.1, handpump: 0.06 } };

export const recipe: MapRecipe = {
  id: 'snow',
  seed: 21,
  size: LARGE,
  water: 0,
  base: 'snow',
  design(plan) {
    const L = new Layout(plan), land = new Land(plan, L);
    let dresser: Dresser;
    return {
      rough: 0.8,
      erosion: { far: 90000, near: 45000, talusFar: 1.5, talusNear: 1.9, strength: 0.8 },
      relief: (x, z) => land.relief(x, z),
      far: (x, z, y) => land.far(x, z, y),
      near: (x, z, y, _k, jag) => land.near(x, z, y, jag),
      sculpt: (t) => land.sculpt(t),
      finish: (t) => land.finish(t),
      shore: (x, z) => L.lake.shore(x, z),
      build: (s) => { dresser = new Dresser(s, L); dresser.build(); },
      wood: (x, z, t) => land.wood(x, z, t),
      woodFar: (x, z, y, slope) => land.woodFar(x, z, y, slope),
      cover: (c) => cover(c, L),
      coverFar,
      wide: wideOf(),
      dress: (s) => { dresser.dress(); camps(s); live(s, LIVED); welcome(s, 5); },
      scenery: { kinds: ['spruce', 'pine'], half: 4700, step: 17, pick: (_x, _z, y, r) => (r < 0.68 - 0.3 * smooth(120, 300, y) ? 0 : 1) },
    };
  },
};
