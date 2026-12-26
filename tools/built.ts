import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { MAPS } from '../src/world/maps/list.ts';
import { madeMaps, sourcesOf as mapSources } from './made-maps.ts';
import { madeVehicles, sourcesOf as vehicleSources } from './made-vehicles.ts';

if (process.argv[2] === 'key') {
  const h = createHash('sha256').update(process.version);
  for (const f of [...new Set([...MAPS.flatMap((m) => mapSources(m.id)), ...vehicleSources()])].sort()) h.update('\0').update(readFileSync(f));
  console.log(h.digest('hex').slice(0, 20));
} else {
  madeMaps();
  madeVehicles();
}
