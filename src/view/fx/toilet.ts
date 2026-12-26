import * as THREE from 'three';
import type { VehicleState } from '../../core/types/state.ts';
import { SHARD } from './bits.ts';
import { fountain } from './blasts.ts';
import { rand, srand } from './common.ts';
import { LIT } from './sprites.ts';
import { cone, frame, groundOf, some, type FxStage } from './stage.ts';

const _p = new THREE.Vector3(), RIM = 1.7, BOWL = 0.6, RUNS_S = 14;
const due = new WeakMap<VehicleState, number>();
function drops(s: FxStage, x: number, y: number, z: number, n: number, speed: number, spread: number, size: number): void {
  const [r, g, b] = groundOf(s, 'water').soil;
  frame(0, 1, 0);
  for (let i = some(n * s.density); i > 0; i--) {
    const d = cone(spread), v = speed * rand(0.45, 1), q = size * rand(0.5, 1.2);
    s.sp.add(LIT, x + d.x * 0.3, y, z + d.z * 0.3, rand(0.8, 1.7), 1).vel(d.x * v, d.y * v, d.z * v).size(q * 0.5, q * 1.7, 1.4).move(0.35, -9, 0.5).rgb(r, g, b).fade(0.85, 0.02, 0.35).tile('splash').along(d.x, d.y, d.z, rand(1.2, 1.9)).soft(0.4);
  }
}
export function bigFlush(s: FxStage, x: number, y: number, z: number): void {
  for (const [h, late] of [[11, 0], [8, 0.14], [6, 0.4]] as const) fountain(s, x + srand() * 0.4, y + 0.8, z + srand() * 0.4, h, 'water', srand() * 0.12, 1, srand() * 0.12, late);
  drops(s, x, y + RIM, z, 46, 15, 0.75, 1);
  frame(0, 1, 0);
  for (let i = some(60 * s.density); i > 0; i--) {
    const d = cone(1.15), v = rand(5, 17), k = rand(0.12, 0.42), t = rand(0.72, 0.92);
    s.bits.add(SHARD, x + d.x, y + rand(0.6, 2.4), z + d.z, d.x * v, d.y * v, d.z * v, k, k * rand(0.5, 0.9), k * rand(0.18, 0.4), rand(5, 9)).look(t, t, t * 1.02, 0, 0.8);
  }
  s.kick(0.55, Math.hypot(x - s.cam.x, y - s.cam.y, z - s.cam.z));
}
export function leak(s: FxStage, dt: number, v: VehicleState, dead: number, d: number): void {
  if (dead > RUNS_S || d > 600) return;
  const left = 1 - dead / RUNS_S, n = (due.get(v) ?? 0) + dt * 26 * (0.35 + 0.65 * left), k = Math.floor(n);
  due.set(v, n - k);
  if (!k) return;
  _p.set(0, RIM, BOWL).applyQuaternion(v.quat).add(v.pos);
  drops(s, _p.x, _p.y, _p.z, k / Math.max(0.3, s.density), 3 + 6.5 * left * (0.85 + 0.15 * Math.sin(dead * 5)), 0.2, 0.55);
}
export function wake(s: FxStage, dt: number, v: VehicleState, d: number): void {
  const fast = Math.hypot(v.vel.x, v.vel.z);
  if (d > 160 || fast < 3) return;
  const n = (due.get(v) ?? 0) + dt * Math.min(9, fast * 0.45), k = Math.floor(n);
  due.set(v, n - k);
  if (!k) return;
  _p.set(srand() * 0.8, RIM + 0.1, -0.5).applyQuaternion(v.quat).add(v.pos);
  const [r, g, b] = groundOf(s, 'water').soil;
  s.sp.add(LIT, _p.x, _p.y, _p.z, rand(0.4, 0.8), 0).vel(v.vel.x * 0.7 + srand(), rand(1, 2.6), v.vel.z * 0.7 + srand()).size(0.1, rand(0.2, 0.45), 1.4).move(0.5, -8, 0.4).rgb(r, g, b).fade(0.6, 0.05, 0.4).tile('splash').soft(0.3);
}
