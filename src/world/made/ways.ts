import type { MapId } from '../../core/types/ids.ts';
import { planRng } from '../design/plan.ts';
import type { Ways } from '../map.ts';
import { Canal, riverOf } from '../maps/city/layout.ts';
import { rowsAt } from '../maps/coast/fields.ts';
import { Shore } from '../maps/coast/shore.ts';
import { poolAt } from '../maps/desert/layout.ts';
import { Lake, thin } from '../maps/snow/layout.ts';
import { River } from '../maps/valley/layout.ts';
import type { IceSpec } from '../terrain/ice.ts';

export interface Formulas { ways: Ways; ice?: IceSpec['inside']; }
const FORMULAS: Record<MapId, (seed: number) => Formulas> = {
  valley: (seed) => { const river = new River(planRng(seed)); return { ways: { shore: (x, z) => river.shore(x, z), flow: (_x, z) => river.flow(z) } }; },
  city: () => ({ ways: { shore: riverOf(new Canal()) } }),
  desert: () => ({ ways: { shore: poolAt } }),
  snow: (seed) => { const lake = new Lake(planRng(seed)); return { ways: { shore: (x, z) => lake.shore(x, z) }, ice: thin }; },
  coast: (seed) => { const sea = new Shore(seed); return { ways: { shore: (x, z) => sea.shore(x, z), rows: rowsAt } }; },
};
export const formulasOf = (id: MapId, seed: number): Formulas => FORMULAS[id](seed);
