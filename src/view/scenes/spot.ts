import * as THREE from 'three';
import { clamp, wrapPi } from '../../core/math.ts';
import type { BattleMap, MapProp } from '../../world/types.ts';

export interface Ground { scene: THREE.Scene; map: BattleMap; sun: THREE.Vector3; adopt: (o: THREE.Object3D) => void; destroyed: ReadonlySet<number>; }
export interface Spot { x: number; z: number; yaw: number; side: 1 | -1; camera: number; }
export const CORNER = 0.66;
const SEARCH_M = [38, 52, 68, 86, 108, 135, 0], ROOM_M = 6.5;
const UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion();
const props: MapProp[] = [];

export function findSpot({ map, sun, destroyed }: Ground, at: { x: number; z: number; yaw: number }, room = ROOM_M): Spot {
  const found: { x: number; z: number; cost: number }[] = [], H = map.groundHalf - 24;
  for (const r of SEARCH_M) for (let i = 0; i < (r ? 24 : 1); i++) {
    const a = at.yaw + Math.PI + (i / 24) * Math.PI * 2, x = at.x + Math.sin(a) * r, z = at.z + Math.cos(a) * r, y = map.height(x, z);
    if (Math.abs(x) > H || Math.abs(z) > H || y < map.waterLevel + 0.6) continue;
    const n = map.normal(x, z, _n);
    if (n.y < 0.965) continue;
    let bump = 0, cost = r ? Math.abs(r - 60) * 0.006 : 1.5;
    for (let k = 0; k < 12; k++) { const u = Math.sin(k * 0.5236) * 5, v = Math.cos(k * 0.5236) * 5; bump = Math.max(bump, Math.abs(map.height(x + u, z + v) - (y - (n.x * u + n.z * v) / n.y))); }
    if (bump > 0.9) continue;
    cost += bump * 1.6 + (1 - n.y) * 14 - (map.surface(x, z) === 'grass' ? 0 : 0.55);
    let blocked = false;
    for (const p of map.queryProps(x, z, room + 12.5, props)) {
      if (destroyed.has(p.id) || p.half[1] < 0.35) continue;
      const d = Math.hypot(p.x - x, p.z - z) - Math.max(p.half[0], p.half[2]);
      if (d < room) { blocked = true; break; }
      cost += 0.35 * (1 - (d - room) / 14);
    }
    if (!blocked) found.push({ x, z, cost });
  }
  found.sort((a, b) => a.cost - b.cost);
  let best: Spot | null = null, top = -Infinity;
  const flat = Math.hypot(sun.x, sun.z) || 1;
  for (const f of found.slice(0, 10)) for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a), y = map.height(f.x, f.z) + 1.6;
    _a.set(f.x, y, f.z);
    _b.set(dx, 0.14, dz).normalize();
    if (map.raycastTerrain(_a, _b, 21) >= 0 || map.raycastProps(_a, _b, 21, destroyed)) continue;
    _b.set(-dx, 0.035, -dz).normalize();
    const land = map.raycastTerrain(_a, _b, 900), prop = map.raycastProps(_a, _b, land < 0 ? 900 : land, destroyed), open = Math.min(1, (prop?.dist ?? (land < 0 ? 900 : land)) / 500);
    const light = (dx * sun.x + dz * sun.z) / flat, ahead = -(dx * Math.sin(at.yaw) + dz * Math.cos(at.yaw));
    const score = open * 1.1 - Math.abs(light - 0.55) * 1.2 + ahead * 0.35 - f.cost;
    if (score > top) {
      top = score;
      const side = sun.x * dz - sun.z * dx > 0 ? 1 : -1;
      best = { x: f.x, z: f.z, yaw: a - side * CORNER, side, camera: a };
    }
  }
  return best ?? { x: at.x, z: at.z, yaw: at.yaw, side: 1, camera: at.yaw + CORNER };
}
/** Turns the camera so that a point stands at a place of the picture, given from -1 to 1. */
export function aim(cam: THREE.PerspectiveCamera, at: THREE.Vector3, nx: number, ny: number) {
  const tan = Math.tan((cam.fov * Math.PI) / 360), a = nx * tan * cam.aspect, b = ny * tan, dx = at.x - cam.position.x, dy = at.y - cam.position.y, dz = at.z - cam.position.z, len = Math.hypot(dx, dy, dz) || 1;
  const pitch = Math.asin(clamp((dy / len) * Math.sqrt((1 + a * a + b * b) / (1 + b * b)), -1, 1)) - Math.atan(b), yaw = wrapPi(Math.atan2(dx, dz) + Math.atan2(a, Math.cos(pitch) - b * Math.sin(pitch)));
  cam.up.copy(UP);
  cam.quaternion.setFromAxisAngle(UP, yaw + Math.PI).multiply(_q.setFromAxisAngle(X, pitch));
}
