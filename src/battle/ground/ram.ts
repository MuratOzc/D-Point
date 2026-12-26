import { Quaternion, Vector3 } from 'three';
import { clamp } from '../../core/math.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import { groundSpec, type GroundSpec } from './spec.ts';
import { groundMem } from './state.ts';

const push = { nx: 0, nz: 0, depth: 0, first: true };
const dir = new Vector3(), arm = new Vector3(), inv = new Quaternion();
const STACK_M = 3, APART_MS = 3, REACH2_M = 200, MID_M = 1.07;

const climb = ({ x, y, z, w }: Quaternion, dx: number, dz: number) => -(2 * (x * y - w * z) * dx + 2 * (y * z + w * x) * dz) / Math.max(0.5, 1 - 2 * (x * x + z * z));
export const stacked = (a: VehicleState, b: VehicleState): boolean => {
  const dx = (b.pos.x - a.pos.x) / 2, dz = (b.pos.z - a.pos.z) / 2;
  return Math.abs(b.pos.y + climb(b.quat, -dx, -dz) - a.pos.y - climb(a.quat, dx, dz)) > STACK_M;
};
interface Hull { at: Vector3; axes: [f: Vector3, r: Vector3, u: Vector3]; half: [l: number, w: number, h: number]; }
const hull = (): Hull => ({ at: new Vector3(), axes: [new Vector3(), new Vector3(), new Vector3()], half: [0, 0, 0.72] });
const hullA = hull(), hullB = hull();
const pose = (h: Hull, v: VehicleState, s: GroundSpec) => {
  const [f, r, u] = h.axes;
  f.set(0, 0, 1).applyQuaternion(v.quat);
  r.set(1, 0, 0).applyQuaternion(v.quat);
  u.set(0, 1, 0).applyQuaternion(v.quat);
  h.at.copy(v.pos).addScaledVector(u, MID_M);
  h.half[0] = s.halfL; h.half[1] = s.halfW;
  return h;
};
const width = (h: Hull, n: Vector3) => h.half[0] * Math.abs(h.axes[0].dot(n)) + h.half[1] * Math.abs(h.axes[1].dot(n)) + h.half[2] * Math.abs(h.axes[2].dot(n));
function touch(a: Hull, b: Hull, apart: boolean) {
  if (apart) for (const { axes: [, , u] } of [a, b]) if (width(a, u) + width(b, u) <= Math.abs(dir.subVectors(a.at, b.at).dot(u))) return false;
  push.depth = Infinity;
  for (let i = 0; i < 4; i++) {
    const n = (i < 2 ? a : b).axes[i % 2], level = Math.hypot(n.x, n.z);
    if (level < 0.3) continue;
    const d = dir.subVectors(a.at, b.at).dot(n), depth = width(a, n) + width(b, n) - Math.abs(d);
    if (depth <= 0) return false;
    if (depth / level < push.depth) { const s = (d < 0 ? -1 : 1) / level; push.depth = depth / level; push.nx = n.x * s; push.nz = n.z * s; push.first = i < 2; }
  }
  return push.depth < Infinity;
}

