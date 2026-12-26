import * as THREE from 'three';
import type { ModuleType } from '../../core/types/armour.ts';
import type { V3, VehicleId } from '../../core/types/ids.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { GroundDef, VehicleDef } from '../../core/types/vehicles.ts';
import { GROUND_TRAITS } from '../../content/traits.ts';
import { axesOf, barrelModules, tornEnd } from '../vehicles/burst.ts';
import { getModel } from '../vehicles/index.ts';

export interface Layout { engine: V3; fuel: V3; ring: V3; exhaust: readonly V3[]; nozzles: V3[]; tips: V3[]; contrail: V3[]; engineIdx: number[]; fuelIdx: number[]; tubes: { i: number; ends: V3[] }[]; }
const layouts = new Map<VehicleId, Layout>();
function tubesOf(def: GroundDef) {
  let k = 0;
  return barrelModules(def).map((i) => ({ i, ends: axesOf(def, i).map(([x, y]) => tornEnd(def, x, y, k++)) }));
}
export function layoutOf(def: VehicleDef) {
  const hit = layouts.get(def.id);
  if (hit) return hit;
  const idx = (t: ModuleType) => def.modules.flatMap((m, i) => (m.type === t ? [i] : []));
  const e = idx('engine'), f = idx('fuel'), len = def.dims[2], w = def.dims[0], h = def.dims[1];
  const em = def.modules[e[0]], fm = def.modules[f[0]];
  let l: Layout;
  if (def.kind === 'air') {
    const burner = (getModel(def.id).nodes ?? []).filter((n) => n.name === 'burner').map((n) => n.pivot);
    const nozzles = burner.length ? burner : def.engines;
    l = {
      tubes: [], engineIdx: e, fuelIdx: f, engine: em?.center ?? def.engines[0] ?? [0, 0, 0], fuel: fm?.center ?? [0, 0, -0.5], ring: [0, 0, 0], exhaust: [], nozzles,
      tips: [[def.wingSpan * 0.495, 0, -0.4], [-def.wingSpan * 0.495, 0, -0.4]],
      contrail: def.rotor ? [] : def.thrust.prop ? def.engines.map(([x, y, z]): V3 => [x, y, z - 4]) : nozzles,
    };
  } else {
    const pipes = GROUND_TRAITS[def.id].exhaust, engine: V3 = em && em.group === 'hull' ? [em.center[0], Math.max(em.center[1] + em.size[1] * 0.5, h * 0.42) + 0.15, em.center[2]] : [0, h * 0.55, -len * 0.3];
    l = {
      tubes: tubesOf(def), engineIdx: e, fuelIdx: f, engine, fuel: fm?.center ?? engine, ring: def.turret.pivot, nozzles: [], tips: [], contrail: [],
      exhaust: pipes === 'tail' ? [[w * 0.24, h * 0.42, -len * 0.5 - 0.05], [-w * 0.24, h * 0.42, -len * 0.5 - 0.05]] : pipes,
    };
  }
  layouts.set(def.id, l);
  return l;
}

const _p = new THREE.Vector3();
export const put = (v: VehicleState, p: V3) => _p.set(p[0], p[1], p[2]).applyQuaternion(v.quat).add(v.pos);
export const health = (v: VehicleState, list: number[]) => {
  let h = 1;
  for (const i of list) h = Math.min(h, v.modules[i].hp / v.modules[i].max);
  return h;
};
