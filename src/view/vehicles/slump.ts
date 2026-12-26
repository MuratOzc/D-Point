import * as THREE from 'three';
import { DEG, wrapPi } from '../../core/math.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';

/** How a knocked-out ground vehicle rests: sunk on burnt springs, turret off its ring, gun down. The rig and the marks on its armour must agree on it. */
export interface Slump {
  hull: THREE.Matrix4; hullTurn: THREE.Quaternion;
  shift: THREE.Vector3; turretTurn: THREE.Quaternion;
  gun: number;
  thrown: boolean;
  tracks: [boolean, boolean];
  wheel: [side: number, index: number] | null;
}
export const SAG = { pitch: 0.085, drop: 0.21 } as const;
const cache = new WeakMap<VehicleState, Slump>(), _e = new THREE.Euler();
const roll = (id: number, k: number) => { const s = Math.sin(id * 12.9898 + k * 78.233) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
const lean = (a: number) => Math.sign(a || 1) * (0.6 + 0.4 * Math.abs(a));

export function slump(v: VehicleState, def: GroundDef, cause: string): Slump {
  let s = cache.get(v);
  if (s) return s;
  const r = (k: number) => roll(v.id, k), wet = cause === 'drowned', thrown = def.glides ? !wet : cause === 'ammo' && !def.turret.yawLimit, size = def.dims[1] / 2.7;
  const hullTurn = new THREE.Quaternion().setFromEuler(_e.set(wet ? 0 : r(1) * 0.8 * DEG, 0, wet ? 0 : lean(r(2)) * 2.1 * DEG));
  const tilt = wet || def.turret.yawLimit ? 0 : 6.5 * DEG, way = r(3) * Math.PI, ring = Math.min(1, def.dims[0] * 0.3), back = Math.abs(wrapPi(v.turretYaw)) > 1.9;
  if (def.airscrew && !wet) {
    const turn = new THREE.Quaternion().setFromEuler(_e.set(-SAG.pitch, 0, lean(r(2)) * 1.1 * DEG)), dip = 11 * DEG;
    s = {
      hull: new THREE.Matrix4().compose(new THREE.Vector3(0, -SAG.drop, 0), turn, new THREE.Vector3(1, 1, 1)), hullTurn: turn,
      shift: new THREE.Vector3(r(3) * 0.05, -0.1, -0.05), turretTurn: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(way), 0, Math.sin(way)), dip), gun: 0.24, thrown: false, tracks: [false, false], wheel: null,
    };
    cache.set(v, s);
    return s;
  }
  s = {
    hull: new THREE.Matrix4().compose(new THREE.Vector3(0, wet ? 0 : -0.075 * size, 0), hullTurn, new THREE.Vector3(1, 1, 1)), hullTurn,
    shift: new THREE.Vector3(Math.sin(way) * tilt, Math.sin(tilt) * ring, Math.cos(way) * tilt), turretTurn: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(way), 0, Math.sin(way)), tilt),
    gun: back ? 0.02 : Math.max(0.1, -def.gun.elevMin * DEG),
    thrown, tracks: wet ? [false, false] : thrown ? [true, true] : r(4) > 0 ? [true, false] : [false, true],
    wheel: wet ? null : [r(4) > 0 ? 0 : 1, Math.floor((r(5) * 0.5 + 0.5) * 0.999 * 97)],
  };
  cache.set(v, s);
  return s;
}
