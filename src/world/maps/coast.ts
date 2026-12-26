import { LARGE, smooth } from '../terrain/grid.ts';
import { live, welcome, type Habits } from '../props/lived.ts';
import type { MapRecipe } from '../design/recipe.ts';
import { camps } from './camps.ts';
import { Growth } from './coast/cover.ts';
import { Dresser } from './coast/dress.ts';
import { rowsAt } from './coast/fields.ts';
import { Land } from './coast/land.ts';
import { Layout } from './coast/layout.ts';
import { wideOf } from './coast/wide.ts';

const LIVED: Habits = { street: { flowerbox: 0.06, bicycle: 0.03, cafe: 0.1, dustbin: 0.015, newsstand: 0.03 }, yard: { bicycle: 0.02, dustbin: 0.02, ladder: 0.02, flowerbox: 0.03 }, open: { laundry: 0.3, handpump: 0.05, doghouse: 0.05 } };

export const recipe: MapRecipe = {
  id: 'coast',
  seed: 7,
  size: LARGE,
  water: 0,
  design(plan) {
    const L = new Layout(plan), land = new Land(plan, L), growth = new Growth(plan, L);
    let dresser: Dresser;
    return {
      erosion: { far: 110000, near: 60000, strength: 0.75, talusNear: 1.5, talusFar: 1 },
      relief: (x, z) => land.relief(x, z),
      far: (x, z, y) => land.far(x, z, y),
      near: (x, z, y, k, jag) => land.near(x, z, y, k, jag),
      sculpt: (t) => land.sculpt(t),
      shore: (x, z) => L.shore(x, z),
      build: (s) => { dresser = new Dresser(s, L); dresser.build(); },
      wood: (x, z, t) => growth.wood(x, z, t),
      woodFar: (x, z, y, slope) => growth.woodFar(x, z, y, slope),
      cover: (c) => growth.cover(c),
      coverFar: (c) => growth.coverFar(c),
      wide: wideOf(L),
      rows: (x, z) => rowsAt(x, z),
      dress: (s) => { dresser.dress(); camps(s); live(s, LIVED); welcome(s, 7); },
      scenery: { kinds: ['stonepine', 'cypress', 'oak'], half: 4700, step: 17, pick: (_x, _z, y, r) => (r < 0.5 - 0.3 * smooth(120, 300, y) ? 0 : r < 0.62 ? 1 : 2) },
    };
  },
};
