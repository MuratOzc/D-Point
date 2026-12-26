import * as THREE from 'three';
import type { ArmorMaterial, PartGroup } from '../../core/types/armour.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { WeaponDef } from '../../core/types/weapons.ts';
import { centroid, polyNormal } from '../../content/blueprint.ts';
import { racksOf, trackTop } from '../../battle/ammo.ts';
import { isHeavyStore } from '../../battle/match/index.ts';

export type AnchorId = 'look' | 'load' | 'spawn';
export interface Anchor { group: PartGroup; at: V3; tall?: number; }
export type Anchors = Record<AnchorId, Anchor>;

const NOT_PAINT = new Set<ArmorMaterial>(['era', 'track', 'glass', 'spaced']);
const lift = (def: VehicleDef, group: PartGroup) => (def.kind === 'ground' ? (group === 'hull' ? 0 : def.turret.pivot[1]) + (group === 'gun' ? def.gun.pivot[1] : 0) : 0);

function size(vs: readonly V3[]) {
  const n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), o = new THREE.Vector3(...vs[0]);
  for (let i = 1; i + 1 < vs.length; i++) n.add(a.set(...vs[i]).sub(o).cross(b.set(...vs[i + 1]).sub(o)));
  return n.length() / 2;
}
function paintAt(def: VehicleDef, side: 1 | -1): Anchor {
  const floor = def.kind === 'ground' ? (def.airscrew ? 0.5 : trackTop(def)) : -def.dims[1] * 0.12;
  let best: Anchor | null = null, top = 0;
  for (const p of def.plates) {
    if (p.group === 'gun' || NOT_PAINT.has(p.material)) continue;
    const n = polyNormal(p.verts), up = lift(def, p.group), c = centroid(p.verts), high = Math.max(...p.verts.map((v) => v[1])), low = Math.max(floor - up, Math.min(...p.verts.map((v) => v[1])));
    if (n[0] * side < 0.5 || c[0] * side < (def.kind === 'air' ? 0.15 : 0) || high - low < 0.14) continue;
    const score = size(p.verts) * n[0] * side * Math.min(1, (high - low) / 0.4);
    if (score <= top) continue;
    const back = Math.min(...p.verts.map((v) => v[2]));
    top = score;
    best = { group: p.group, tall: high - low, at: [c[0], low + (high - low) * 0.58, c[2] * 0.55 + back * 0.45] };
  }
  return best ?? { group: 'hull', at: [side * def.dims[0] * 0.3, def.kind === 'ground' ? def.dims[1] * 0.55 : 0, -def.dims[2] * 0.15] };
}
const nearest = (list: readonly WeaponDef[], side: 1 | -1): Anchor | null => {
  const w = list[0], at = w?.muzzles.reduce((a, b) => (b[0] * side > a[0] * side ? b : a));
  return at ? { group: w.mount === 'gun' || w.mount === 'coax' ? 'gun' : 'hull', at } : null;
};
function loadAt(def: VehicleDef, side: 1 | -1, stores: 'guns' | 'full'): Anchor {
  const rack = racksOf(def)[0];
  if (rack) return { group: rack.def.group, at: rack.def.center };
  const heavy = def.weapons.filter(isHeavyStore), rockets = def.weapons.filter((w) => w.kind === 'rockets'), guns = def.weapons.filter((w) => w.mount !== 'pylon');
  return (stores === 'full' ? nearest(heavy, side) ?? nearest(rockets, side) : null) ?? nearest(guns, side) ?? { group: 'hull', at: [0, 0, 0] };
}
export function anchorsOf(def: VehicleDef, side: 1 | -1, stores: 'guns' | 'full'): Anchors {
  const air = def.kind === 'air', ground: V3 = air ? [side * 0.3, -def.dims[1] / 2, def.dims[2] * 0.3] : [side * (def.dims[0] / 2 + 0.45), 0, def.dims[2] * 0.36];
  return { look: paintAt(def, side), load: loadAt(def, side, stores), spawn: { group: 'hull', at: ground } };
}

const _q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
export function anchorInWorld(a: Anchor, def: VehicleDef, st: VehicleState, out: THREE.Vector3): THREE.Vector3 {
  out.set(...a.at);
  if (def.kind === 'ground' && a.group !== 'hull') {
    if (a.group === 'gun') { out.applyQuaternion(_q.setFromAxisAngle(X, -st.gunPitch)); out.x += def.gun.pivot[0]; out.y += def.gun.pivot[1]; out.z += def.gun.pivot[2]; }
    out.applyQuaternion(_q.setFromAxisAngle(Y, st.turretYaw));
    out.x += def.turret.pivot[0]; out.y += def.turret.pivot[1]; out.z += def.turret.pivot[2];
  }
  return out.applyQuaternion(st.quat).add(st.pos);
}
