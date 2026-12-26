// node art/cockpit/shape.ts <id> <out.json>: what a cockpit has to fit into: eye, fuselage and glass of an aircraft.
import { writeFileSync } from 'node:fs';
import type { AirDef } from '../../src/core/types/vehicles.ts';
import type { AirId } from '../../src/core/types/ids.ts';
import { getAir } from '../../src/content/index.ts';
import { CABINS } from '../../src/view/vehicles/air/interior.ts';
import { AIR_MODELS } from '../../src/view/vehicles/air/index.ts';
import type { AirModel } from '../../src/view/vehicles/air/build.ts';

const [id = 'fw190a8', out = 'shape.json'] = process.argv.slice(2), def = getAir(id as AirId), model = (AIR_MODELS[id as AirId] as unknown as (d: AirDef) => AirModel)(def);
if (!model.cabin) throw new Error(`${id} has no cabin`);
if (!CABINS.has(id as AirId)) throw new Error(`${id} is not in CABINS`);
writeFileSync(out, JSON.stringify({ id, team: CABINS.get(id as AirId), eye: def.cockpit, ...model.cabin.shape, dials: model.cabin.dials }));
console.log(out, model.cabin.dials.length, 'dials');
