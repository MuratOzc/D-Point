import { Quaternion, Vector3 } from 'three';
import type { BattleMap, MapProp } from '../../world/types.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { MAX_PUSH, pushT, pushesThrough, speedKept, strip } from '../../world/structures/rules.ts';
import { heftOf, keptBy, movable } from '../../world/props/heft.ts';
import { boundsOf, outline, partNear, partsOf, sliceOf, type Band, type Bounds } from '../../world/props/shape.ts';
import { groundSpec, type GroundSpec } from './spec.ts';
import { type GroundMem } from './state.ts';

interface Rect { x: number; z: number; fx: number; fz: number; hw: number; hl: number; }
interface Push { nx: number; nz: number; depth: number; }
const push: Push = { nx: 0, nz: 0, depth: 0 };

const found: Push = { nx: 0, nz: 0, depth: 0 };
const GRAZE_M = 0.08;
function overlap(a: Rect) {
  const { n, pts } = outline;
  let graze = 0, side = 0;
  found.depth = Infinity;
  for (let i = -2; i < n; i++) {
    let nx: number, nz: number;
    if (i === -2) { nx = a.fx; nz = a.fz; } else if (i === -1) { nx = a.fz; nz = -a.fx; } else {
      const k = i * 2, j = ((i + 1) % n) * 2, ex = pts[j] - pts[k], ez = pts[j + 1] - pts[k + 1], l = Math.hypot(ex, ez);
      if (l < 1e-4) continue;
      nx = ez / l; nz = -ex / l;
    }
    const r = Math.abs(a.fx * nx + a.fz * nz) * a.hl + Math.abs(a.fz * nx - a.fx * nz) * a.hw, at = a.x * nx + a.z * nz;
    let lo = Infinity, hi = -Infinity;
    for (let q = 0; q < n; q++) { const d = pts[q * 2] * nx + pts[q * 2 + 1] * nz; if (d < lo) lo = d; if (d > hi) hi = d; }
    const back = at + r - lo, on = hi - at + r;
    if (back <= 0 || on <= 0) return false;
    const depth = Math.min(back, on);
    if (i === -1 && depth < GRAZE_M) { graze = depth; side = back < on ? -1 : 1; }
    if (depth < found.depth) { const s = back < on ? -1 : 1; found.depth = depth; found.nx = nx * s; found.nz = nz * s; }
  }
  if (side) { found.depth = graze; found.nx = a.fz * side; found.nz = -a.fx * side; }
  return true;
}
const arm = (a: Rect, nx: number, nz: number) => {
  const f = -(a.fx * nx + a.fz * nz), s = -(a.fz * nx - a.fx * nz);
  const kf = Math.abs(f) < 0.05 ? 0 : Math.sign(f) * a.hl, ks = Math.abs(s) < 0.05 ? 0 : Math.sign(s) * a.hw;
  return { x: a.fx * kf + a.fz * ks, z: a.fz * kf - a.fx * ks };
};

const dir = new Vector3(), self: Rect = { x: 0, z: 0, fx: 0, fz: 1, hw: 0, hl: 0 }, top: Rect = { ...self };
const rect = (r: Rect, x: number, z: number, q: Quaternion, hw: number, hl: number) => {
  dir.set(0, 0, 1).applyQuaternion(q);
  const l = Math.hypot(dir.x, dir.z) || 1;
  r.x = x; r.z = z; r.fx = dir.x / l; r.fz = dir.z / l; r.hw = hw; r.hl = hl * Math.max(0.6, l);
  return r;
};

function bounce(v: VehicleState, spec: GroundSpec, nx: number, nz: number, share: number, closing: number, r = arm(self, nx, nz)) {
  const t = r.z * nx - r.x * nz, inertia = spec.iz + (spec.halfL ** 2) / 3;
  const j = (closing * share) / (1 + (t * t) / inertia);
  v.vel.x += nx * j;
  v.vel.z += nz * j;
  v.angVel.y += (t * j) / inertia;
}
const approachSpeed = (v: VehicleState, nx: number, nz: number) => {
  const r = arm(self, nx, nz);
  return -(v.vel.x * nx + v.vel.z * nz + v.angVel.y * (r.z * nx - r.x * nz));
};

