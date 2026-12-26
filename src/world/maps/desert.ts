import { LARGE } from '../terrain/grid.ts';
import { live, welcome, type Habits } from '../props/lived.ts';
import type { MapRecipe } from '../design/recipe.ts';
import type { Scatter } from '../design/scatter.ts';
import { camps } from './camps.ts';
import { cover, coverFar } from './desert/cover.ts';
import { Land, WATER } from './desert/land.ts';
import { Layout, poolAt } from './desert/layout.ts';
import { Oasis } from './desert/oasis.ts';
import { Places } from './desert/places.ts';
import { Plant } from './desert/plant.ts';
import { Town } from './desert/town.ts';
import { wideOf } from './desert/wide.ts';

const LIVED: Habits = { street: { ladder: 0.025, bicycle: 0.02 }, yard: { ladder: 0.03, bicycle: 0.015 }, open: { laundry: 0.25, handpump: 0.08 } };

export const recipe: MapRecipe = {
  id: 'desert',
  seed: 7,
  size: LARGE,
  water: WATER,
  base: 'sand',
  design(plan) {
    const L = new Layout(plan), town = new Town(plan, L), land = new Land(plan, L);
    let parts: { dress(s: Scatter): void }[] = [];
    return {
      rough: 0.42,
      erosion: { far: 60000, near: 26000, talusFar: 2.6, talusNear: 2.4, strength: 0.7 },
      relief: (x, z) => land.relief(x, z),
      far: (x, z, y) => land.far(x, z, y),
      near: (x, z, y, k, jag) => land.near(x, z, y, k, jag),
      sculpt: (t) => land.sculpt(t),
      finish: (t) => land.finish(t),
      shore: (x, z) => poolAt(x, z),
      build: (s) => {
        const plant = new Plant(s, L), oasis = new Oasis(s, L), places = new Places(s, L, land);
        parts = [plant, oasis, town, places];
        for (const p of [town, plant, oasis, places]) p.build(s);
      },
      cover: (c) => cover(c, land),
      wide: wideOf(),
      coverFar: (c) => coverFar(c, land),
      dress: (s) => { for (const p of parts) p.dress(s); camps(s); live(s, LIVED); welcome(s, 4); },
    };
  },
};
