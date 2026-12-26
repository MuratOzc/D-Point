import { getDef } from '../../content/index.ts';
import { serve } from '../gpu/hands.ts';
import { machinesOf, type FurnishJob, type Machines } from './furnish.ts';

serve<FurnishJob, Machines>(({ id, skin }) => {
  const made = machinesOf(getDef(id), skin);
  return { made, give: Object.values(made).flatMap(({ list, index }) => [...list.map((a) => a.array.buffer), index.buffer]) };
});
