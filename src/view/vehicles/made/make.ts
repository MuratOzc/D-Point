import type { BufferGeometry } from 'three';
import type { VehicleId } from '../../../core/types/ids.ts';
import { getDef } from '../../../content/index.ts';
import { AIR_MODELS } from '../air/index.ts';
import { barrelModules, tornBarrels } from '../burst.ts';
import { getModel, maker } from '../index.ts';
import { hollow, tornStand } from '../levels.ts';
import { shape, stepsOf, welded } from '../lod.ts';
import type { ModelBuilder, PartGeo, RunningGear, VehicleModel } from '../model.ts';
import { MODERN_MODELS } from '../modern/index.ts';
import type { AOVolume } from '../shadebake.ts';
import { bakeShades } from '../shades.ts';
import { LOOSE, plainLink, stand } from '../stand.ts';
import { WW2_MODELS } from '../ww2/index.ts';
import type { Made, Volume } from './file.ts';
import { pack } from './graph.ts';

const builders: Record<VehicleId, ModelBuilder<never>> = { ...WW2_MODELS, ...MODERN_MODELS, ...AIR_MODELS };
export const VEHICLES = Object.keys(builders) as VehicleId[];
const wheelsOf = (run: RunningGear | undefined) => (run ? [run.wheelGeo, run.sprocketGeo, run.idlerGeo, run.rollerGeo, ...[...(run.extra ?? []), ...(run.arms ?? [])].map((e) => e.geo)] : []);

function compact(m: VehicleModel): VehicleModel {
  const done = new Map<BufferGeometry, BufferGeometry>(), { charred } = m;
  for (const parts of [...m.groups.values(), ...(m.nodes ?? []).map((n) => n.parts), m.cockpit, ...wheelsOf(m.running), m.running?.linkGeo]) parts?.forEach((g, key) => {
    if (g.index) return;
    let w = done.get(g);
    if (!w) done.set(g, w = welded(g));
    parts.set(key, w);
  });
  let rest: VehicleModel | null = null;
  if (charred) m.charred = () => (rest ??= compact(charred()));
  return m;
}
maker.model = (id) => compact((builders[id] as ModelBuilder)(getDef(id)));

const volume = ({ tex, min }: AOVolume): Volume => {
  const { data, width, height, depth } = tex.image as unknown as { data: Uint8Array<ArrayBuffer>; width: number; height: number; depth: number };
  return { data, size: [width, height, depth], min: min.toArray() };
};
export function vehicleOf(id: VehicleId): Made {
  const def = getDef(id), model = getModel(id), steps: Made['steps'] = new Map(), out: Made = { model: { ...model, charred: undefined }, steps, stand: stand(def, model) };
  const step = (parts: PartGeo | undefined, last = 1) => parts?.forEach((g) => { shape(g, last); steps.set(g, stepsOf(g)); });
  for (const parts of [...model.groups.values(), ...wheelsOf(model.running)]) step(parts);
  for (const n of model.nodes ?? []) step(n.parts, n.name !== 'prop' && LOOSE.has(n.name) ? 3 : 1);
  if (model.running?.linkGeo) out.link = plainLink(model.running.linkGeo);
  if (model.charred) {
    const rest = model.charred();
    step(rest.groups.get('hull'));
    out.rest = { model: rest, stand: stand(def, rest), hollow: hollow(def, rest) };
  }
  if (def.kind !== 'ground') return out;
  const tubes = barrelModules(def), barrel = tornBarrels(def, model, tubes);
  if (barrel) { step(barrel); out.torn = { barrel, stand: tornStand(def, model, tubes) }; }
  const { hull, turret } = bakeShades(def, model);
  return { ...out, shades: { hull: volume(hull), turret: volume(turret) } };
}
export const packVehicle = (id: VehicleId): Uint8Array => pack(vehicleOf(id));
