import { LARGE, smooth } from '../terrain/grid.ts';
import { live, welcome, type Habits } from '../props/lived.ts';
import type { MapRecipe } from '../design/recipe.ts';
import { camps } from './camps.ts';
import { Growth } from './valley/cover.ts';
import { Dresser } from './valley/dress.ts';
import { Land } from './valley/land.ts';
import { Layout } from './valley/layout.ts';
import { farmOf, wideOf } from './valley/wide.ts';

const LIVED: Habits = { street: { flowerbox: 0.12, bicycle: 0.06, dustbin: 0.03, churns: 0.03, cafe: 0.06, newsstand: 0.04 }, yard: { churns: 0.04, ladder: 0.04, dustbin: 0.04, bicycle: 0.04, flowerbox: 0.04 }, open: { laundry: 0.3, doghouse: 0.18, handpump: 0.18 } };

export const recipe: MapRecipe = {
  id: 'valley',
  seed: 44,
  size: LARGE,
  water: 0,
  design(plan) {
    const L = new Layout(plan), land = new Land(plan, L), growth = new Growth(plan, L, farmOf(plan, L, land));
    let dresser: Dresser;
    return {
      relief: (x, z) => land.relief(x, z),
      far: (x, z, y) => land.far(x, z, y),
      near: (x, z, y, k, jag) => land.near(x, z, y, k, jag),
      sculpt: (t) => land.sculpt(t),
      finish: (t) => land.finish(t),
      shore: (x, z) => L.river.shore(x, z),
      flow: (_x, z) => L.river.flow(z),
      build: (s) => { dresser = new Dresser(s, L, growth); dresser.build(); },
      wood: (x, z, t) => growth.wood(x, z, t),
      woodFar: (x, z, y, slope) => growth.woodFar(x, z, y, slope),
      cover: (c) => growth.cover(c),
      coverFar: (c) => growth.coverFar(c),
      dress: (s) => { dresser.dress(); camps(s); live(s, LIVED); welcome(s, 3); },
      scenery: { kinds: ['spruce', 'pine', 'oak', 'birch'], half: 4700, step: 17, pick: (_x, _z, y, r) => { const c = 0.3 + 0.65 * smooth(60, 260, y); return r < c * 0.7 ? 0 : r < c ? 1 : r < 0.85 ? 2 : 3; }, rows: (put) => growth.hedgerows(put) },
      wide: wideOf(L, growth),
    };
  },
};
