import * as THREE from 'three';
import type { V3 } from '../../core/types/ids.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { PartGeo, VehicleModel, WheelSpot } from './model.ts';
import { bakeAO, type AOVolume } from './shadebake.ts';
import { trackLoop } from './stand.ts';

export interface Shades { hull: AOVolume; turret: AOVolume; }

export function bakeShades(def: GroundDef, model: VehicleModel): Shades {
  const move = (p: V3) => new THREE.Matrix4().makeTranslation(...p);
  const list = (parts: PartGeo | undefined, m?: THREE.Matrix4): { geo: THREE.BufferGeometry; m?: THREE.Matrix4 }[] => [...(parts ?? [])].filter(([mat]) => mat !== 'rim').map(([, geo]) => ({ geo, m }));
  const hull = list(model.groups.get('hull'));
  const run = model.running;
  if (run) {
    const wheels = (spots: WheelSpot[] | undefined, geo: PartGeo | undefined) => {
      for (const w of spots ?? []) for (const s of [1, -1]) hull.push(...list(geo ?? run.wheelGeo, move([s * (def.running.gauge / 2 + (w.dx ?? 0)), w.y, w.z])));
    };
    wheels(run.roadWheels, run.wheelGeo);
    if (run.sprocket) wheels([run.sprocket], run.sprocketGeo);
    if (run.idler) wheels([run.idler], run.idlerGeo);
    wheels(run.rollers, run.rollerGeo);
    for (const e of run.extra ?? []) wheels(e.spots, e.geo);
    if (run.linkGeo) {
      const w = def.running.trackWidth / 2;
      const belt = trackLoop(run).pts.map((p) => [p.y, p.z] as const);
      const pos: number[] = [];
      belt.forEach(([y, z], i) => {
        const [y1, z1] = belt[(i + 1) % belt.length];
        for (const s of [1, -1]) {
          const x = (s * def.running.gauge) / 2;
          pos.push(x - w, y, z, x + w, y, z, x + w, y1, z1, x - w, y, z, x + w, y1, z1, x - w, y1, z1);
        }
      });
      hull.push({ geo: new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)) });
    }
  }
  const t = def.turret.pivot, g: V3 = [t[0] + def.gun.pivot[0], t[1] + def.gun.pivot[1], t[2] + def.gun.pivot[2]];
  const top = [...list(model.groups.get('turret'), move(t)), ...list(model.groups.get('gun'), move(g)), ...list(model.groups.get('barrel'), move(g))];
  return { hull: bakeAO(hull, 0), turret: top.length ? bakeAO(top, t[1] - 0.12) : bakeAO(hull, 0) };
}

const baked = new WeakMap<VehicleModel, Shades>();
export function keepShades(model: VehicleModel, s: Shades): void { baked.set(model, s); }
export function shadesOf(def: GroundDef, model: VehicleModel): Shades {
  let s = baked.get(model);
  if (!s) baked.set(model, s = bakeShades(def, model));
  return s;
}
