import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { VehicleId } from '../src/core/types/ids.ts';
import { roster } from '../src/content/index.ts';
import { getModel } from '../src/view/vehicles/index.ts';
import { bakeShades, packShades, type Shades } from '../src/view/vehicles/shades.ts';

const to = new URL('../public/assets/vehicles/', import.meta.url);
mkdirSync(to, { recursive: true });
for (const era of ['ww2', 'modern'] as const) {
  const all = new Map<VehicleId, Shades>();
  for (const def of roster(era)) if (def.kind === 'ground') all.set(def.id, bakeShades(def, getModel(def.id)));
  writeFileSync(fileURLToPath(new URL(`shades-${era}.bin`, to)), packShades(all));
}
