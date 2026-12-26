import { Vector3 } from 'three';
import { clamp } from '../../core/math.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { Tow, VehicleState, WorldState } from '../../core/types/state.ts';
import type { V3 } from '../../core/types/ids.ts';
import { getDef } from '../../content/index.ts';
import { yawInertia } from './ram.ts';
import { groundSpec, type GroundSpec } from './spec.ts';
import { groundMem } from './state.ts';

const REACH_M = 8, ROLLING_MS = 1.5, SHORT_M = 4, LONG_M = 8;
const STIFF = 400e3, DAMP = 0.5;
export const SNAP_M = 1.5;
const TAUT_S = 0.4;
const ROOM_M = 1.5;

const hooks = new WeakMap<GroundDef, { front: V3; rear: V3 }>();
export function hooksOf(def: GroundDef): { front: V3; rear: V3 } {
  let h = hooks.get(def);
  if (h) return h;
  const low = Math.max(0.6, def.running.clearance + 0.1), at = (end: 1 | -1): V3 => {
    let best: V3 | null = null;
    for (let y = low; y < low + 0.45; y += 0.05) for (const { group, material, verts } of def.plates) {
      if (group !== 'hull' || material === 'spaced') continue;
      let z = NaN, inside = false;
      for (let i = 0, k = verts.length - 1; i < verts.length; k = i++) {
        const [ax, ay] = verts[i], [bx, by] = verts[k];
        if ((ay > y) !== (by > y) && 0 < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      }
      if (!inside) continue;
      const [a, b, c] = verts as [V3, V3, V3], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2], nz = ux * wy - uy * wx;
      if (Math.abs(nz) > 1e-6) z = a[2] - ((uy * wz - uz * wy) * -a[0] + (uz * wx - ux * wz) * (y - a[1])) / nz;
      if (z * end > (best ? best[2] * end + 0.01 : 0)) best = [0, y, z];
    }
    return best ?? [0, low, (end * def.dims[2]) / 2];
  };
  h = { front: at(1), rear: at(-1) };
  hooks.set(def, h);
  return h;
}

const a = new Vector3(), b = new Vector3(), d = new Vector3(), e = new Vector3(), fwd = new Vector3();
export const hookAt = (v: VehicleState, h: V3, out: Vector3): Vector3 => out.set(...h).applyQuaternion(v.quat).add(v.pos);
const outward = (v: VehicleState, end: number, dx: number, dz: number) => { fwd.set(0, 0, end).applyQuaternion(v.quat); return fwd.x * dx + fwd.z * dz; };

function pair(v: VehicleState, o: VehicleState) {
  const hv = hooksOf(getDef(v.defId) as GroundDef), ho = hooksOf(getDef(o.defId) as GroundDef);
  let best = { mine: hv.rear, theirs: ho.front, metres: Infinity }, least = Infinity;
  for (const [mine, i] of [[hv.rear, -1], [hv.front, 1]] as const) for (const [theirs, k] of [[ho.front, 1], [ho.rear, -1]] as const) {
    d.subVectors(hookAt(o, theirs, b), hookAt(v, mine, a));
    const metres = d.length(), l = Math.hypot(d.x, d.z) || 1, away = Math.max(0, -outward(v, i, d.x / l, d.z / l) - 0.2) + Math.max(0, outward(o, k, d.x / l, d.z / l) - 0.2);
    if (metres + away * 4 < least) { least = metres + away * 4; best = { mine, theirs, metres }; }
  }
  return best;
}
export function towedBy(w: Pick<WorldState, 'vehicles'>, v: VehicleState): VehicleState | null {
  for (const o of w.vehicles.values()) if (o.tow?.otherId === v.id) return o;
  return null;
}