const nearby: MapProp[] = [];
export const CLIMB_M = 0.6;
const climb = (p: MapProp, def: GroundDef) => (p.part ? Math.min(0.55, def.running.wheelRadius + 0.1) : CLIMB_M);
const turrets = new WeakMap<GroundDef, number>();
export function turretHalf(def: GroundDef): number {
  let r = turrets.get(def);
  if (r === undefined) turrets.set(def, (r = Math.min(def.dims[0] / 2, Math.max(0, ...def.plates.filter((p) => p.group === 'turret').flatMap((p) => p.verts.map((v) => Math.abs(v[0])))))));
  return r;
}
const touches: Push[] = [], band: Band = { px: 0, py: 0, pz: 0, gx: 0, gz: 0, lo: 0, hi: 0 }, box: Bounds = { x: 0, z: 0, hx: 0, hz: 0, y0: 0, y1: 0 };
function stand(v: Pick<VehicleState, 'pos' | 'quat'>, def: GroundDef, grow = 0) {
  const { halfW, halfL } = groundSpec(def), { x, y, z } = v.pos;
  rect(self, x, z, v.quat, halfW + grow, halfL + grow);
  const [px, , pz] = def.turret.pivot, r = turretHalf(def) + grow;
  rect(top, x + self.fz * px + self.fx * pz, z - self.fx * px + self.fz * pz, v.quat, r, r);
  dir.set(0, 1, 0).applyQuaternion(v.quat);
  const level = dir.y < 0.5;
  band.px = x; band.py = y; band.pz = z;
  band.gx = level ? 0 : -dir.x / dir.y; band.gz = level ? 0 : -dir.z / dir.y;
}
function apart(yaw: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw), dx = self.x - box.x, dz = self.z - box.z, dot = Math.abs(self.fx * s + self.fz * c), cross = Math.abs(self.fx * c - self.fz * s), hl = Math.max(self.hl, Math.hypot(top.x - self.x, top.z - self.z) + top.hl);
  return Math.abs(dx * c - dz * s) > box.hx + self.hw * dot + hl * cross || Math.abs(dx * s + dz * c) > box.hz + hl * dot + self.hw * cross
    || Math.abs(dx * self.fx + dz * self.fz) > hl + box.hz * dot + box.hx * cross || Math.abs(dx * self.fz - dz * self.fx) > self.hw + box.hx * dot + box.hz * cross;
}
function touch(p: MapProp, def: GroundDef) {
  touches.length = 0;
  push.depth = 0;
  boundsOf(p, box);
  const reach = Math.hypot(self.hw, self.hl), tilt = Math.hypot(band.gx, band.gz) * reach, lo = climb(p, def), deck = groundSpec(def).deck, roof = def.dims[1];
  if (box.y1 < band.py + lo - tilt || box.y0 > band.py + roof + tilt || apart(p.yaw)) return false;
  const round = Math.max(reach, Math.hypot(top.x - self.x, top.z - self.z) + 1.42 * top.hw), y0 = band.py + lo - tilt, y1 = band.py + roof + tilt;
  for (let i = partsOf(p) - 1; i >= 0; i--) {
    if (!partNear(p, i, self.x, self.z, round, y0, y1)) continue;
    band.lo = lo; band.hi = deck;
    if (!sliceOf(p, i, band) || !overlap(self)) {
      band.lo = deck; band.hi = roof;
      if (!sliceOf(p, i, band) || !overlap(top)) continue;
    }
    touches.push({ ...found });
    if (found.depth > push.depth) Object.assign(push, found);
  }
  return touches.length > 0;
}

