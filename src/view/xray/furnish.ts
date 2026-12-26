import * as THREE from 'three';
import type { PartGroup } from '../../core/types/armour.ts';
import type { VehicleId } from '../../core/types/ids.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { weld } from '../vehicles/lod.ts';
import { machine } from './machines.ts';
import { MAX_PARTS, Sketch } from './shapes.ts';

export const GROUPS = ['hull', 'turret', 'gun'] as const;
export type Bench = Record<PartGroup, Sketch>;
export type Numbers = Float32Array | Uint8Array | Uint16Array | Uint32Array;
export interface Plain { list: { name: string; array: Numbers; size: number; normalized: boolean }[]; index: Uint16Array | Uint32Array; }
export type Machines = Partial<Record<PartGroup, Plain>>;
export interface FurnishJob { id: VehicleId; skin: Float32Array | null; }

export const bench = (): Bench => ({ hull: new Sketch(), turret: new Sketch(), gun: new Sketch() });
export const mainShell = (def: VehicleDef): ShellDef | null => {
  const w = def.weapons.find((x) => x.kind === 'cannon') ?? def.weapons.find((x) => x.kind === 'autocannon') ?? def.weapons[0];
  return w?.ammo[0]?.shell ?? null;
};
export const winged = (def: VehicleDef): boolean => def.modules.some((m) => m.type === 'tail' || m.type.startsWith('wing'));

export function pressed(b: Bench): Machines {
  const out: Machines = {};
  for (const g of GROUPS) {
    const all = b[g].merged();
    if (!all) continue;
    const { attributes, index } = weld(all);
    out[g] = { list: Object.entries(attributes).map(([name, a]) => ({ name, array: a.array as Numbers, size: a.itemSize, normalized: a.normalized })), index: index!.array as Uint16Array };
  }
  return out;
}
export function geometryOf({ list, index }: Plain): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry().setIndex(new THREE.BufferAttribute(index, 1));
  for (const { name, array, size, normalized } of list) g.setAttribute(name, new THREE.BufferAttribute(array, size, normalized));
  g.computeBoundingSphere();
  return g;
}
export function machinesOf(def: VehicleDef, skin: Float32Array | null): Machines {
  const b = bench(), ctx = { def, shell: mainShell(def), skin };
  def.modules.forEach((m, i) => {
    if (def.crew.length + i >= MAX_PARTS) return;
    b[m.group].part = def.crew.length + i;
    machine(b[m.group], m, ctx);
  });
  return pressed(b);
}