export interface TowOffer { otherId: number | null; reason: string | null; }
interface Hookable { other: VehicleState; tow: Tow; }
function look(w: WorldState, v: VehicleState): { hit: Hookable | null; reason: string | null } {
  let hit: Hookable | null = null, least = Infinity, reason: string | null = null;
  for (const o of w.vehicles.values()) {
    if (o === v || o.id === v.id || (o.alive && o.team !== v.team) || getDef(o.defId).kind !== 'ground' || o.pos.distanceToSquared(v.pos) > 900) continue;
    const { mine, theirs, metres } = pair(v, o);
    if (metres > REACH_M || metres >= least) continue;
    least = metres;
    const no = towedBy(w, o) || o.tow?.otherId === v.id ? `${o.name} is on a cable already` : o.vel.length() > ROLLING_MS ? 'Both must stand still to hook on' : null;
    reason = no;
    hit = no ? null : { other: o, tow: { otherId: o.id, mine: [...mine], theirs: [...theirs], lengthM: clamp(metres + 0.2, SHORT_M, LONG_M) } };
  }
  return { hit, reason: least < Infinity ? reason : 'Nobody near enough to hook on to' };
}
export function towOffer(w: WorldState, v: VehicleState): TowOffer {
  const by = v.tow ? null : towedBy(w, v);
  if (v.tow || by) return { otherId: by ? by.id : v.tow!.otherId, reason: null };
  if (!v.alive || getDef(v.defId).kind !== 'ground') return { otherId: null, reason: 'Only ground vehicles can tow' };
  if (v.vel.length() > ROLLING_MS) return { otherId: null, reason: 'Stop to hook on' };
  const { hit, reason } = look(w, v);
  return { otherId: hit?.other.id ?? null, reason };
}
export function hookOn(w: WorldState, v: VehicleState): Tow | null { return look(w, v).hit?.tow ?? null; }

export function stretchOf(v: VehicleState, o: VehicleState, tow: Tow, aheadV = 0, aheadO = 0): number {
  hookAt(v, tow.mine, a).addScaledVector(v.vel, aheadV);
  hookAt(o, tow.theirs, b).addScaledVector(o.vel, aheadO);
  return a.distanceTo(b) - tow.lengthM;
}

interface End { v: VehicleState; s: GroundSpec; x: number; z: number; dir: Vector3; turn: number; soft: number; }
const end = (): End => ({ v: null!, s: null!, x: 0, z: 0, dir: new Vector3(), turn: 0, soft: 0 });
const ends = [end(), end()] as const;
function grab(n: End, v: VehicleState, s: GroundSpec, hook: Vector3, held: boolean) {
  n.v = v; n.s = s; n.x = hook.x - v.pos.x; n.z = hook.z - v.pos.z;
  e.set(0, 1, 0).applyQuaternion(v.quat);
  n.dir.copy(d);
  if (e.y > 0.5) n.dir.addScaledVector(e, -d.dot(e));
  n.turn = n.z * n.dir.x - n.x * n.dir.z;
  n.soft = held ? 0 : n.dir.lengthSq() / s.mass + n.turn ** 2 / yawInertia(s);
}
const speed = (n: End) => n.v.vel.dot(n.dir) + n.v.angVel.y * n.turn;
function give(n: End, j: number, dt: number) {
  const m = groundMem(n.v, n.s);
  m.taut = TAUT_S;
  fwd.set(0, 0, 1).applyQuaternion(n.v.quat);
  m.tug = (n.dir.dot(fwd) * j) / (n.s.mass * dt);
  if (n.soft === 0) return;
  n.v.vel.addScaledVector(n.dir, j / n.s.mass);
  n.v.angVel.y += (n.turn * j) / yawInertia(n.s);
}
export function pull(v: VehicleState, o: VehicleState, tow: Tow, heldV: boolean, heldO: boolean, dt: number): void {
  hookAt(v, tow.mine, a);
  hookAt(o, tow.theirs, b);
  d.subVectors(b, a);
  const metres = d.length(), stretch = metres - tow.lengthM;
  if (metres < 0.1) return;
  d.multiplyScalar(1 / metres);
  const [n, k] = ends, vs = groundSpec(getDef(v.defId) as GroundDef), os = groundSpec(getDef(o.defId) as GroundDef);
  grab(n, v, vs, a, heldV);
  grab(k, o, os, b, heldO);
  const opens = speed(k) - speed(n), over = stretch + opens * dt, led = groundMem(o, os);
  led.led = TAUT_S;
  led.check = opens < 0 ? Math.min(os.brake, opens ** 2 / Math.max(0.6, 2 * (metres - ROOM_M))) : 0;
  if (over <= 0 || n.soft + k.soft === 0) return;
  const c = 2 * DAMP * Math.sqrt((STIFF * vs.mass * os.mass) / (vs.mass + os.mass));
  const j = clamp((dt * (STIFF * over + c * opens)) / (1 + dt * (c + dt * STIFF) * (n.soft + k.soft)), 0, STIFF * SNAP_M * dt);
  if (j <= 0) return;
  give(n, j, dt);
  give(k, -j, dt);
}