export function inPlaceOf(p: MapProp, map: BattleMap, destroyed: ReadonlySet<number>, skip: ReadonlySet<number>): { prop: MapProp; depth: number }[] {
  const { x, z, hx, hz, y0, y1 } = boundsOf(p, { x: 0, z: 0, hx: 0, hz: 0, y0: 0, y1: 0 }), out: { prop: MapProp; depth: number }[] = [];
  Object.assign(self, { x, z, fx: Math.sin(p.yaw), fz: Math.cos(p.yaw), hw: hx - 0.05, hl: hz - 0.05 });
  Object.assign(band, { px: x, py: y0, pz: z, gx: 0, gz: 0, lo: 0.3, hi: Math.max(0.4, y1 - y0 - 0.1) });
  for (const q of map.queryProps(x, z, Math.hypot(hx, hz), [])) {
    if (skip.has(q.id) || q.id === p.id || q.floe || !q.solid || destroyed.has(q.id)) continue;
    let depth = 0;
    for (let i = partsOf(q) - 1; i >= 0; i--) if (sliceOf(q, i, band) && overlap(self)) depth = Math.max(depth, found.depth);
    if (depth > 0) out.push({ prop: q, depth });
  }
  return out;
}
export function leaningOn(v: VehicleState, def: GroundDef, p: MapProp): { nx: number; nz: number; x: number; z: number } | null {
  stand(v, def, 0.25);
  if (!touch(p, def)) return null;
  const { nx, nz } = push, r = arm(self, nx, nz);
  return { nx, nz, x: self.x + r.x, z: self.z + r.z };
}
const holds = (p: MapProp, x: number, z: number) => {
  const dx = x - p.x, dz = z - p.z, c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  return Math.abs(dx * c - dz * s) <= p.half[0] && Math.abs(dx * s + dz * c) <= p.half[2];
};
const STRAIN_S = 0.9, GRIP_M = 0.8, NONE: readonly MapProp[] = [], under: MapProp[] = [];
export function breakIce(v: Pick<VehicleState, 'pos' | 'quat'>, def: GroundDef, m: Pick<GroundMem, 'strain'>, map: BattleMap, destroyed: ReadonlySet<number>, dt: number): readonly MapProp[] {
  const { ice } = map, low = ice ? v.pos.y - ice.y : Infinity;
  if (!ice || ice.crushT > def.massT || low > 0.6) { m.strain = 0; return NONE; }
  if (low < -1.4) return NONE;
  const mid = map.deckAt!(v.pos.x, v.pos.z, ice.y);
  if (mid?.floe) m.strain = Math.min(STRAIN_S, m.strain + dt); else if (m.strain < STRAIN_S) { m.strain = Math.max(0, m.strain - dt); return NONE; }
  if (m.strain < STRAIN_S) return NONE;
  under.length = 0;
  stand(v, def, 0.15);
  const nl = Math.ceil((2 * self.hl) / GRIP_M), nw = Math.ceil((2 * self.hw) / GRIP_M);
  for (let i = 0; i <= nl; i++) for (let k = 0; k <= nw; k++) {
    const a = ((2 * i) / nl - 1) * self.hl, b = ((2 * k) / nw - 1) * self.hw, p = map.deckAt!(self.x + self.fx * a + self.fz * b, self.z + self.fz * a - self.fx * b, ice.y);
    if (p?.floe && !destroyed.has(p.id) && !under.includes(p)) under.push(p);
  }
  if (!under.length && !mid) m.strain = 0;
  return under;
}
const tipsOff = (p: MapProp, v: Pick<VehicleState, 'pos'>) => Math.hypot(band.gx, band.gz) > 0.3 && v.pos.y > p.y + p.half[1] * 2 - CLIMB_M && holds(p, v.pos.x, v.pos.z);
export const breaksDeck = (p: MapProp, v: Pick<VehicleState, 'pos'>, def: GroundDef): boolean => p.crushT <= def.massT && Math.abs(p.y + p.half[1] * 2 - v.pos.y) < 0.6 && holds(p, v.pos.x, v.pos.z);

