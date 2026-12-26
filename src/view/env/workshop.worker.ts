import { serve } from '../gpu/hands.ts';
import { buffersOf, cut } from './houses/cut.ts';
import { hang } from './houses/fit.ts';
import { grain, ripples } from './terrain/grain.ts';
import { shade } from './terrain/shade.ts';
import type { Job, Made } from './workshop.ts';

serve<Job, Made>((job) => {
  if (job.t === 'grain' || job.t === 'ripples') { const made = job.t === 'grain' ? grain() : ripples(); return { made, give: [made.buffer] }; }
  if (job.t === 'light') { const made = shade(job.core, job.coarse); return { made, give: [made.open.buffer, made.core.buffer, made.coarse.buffer] }; }
  const made = job.list.map(({ shape, fittings }) => { hang(shape.name, fittings); return cut(shape, job.low); });
  return { made, give: made.flatMap(buffersOf) };
});
