import type { Scatter } from '../../design/scatter.ts';
import { Country } from './country.ts';
import { Harbour } from './harbour.ts';
import type { Layout } from './layout.ts';
import { Town } from './town.ts';

export class Dresser {
  private readonly parts: readonly [Harbour, Town, Country];
  constructor(s: Scatter, L: Layout) { this.parts = [new Harbour(s, L), new Town(s, L), new Country(s, L)]; }
  build() { for (const p of this.parts) p.build(); }
  dress() { for (const p of this.parts) p.dress(); }
}