const leanS = (p: MapProp, massT: number) => 0.3 + (0.85 * p.crushT * (p.part ? p.half[1] : 1)) / massT;
export const givesWay = (p: MapProp, massT: number, speed: number): boolean => (p.part ? pushesThrough(massT, speed, p.crushT) : p.crushT <= Math.max(massT * (p.solid ? 1 : 1.6), pushT(massT, speed)));
export const canGiveWay = (p: MapProp, massT: number): boolean => p.crushT <= massT * MAX_PUSH || (heftOf(p) > 0 && movable(heftOf(p), massT, 99));
const lost = (p: MapProp, map: BattleMap, def: GroundDef, speed: number) => {
  const { massT } = def;
  if (p.part) { const { shape } = map.buildings![p.part.of]; return 1 - speedKept(massT, strip(shape, shape.cells[p.part.cell], def.dims[0]) || 4.5 * p.hp, speed, p.crushT); }
  const k = p.crushT / massT;
  return k <= 1 ? Math.min(0.3, 0.015 + 0.45 * k) : Math.min(0.62, 0.3 + 0.28 * (k - 1));
};

const stub = (p: MapProp, v: Pick<VehicleState, 'pos'>) => p.y + p.half[1] * 2 < v.pos.y + STUB_M;
const SHOVES = 2.1;
const HEAVE_S = 0.2, STUB_M = 1.8, EASE_MS = 1.2, FIRM_MS = 3.5, INSIDE_M = 0.35, SUNK_M = 0.6, FULL_TILT = 30, WEDGED_S = 0.8, WEDGE_M = 2.5, WRECK_BREAKS_MS = 4;
const slab = (p: MapProp, v: Pick<VehicleState, 'pos'>) => !!p.part && p.half[1] < 0.35 && Math.min(p.half[0], p.half[2]) > 0.5 && p.y > v.pos.y + 1.2;
const pressing = (v: VehicleState) => {
  const c = approachSpeed(v, push.nx, push.nz), s = Math.hypot(v.vel.x, v.vel.z);
  return push.depth > SUNK_M && s > 0.3 ? FULL_TILT : push.depth > INSIDE_M ? Math.max(c, 0.7 * s) : c;
};
interface Contact { nx: number; nz: number; }
const contacts: Contact[] = [], leant = new Set<number>();