interface Point { x: number; z: number; gap: number; n: number; t: number; }
const point = (): Point => ({ x: 0, z: 0, gap: 0, n: 0, t: 0 });
const points = [point(), point(), point()];
const NOSE_M = 0.3, SIDE_M = 0.06;
function meet(a: Hull, b: Hull) {
  const ref = push.first ? a : b, inc = push.first ? b : a, k = push.first ? -1 : 1, mx = push.nx * k, mz = push.nz * k, tx = -mz, tz = mx;
  const flat = (h: Hull, i: number): [number, number] => { const v = h.axes[i], l = Math.hypot(v.x, v.z) || 1; return [v.x / l, v.z / l]; };
  const f = flat(inc, 0), s = flat(inc, 1), df = f[0] * mx + f[1] * mz, ds = s[0] * mx + s[1] * mz, end = Math.abs(df) >= Math.abs(ds);
  const n = end ? f : s, out = -Math.sign(end ? df : ds) * inc.half[end ? 0 : 1], along = end ? s : f, half = inc.half[end ? 1 : 0];
  const rf = flat(ref, 0), nose = Math.abs(rf[0] * mx + rf[1] * mz) > 0.7, side = ref.half[nose ? 1 : 0], bend = (nose ? NOSE_M : SIDE_M) / side ** 2, bow = (end ? NOSE_M : SIDE_M) / half ** 2;
  const cx = inc.at.x - ref.at.x + n[0] * out, cz = inc.at.z - ref.at.z + n[1] * out;
  const u0 = cx * tx + cz * tz, du = along[0] * tx + along[1] * tz, dg = along[0] * mx + along[1] * mz;
  let lo = -half, hi = half;
  if (Math.abs(du) > 1e-3) {
    const p = (-side - u0) / du, q = (side - u0) / du;
    lo = clamp(Math.min(p, q), -half, half);
    hi = clamp(Math.max(p, q), -half, half);
  }
  const gap = (e: number) => dg * e + bend * (u0 + du * e) ** 2 + bow * e * e, first = clamp(-(dg + 2 * bend * u0 * du) / (2 * (bend * du * du + bow)), lo, hi), least = gap(first);
  for (let i = 0; i < 3; i++) {
    const e = i === 0 ? first : i === 1 ? lo : hi, p = points[i];
    p.x = ref.at.x + cx + along[0] * e; p.z = ref.at.z + cz + along[1] * e; p.gap = gap(e) - least; p.n = p.t = 0;
  }
}

export const yawInertia = (s: GroundSpec): number => s.mass * (s.iz + (s.halfL ** 2) / 3);
const BOUNCE = 0.06, GRIND = 0.12, PASSES = 8;
const STEADY_MS = 0.3;
const WEDGE = 0.16, KNOCK_MS = 1.5, LIFT_MS = 1.1;

