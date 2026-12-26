import type { Scatter } from '../../design/scatter.ts';
import type { Layout } from './layout.ts';
import { Placer } from './placer.ts';
import { viaduct } from './railway.ts';
import { village, squares } from './village.ts';
import { yard, hamlets } from './homes.ts';
import { mine, ropeway, sawmill, works } from './mine.ts';
import { armyPosts, positions } from './army.ts';
import { lake } from './lake.ts';
import { roadsides, landings } from './roadsides.ts';
import { islands } from './scenes.ts';
import { fences, rocks, meadows } from './slopes.ts';
import { trees, shrubs } from './woods.ts';

export { ROPE } from './mine.ts';

export class Dresser {
  private readonly place: Placer;
  constructor(s: Scatter, L: Layout) { this.place = new Placer(s, L); }
  build() {
    const { place } = this;
    viaduct(place);
    village(place);
    mine(place);
    sawmill(place);
    hamlets(place);
    armyPosts(place);
  }
  dress() {
    const { place } = this;
    ropeway(place);
    squares(place);
    works(place);
    for (const h of place.homes) yard(place, h);
    roadsides(place);
    lake(place);
    fences(place);
    positions(place);
    rocks(place);
    meadows(place);
    landings(place);
    islands(place);
    trees(place);
    shrubs(place);
  }
}
