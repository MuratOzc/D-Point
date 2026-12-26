import * as THREE from 'three';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { Coat } from './coats.ts';
import type { Solid } from './levels.ts';
import type { Contact, VehicleModel } from './model.ts';
import type { Ride, ScarShape } from './scars.ts';
import { meet, nothing } from './trace.ts';

const BEFORE_M = 0.7, AFTER_M = 0.6;
const THIN: ReadonlySet<string> = new Set(['blur', 'burn', 'glow', 'mark', 'inst', 'rim']);
const _q = new THREE.Quaternion(), _p = new THREE.Vector3();

export interface Target {
  def: VehicleDef;
  root: THREE.Object3D;
  hull: THREE.Object3D;
  solid: readonly Solid[];
  gear: readonly { mesh: THREE.InstancedMesh; src: THREE.BufferGeometry }[] | null;
  reactive: VehicleModel['reactive'];
  spent: THREE.Vector2;
  wrecked: boolean;
}
export type Mark = (on: Coat, shape: ScarShape, pos: THREE.Vector3, nor: THREE.Vector3, along: THREE.Vector3, ride: Ride | null) => void;

export function contact(on: Target, s: VehicleState, at: V3, dir: V3, mark: Mark): Contact | null {
  const best = nothing(), back = _q.copy(s.quat).invert(), dHull = new THREE.Vector3(...dir).applyQuaternion(back).normalize(), oHull = new THREE.Vector3(...at).addScaledVector(dHull, -BEFORE_M);
  const gone = (surf: number) => { const t = Math.floor(surf + 0.5) >> 5; return t > 0 && (((t < 33 ? on.spent.x : on.spent.y) >>> ((t - 1) & 31)) & 1) === 1; };
  const o = new THREE.Vector3(), d = new THREE.Vector3(), to = new THREE.Matrix4(), both = on.wrecked;
  let part: (typeof on.solid)[number] | null = null, ride: Ride | null = null, from: THREE.BufferGeometry | null = null, place = new THREE.Matrix4();
  best.t = BEFORE_M + AFTER_M;
  const within = (into: THREE.Object3D): THREE.Matrix4 | null => {
    const m = new THREE.Matrix4();
    for (let p: THREE.Object3D | null = into; p && p !== on.root; p = p.parent) { if (!p.visible && p !== on.hull) return null; p.updateMatrix(); m.premultiply(p.matrix); }
    return m;
  };
  let last: THREE.Object3D | null = null, m: THREE.Matrix4 | null = null;
  for (const e of on.solid) {
    if (THIN.has(e.mat)) continue;
    if (e.into !== last) {
      last = e.into;
      m = within(e.into);
      if (m) { to.copy(m).invert(); o.copy(oHull).applyMatrix4(to); d.copy(dHull).transformDirection(to); }
    }
    if (m && meet(e.src, o, d, 0, best, both, on.reactive ? gone : undefined)) { part = e; from = e.src; place = m; }
  }
  if (on.gear) {
    const at0 = within(on.hull)!, box = new THREE.Matrix4(), inv = new THREE.Matrix4(), c = new THREE.Vector3();
    for (const { mesh, src } of on.gear) {
      if (!src.boundingSphere) src.computeBoundingSphere();
      const r = src.boundingSphere!.radius;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, box);
        if (Math.abs(box.determinant()) < 1e-6) continue;
        box.premultiply(at0);
        c.copy(src.boundingSphere!.center).applyMatrix4(box).sub(oHull);
        const along = c.dot(dHull);
        if (along < -r || along > best.t + r || c.lengthSq() - along * along > r * r) continue;
        inv.copy(box).invert();
        if (meet(src, o.copy(oHull).applyMatrix4(inv), d.copy(dHull).transformDirection(inv), 0, best, both)) { ride = { mesh, index: i }; part = null; from = src; place = box.clone(); }
      }
    }
  }
  if (!from) return null;
  const hit = oHull.clone().addScaledVector(dHull, best.t), nor = best.nor.clone().transformDirection(place), key = part ? part.coat : 'running', paint = part ? part.mat === 'paint' : ride!.mesh.userData.mat === 'paint';
  to.copy(place).invert();
  const p = hit.clone().applyMatrix4(to), n = best.nor.clone(), along = dHull.clone().transformDirection(to), hpos = from.getAttribute('hpos') as THREE.BufferAttribute | undefined;
  if (hpos) {
    p.set(0, 0, 0);
    for (const [i, w] of [[best.a, 1 - best.u - best.v], [best.b, best.u], [best.c, best.v]] as const) p.x += hpos.getX(i) * w, p.y += hpos.getY(i) * w, p.z += hpos.getZ(i) * w;
  } else if (part) p.add(origin(on.def, key));
  return {
    pos: hit.applyQuaternion(s.quat).add(s.pos), nor: nor.applyQuaternion(s.quat), off: best.t - BEFORE_M,
    mark: paint ? (shape: ScarShape) => { mark(key, shape, p, n, along, ride); } : null,
  };
}
function origin(d: VehicleDef, zone: Coat) {
  const at = new THREE.Vector3();
  if (d.kind !== 'ground' || zone.startsWith('hull')) return at;
  at.set(...d.turret.pivot);
  return zone.startsWith('gun') ? at.add(_p.set(...d.gun.pivot)) : at;
}