function strike(a: VehicleState, as: GroundSpec, b: VehicleState, bs: GroundSpec, heldA: boolean, dt: number): number {
  const { nx, nz } = push, tx = -nz, tz = nx, { x: ax, z: az } = a.vel, { x: bx, z: bz } = b.vel;
  meet(hullA, hullB);
  const ma = heldA ? 0 : 1 / as.mass, mb = 1 / bs.mass, ia = heldA ? 0 : 1 / yawInertia(as), ib = 1 / yawInertia(bs);
  const lever = (p: Point, v: VehicleState, x: number, z: number) => (p.z - v.pos.z) * x - (p.x - v.pos.x) * z;
  const speed = (p: Point, x: number, z: number) => (a.vel.x - b.vel.x) * x + (a.vel.z - b.vel.z) * z + a.angVel.y * lever(p, a, x, z) - b.angVel.y * lever(p, b, x, z);
  const give = (p: Point, x: number, z: number, j: number) => {
    a.vel.x += x * j * ma; a.vel.z += z * j * ma; a.angVel.y += lever(p, a, x, z) * j * ia;
    b.vel.x -= x * j * mb; b.vel.z -= z * j * mb; b.angVel.y -= lever(p, b, x, z) * j * ib;
  };
  const soft = (p: Point, x: number, z: number) => 1 / (ma + mb + lever(p, a, x, z) ** 2 * ia + lever(p, b, x, z) ** 2 * ib);
  const closing = Math.max(0, -speed(points[0], nx, nz)), back = closing > 1 ? BOUNCE * closing : 0;
  for (let pass = 0; pass < PASSES; pass++) for (const p of points) {
    const was = p.n, slid = p.t;
    p.n = Math.max(0, was + ((p === points[0] ? back : -p.gap / dt) - speed(p, nx, nz)) * soft(p, nx, nz));
    give(p, nx, nz, p.n - was);
    p.t = clamp(slid - speed(p, tx, tz) * soft(p, tx, tz), -GRIND * p.n, GRIND * p.n);
    give(p, tx, tz, p.t - slid);
  }
  if (!heldA) follow(a, ax, az);
  follow(b, bx, bz);
  let blow = 0, x = 0, z = 0;
  for (const p of points) { blow += p.n; x += p.x * p.n; z += p.z * p.n; }
  if (blow > 0) {
    x /= blow;
    z /= blow;
    if (as.mass > bs.mass) heave(b, bs, blow * clamp(as.mass / bs.mass - 1, 0, 2), x, z); else if (!heldA) heave(a, as, blow * clamp(bs.mass / as.mass - 1, 0, 2), x, z);
    const am = groundMem(a, as), bm = groundMem(b, bs);
    if (closing < STEADY_MS) {
      am.press = (Math.hypot(bm.accF, bm.accL) * bs.mass) / as.mass;
      bm.press = (Math.hypot(am.accF, am.accL) * as.mass) / bs.mass;
    }
    if (a.alive) a.spread = Math.min(40, a.spread + (blow * 5) / as.mass);
    if (b.alive) b.spread = Math.min(40, b.spread + (blow * 5) / bs.mass);
  }
  return closing;
}
function follow(v: VehicleState, wasX: number, wasZ: number) {
  dir.set(0, 1, 0).applyQuaternion(v.quat);
  if (v.grounded && dir.y > 0.5) v.vel.y -= ((v.vel.x - wasX) * dir.x + (v.vel.z - wasZ) * dir.z) / dir.y;
}
function heave(v: VehicleState, s: GroundSpec, blow: number, x: number, z: number) {
  const up = Math.min(LIFT_MS, (blow / s.mass - KNOCK_MS) * WEDGE);
  if (up <= 0) return;
  dir.set(x - v.pos.x, 0, z - v.pos.z).applyQuaternion(inv.copy(v.quat).invert());
  v.vel.y += up * 0.5;
  v.angVel.x -= clamp((dir.z * up) / s.ix, -0.8, 0.8);
  v.angVel.z += clamp((dir.x * up) / s.iz, -0.8, 0.8);
}

const ROCK = 0.9;
export function knock(v: VehicleState, def: GroundDef, at: Vector3, j: Vector3): void {
  const s = groundSpec(def), m = groundMem(v, s), { x: wasX, z: wasZ } = v.vel, x = at.x - v.pos.x, z = at.z - v.pos.z;
  v.vel.x += j.x / s.mass;
  v.vel.z += j.z / s.mass;
  follow(v, wasX, wasZ);
  v.vel.y += Math.max(0, j.y) / s.mass;
  v.angVel.y += (z * j.x - x * j.z) / yawInertia(s);
  inv.copy(v.quat).invert();
  const p = arm.set(x, at.y - v.pos.y, z).applyQuaternion(inv), r = dir.copy(j).applyQuaternion(inv).divideScalar(s.mass);
  v.angVel.x += clamp((p.y * r.z - p.z * r.y) / s.ix, -ROCK, ROCK);
  v.angVel.z += clamp((p.x * r.y - p.y * r.x) / s.iz, -ROCK, ROCK);
  m.still = 0;
  m.nudged = LEAN_S;
}

const near = (a: VehicleState, b: VehicleState) => a !== b && a.id !== b.id && (b.pos.x - a.pos.x) ** 2 + (b.pos.z - a.pos.z) ** 2 < REACH2_M;
const part = (depth: number, closing: number, dt: number) => clamp(depth - 0.02, 0, (closing + APART_MS) * dt);
const LEAN_S = 0.3;