export function hitProps(v: VehicleState, def: GroundDef, spec: GroundSpec, m: GroundMem, map: BattleMap, destroyed: ReadonlySet<number>, throttle: number, dt: number): number[] {
  const crushed: number[] = [];
  if (Math.hypot(v.pos.x - m.wedgeX, v.pos.z - m.wedgeZ) > WEDGE_M) { m.wedgeX = v.pos.x; m.wedgeZ = v.pos.z; m.ahead = m.astern = 0; }
  map.queryProps(v.pos.x, v.pos.z, Math.hypot(spec.halfW, spec.halfL) + 0.5, nearby);
  if (!nearby.length) { m.lean.clear(); return crushed; }
  for (const p of breakIce(v, def, m, map, destroyed, dt)) crushed.push(p.id);
  leant.clear();
  m.heave = Math.max(0, m.heave - dt);
  let x0 = 0, x1 = 0, z0 = 0, z1 = 0, pressed = false;
  contacts.length = 0;
  stand(v, def);
  for (const p of nearby) {
    if (p.floe || destroyed.has(p.id) || m.crushed.includes(p.id)) continue;
    if (p.deck && breaksDeck(p, v, def)) { crushed.push(p.id); m.crushed.push(p.id); continue; }
    if (p.kind === 'icesheet' || (p.part && !p.solid && !canGiveWay(p, def.massT)) || (p.deck && tipsOff(p, v)) || !touch(p, def)) continue;
    const can = canGiveWay(p, def.massT), heft = heftOf(p), into = pressing(v);
    if (heft && v.alive && m.heave <= 0) {
      const drives = Math.abs(throttle) > 0.25 && -throttle * (self.fx * push.nx + self.fz * push.nz) > 0.2;
      if ((into > 0.6 || (into > -0.1 && drives)) && movable(heft, def.massT, into)) {
        const k = keptBy(def.massT, heft);
        v.vel.x *= k; v.vel.z *= k;
        m.heave = HEAVE_S;
        crushed.push(p.id);
        continue;
      }
    }
    const { nx, nz } = push, closing = approachSpeed(v, nx, nz), wedged = can && closing > 0 && Math.min(m.ahead, m.astern) >= WEDGED_S / 2 && m.ahead + m.astern > 1.5 * WEDGED_S;
    if (can && !heft && (!p.part || stub(p, v) || p.crushT <= SHOVES * def.massT) && (closing > 0.02 || Math.abs(throttle) > 0.25 && -throttle * (self.fx * nx + self.fz * nz) > 0.2)) { leant.add(p.id); m.lean.set(p.id, Math.max(m.lean.get(p.id) ?? 0, leanS(p, def.massT) * Math.min(1, pushT(def.massT, Math.max(0, closing)) / p.crushT) ** 3) + dt); }
    const shovedIn = !v.alive && !!p.part && closing < WRECK_BREAKS_MS;
    if (!heft && !shovedIn && (wedged || (m.lean.get(p.id) ?? 0) > leanS(p, def.massT) || (into > 0.02 && givesWay(p, def.massT, into)))) {
      if (wedged) m.ahead = m.astern = WEDGED_S / 2;
      crushed.push(p.id);
      m.crushed.push(p.id);
      if (m.crushed.length > 64) m.crushed.shift();
      const loss = lost(p, map, def, Math.max(0, into));
      v.vel.x *= 1 - loss;
      v.vel.z *= 1 - loss;
      v.angVel.x += Math.min(0.12, into * loss * 0.12);
      continue;
    }
    if ((p.part && !p.solid) || slab(p, v)) continue;
    // Never the whole depth at once: inside a building the shortest way out may be metres long and point the other way a moment later. What cannot give way must push back faster than another tank presses a hull into it, but not throw one back that tips over an edge.
    const ease = can || Math.hypot(band.gx, band.gz) > 0.2 ? EASE_MS : FIRM_MS;
    for (const t of touches) {
      const c = approachSpeed(v, t.nx, t.nz), out = Math.min(t.depth, (Math.max(0, c) + ease) * dt), x = t.nx * out, z = t.nz * out;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
      if (!can || t.depth < SUNK_M) contacts.push({ nx: t.nx, nz: t.nz });
      if (c > 0) pressed = true;
    }
  }
  for (const id of m.lean.keys()) if (!leant.has(id)) m.lean.delete(id);
  if (pressed && Math.hypot(v.vel.x, v.vel.z) < 0.6) { if (throttle > 0.3) m.ahead += dt; else if (throttle < -0.3) m.astern += dt; }
  for (let pass = 0; pass < 3; pass++) for (const { nx, nz } of contacts) {
    const closing = approachSpeed(v, nx, nz);
    if (closing > 0) bounce(v, spec, nx, nz, pass ? 1 : 1.05, closing);
  }
  v.pos.x += x0 + x1;
  v.pos.z += z0 + z1;
  return crushed;
}

export function closingOn(v: VehicleState, def: GroundDef, p: MapProp, grow: number): number | null {
  stand(v, def, grow);
  return touch(p, def) ? pressing(v) : null;
}
/** Metres of hull inside something this vehicle cannot crush. The server refuses poses by it, so it must follow the rules of `hitProps`. */
export function buried(v: Pick<VehicleState, 'pos' | 'quat'>, def: GroundDef, map: BattleMap, destroyed: ReadonlySet<number>): number {
  const { halfW, halfL } = groundSpec(def);
  let worst = 0;
  stand(v, def);
  for (const p of map.queryProps(v.pos.x, v.pos.z, Math.hypot(halfW, halfL), nearby)) {
    if ((p.part && !p.solid) || p.kind === 'icesheet' || p.floe || destroyed.has(p.id) || canGiveWay(p, def.massT)) continue;
    if (touch(p, def)) worst = Math.max(worst, push.depth);
  }
  return worst;
}
