import { serve } from '../gpu/hands.ts';
import { buffersOf, cut } from './houses/cut.ts';
import { hang } from './houses/fit.ts';
import { grain, ripples } from './terrain/grain.ts';
import { shade } from './terrain/shade.ts';
import { mixSoil, partsOf } from './terrain/soil.ts';
import type { Job, Made } from './workshop.ts';

serve<Job, Made>(async (job) => {
  if (job.t === 'soil') { const made = await mixSoil(job.soil); return { made, give: partsOf(made) }; }
  if (job.t === 'grain' || job.t === 'ripples') { const made = job.t === 'grain' ? grain() : ripples(); return { made, give: [made.buffer as ArrayBuffer] }; }
  if (job.t === 'light') { const made = shade(job.core, job.coarse); return { made, give: [made.open.buffer, made.core.buffer, made.coarse.buffer] as ArrayBuffer[] }; }
  const made = job.list.map(({ shape, fittings }) => { hang(shape.name, fittings); return cut(shape, job.low); });
  return { made, give: made.flatMap(buffersOf) as ArrayBuffer[] };
});