export interface Rammed { id: number; speed: number; }
export function hitVehicles(v: VehicleState, spec: GroundSpec, others: Iterable<VehicleState>, throttle: number, dt: number): Rammed | null {
  let worst: Rammed | null = null;
  for (const o of others) {
    if (!near(v, o)) continue;
    const od = getDef(o.defId);
    if (od.kind !== 'ground') continue;
    const os = groundSpec(od);
    if (!touch(pose(hullA, v, spec), pose(hullB, o, os), stacked(v, o))) continue;
    const { nx, nz, depth } = push, share = os.mass / (os.mass + spec.mass), m = groundMem(v, spec), om = groundMem(o, os);
    const closing = strike(v, spec, o, os, false, dt), out = part(depth, closing, dt);
    v.pos.x += nx * out * share;
    v.pos.z += nz * out * share;
    o.pos.x -= nx * out * (1 - share);
    o.pos.z -= nz * out * (1 - share);
    m.nudged = om.nudged = LEAN_S;
    dir.set(0, 0, 1).applyQuaternion(v.quat);
    if (-throttle * (dir.x * nx + dir.z * nz) > 0.2) m.shove = LEAN_S;
    if (closing > 0.5 && (!worst || closing > worst.speed)) worst = { id: o.id, speed: closing };
  }
  return worst;
}

/** Two clocks never name the same moment for a blow: this long after it, a report may still speak of the approach. */
const BLUR_S = 0.12, FRESH_S = 0.25, AHEAD_S = 0.25;
const LOST_MS = 0.7;
interface Yield { by: number; at: number; hit: number; x: number; z: number; w: number; }
const yields = new WeakMap<VehicleState, Yield>();
export interface Report { ago: number; before: readonly { at: number; vel: Vector3 }[]; }
export function pushAside(v: VehicleState, def: GroundDef, others: Iterable<VehicleState>, time: number, dt: number, { ago, before }: Report): void {
  const spec = groundSpec(def), { x: px, z: pz } = v.pos, { x: vx, y: vy, z: vz } = v.vel, w = v.angVel.y, was = v.spread, late = clamp(ago, 0, AHEAD_S);
  for (const o of others) {
    if (!near(v, o)) continue;
    const od = getDef(o.defId);
    if (od.kind !== 'ground') continue;
    const os = groundSpec(od), last = yields.get(o), y = last && last.by === v.id && time - last.at <= FRESH_S ? last : null;
    const since = y ? Math.min(late, time - y.hit) : 0, untold = y !== null && time - late < y.hit;
    if (untold) { v.vel.x = y.x; v.vel.z = y.z; v.angVel.y = y.w; }
    v.pos.x = px + (untold ? vx * (late - since) + y.x * since : vx * late);
    v.pos.z = pz + (untold ? vz * (late - since) + y.z * since : vz * late);
    if (touch(pose(hullA, v, spec), pose(hullB, o, os), stacked(v, o))) {
      const { nx, nz, depth } = push, comes = (x: number, z: number): number => -(x * nx + z * nz);
      let closing: number;
      if (!y) {
        let came = comes(vx, vz) + LOST_MS;
        for (const { at, vel } of before) if (time - at < BLUR_S && comes(vel.x, vel.z) > came) { came = comes(vel.x, vel.z); v.vel.x = vel.x; v.vel.z = vel.z; }
        closing = strike(v, spec, o, os, false, dt);
        yields.set(o, { by: v.id, at: time, hit: time, x: v.vel.x, z: v.vel.z, w: v.angVel.y });
      } else {
        const over = time - y.hit < BLUR_S ? Math.max(0, comes(v.vel.x, v.vel.z) - comes(y.x, y.z)) : 0;
        v.vel.x += nx * over;
        v.vel.z += nz * over;
        closing = strike(v, spec, o, os, true, dt);
        y.at = time;
      }
      const out = part(depth, closing, dt);
      o.pos.x -= nx * out;
      o.pos.z -= nz * out;
      groundMem(o, os).nudged = LEAN_S;
    }
    v.pos.x = px; v.pos.z = pz;
    v.vel.set(vx, vy, vz);
    v.angVel.y = w;
    v.spread = was;
  }
}
