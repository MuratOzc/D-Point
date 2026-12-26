import * as THREE from 'three';
import type { ModuleType } from '../../core/types/armour.ts';
import type { Subject } from '../xray/subject.ts';

const EXTERNAL = new Set<ModuleType>(['track_l', 'track_r']);
export interface PartHit { slot: number; name: string; kind: 'crew' | 'module'; point: THREE.Vector3; }

export function findPart(sub: Subject, o: THREE.Vector3, d: THREE.Vector3): PartHit | null {
  const { def } = sub, ray = new THREE.Ray(), box = new THREE.Box3(), at = new THREE.Vector3(), inv = new THREE.Matrix4();
  let best: PartHit | null = null, near = Infinity;
  const list = [...def.crew.map((c) => ({ c, kind: 'crew' as const, name: c.name })), ...def.modules.map((c) => ({ c, kind: 'module' as const, name: c.name }))];
  list.forEach(({ c, kind, name }, slot) => {
    if (kind === 'module' && EXTERNAL.has((c as { type: ModuleType }).type)) return;
    ray.set(o, d).applyMatrix4(inv.copy(sub.frames[c.group].matrixWorld).invert());
    box.setFromCenterAndSize(new THREE.Vector3(...c.center), new THREE.Vector3(...c.size).multiplyScalar(kind === 'crew' ? 0.86 : 0.94));
    if (!ray.intersectBox(box, at)) return;
    const t = at.distanceTo(ray.origin);
    if (t < near) { near = t; best = { slot, name, kind, point: sub.toHull(c.group, c.center) }; }
  });
  return best;
}
