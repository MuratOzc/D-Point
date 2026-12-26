import * as THREE from 'three';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { getModel } from './index.ts';
import type { VehicleRig } from './kit.ts';

export function restOn(def: AirDef, rig: VehicleRig, still: VehicleState): { y: number; pitch: number } {
  const pts: [number, number][] = [], v = new THREE.Vector3(), level = { y: def.gearHeight, pitch: 0 };
  rig.update({ ...still, gearDown: true, pos: new THREE.Vector3(), quat: new THREE.Quaternion() }, 0);
  for (const n of getModel(def.id).nodes ?? []) if (n.name === 'gear') for (const g of n.parts.values()) {
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p as THREE.BufferAttribute, i); pts.push([v.z + n.pivot[2], v.y + n.pivot[1]]); }
  }
  if (pts.length < 3) return level;
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const low: [number, number][] = [];
  for (const p of pts) {
    while (low.length > 1 && (low[low.length - 1][0] - low[low.length - 2][0]) * (p[1] - low[low.length - 2][1]) - (low[low.length - 1]![1] - low[low.length - 2]![1]) * (p[0] - low[low.length - 2]![0]) <= 0) low.pop();
    low.push(p);
  }
  const i = low.findIndex((p, k) => p[0] <= 0 && (low[k + 1]?.[0] ?? -1) > 0), a = low[i], b = low[i + 1];
  if (!a || !b) return level;
  const pitch = Math.atan2(b[1] - a[1], b[0] - a[0]);
  if (Math.abs(pitch) > 0.35) return level;
  const y = -(a[1] * Math.cos(pitch) - a[0] * Math.sin(pitch));
  return { y: Math.abs(y - def.gearHeight) > def.gearHeight ? def.gearHeight : y, pitch };
}
