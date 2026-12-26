import { Vector3 } from 'three';
import { G, clamp, lerp } from '../core/math.ts';
import type { BattleMap } from '../world/types.ts';
import type { ShellDef } from '../core/types/weapons.ts';

export function penAt(shell: ShellDef, dist: number): number {
  const p = shell.pen;
  if (!p.length) return 0;
  if (dist <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) {
    if (dist <= p[i][0]) return lerp(p[i - 1][1], p[i][1], (dist - p[i - 1][0]) / (p[i][0] - p[i - 1][0]));
  }
  return p[p.length - 1][1];
}

export type Wind = readonly [x: number, z: number];
const drifts = (s: ShellDef) => s.velocity < 40;
const STILL: Wind = [0, 0];

export function stepShell(pos: Vector3, vel: Vector3, shell: ShellDef, age: number, dt: number, wind?: Wind): void {
  const [wx, wz] = wind && drifts(shell) ? wind : STILL, rx = vel.x - wx, rz = vel.z - wz;
  const sp = Math.sqrt(rx * rx + vel.y * vel.y + rz * rz);
  let k = 1 / (1 + shell.drag * sp * dt);
  const m = shell.motor;
  if (m && age < m.burnS && sp < m.topSpeed) k += Math.min(m.accel * Math.min(dt, m.burnS - age), m.topSpeed - sp) / Math.max(sp, 1);
  const x = rx * k + wx, y = vel.y * k - G * dt, z = rz * k + wz, h = dt * 0.5;
  pos.x += (vel.x + x) * h;
  pos.y += (vel.y + y) * h;
  pos.z += (vel.z + z) * h;
  vel.x = x;
  vel.y = y;
  vel.z = z;
}

const STEP = 1 / 60;
const NODE_M = 50;
const MAX_NODES = 400;
const MAX_ELEV = 0.8;
const MAX_BEND = 6e-4;
const FINE = 10;
const MAX_T = 60;
const p = new Vector3(), v = new Vector3(), q = new Vector3(), w = new Vector3(), aim = new Vector3(), miss = new Vector3();

const trace = { t: 0, carry: 0 };
function heightAt(shell: ShellDef, theta: number, range: number) {
  p.set(0, 0, 0);
  v.set(Math.cos(theta) * shell.velocity, Math.sin(theta) * shell.velocity, 0);
  let t = 0, x0 = 0, y0 = 0;
  trace.carry = 0;
  while (t < MAX_T) {
    x0 = p.x;
    y0 = p.y;
    stepShell(p, v, shell, t, STEP);
    if (p.x >= range) {
      const f = (range - x0) / (p.x - x0);
      trace.t = t + f * STEP;
      return lerp(y0, p.y, f);
    }
    if (p.y >= 0) trace.carry = p.x;
    t += STEP;
    if (p.y < -2 * range) break;
  }
  trace.t = t;
  return -2 * range;
}

interface Table { angle: Float64Array; time: Float64Array; fine: Map<number, { angle: Float64Array; time: Float64Array; smooth: boolean }>; memo: { range: number; angle: number; time: number }; }
const tables = new WeakMap<ShellDef, Table>();

function solveNode(shell: ShellDef, range: number, tab: Table, i: number) {
  const speed = shell.motor ? Math.max(shell.velocity, shell.motor.topSpeed * 0.6) : shell.velocity * Math.exp(-shell.drag * range * 0.5);
  let a = clamp(Math.asin(Math.min(1, (G * range) / (speed * speed))) / 2, 0, MAX_ELEV);
  let ya = heightAt(shell, a, range);
  let b = clamp(a - ya / range, 0, MAX_ELEV), yb = heightAt(shell, b, range);
  for (let n = 0; n < 12 && Math.abs(yb) > range * 1e-7 && Math.abs(yb - ya) > 1e-9; n++) {
    const c = clamp(b - (yb * (b - a)) / (yb - ya), 0, MAX_ELEV);
    a = b;
    ya = yb;
    b = c;
    yb = heightAt(shell, b, range);
  }
  if (Math.abs(yb) > range * 1e-4) {
    let best = -1, reached = false;
    for (let c = 0.02; c <= MAX_ELEV && !reached; c += 0.02) {
      reached = heightAt(shell, c, range) >= 0;
      if (reached || trace.carry > best) { best = trace.carry; b = c; }
    }
    for (let lo = b - 0.02, hi = b, n = 0; reached && n < 22; n++) {
      const mid = (lo + hi) / 2;
      if (heightAt(shell, mid, range) < 0) lo = mid;
      else hi = b = mid;
    }
    heightAt(shell, b, range);
  }
  tab.angle[i] = b;
  tab.time[i] = trace.t;
}

function lookup(shell: ShellDef, range: number, key: 'angle' | 'time') {
  let tab = tables.get(shell);
  if (!tab) {
    tab = { angle: new Float64Array(MAX_NODES + 1).fill(-1), time: new Float64Array(MAX_NODES + 1).fill(-1), fine: new Map(), memo: { range: 0, angle: 0, time: 0 } };
    tab.angle[0] = 0;
    tab.time[0] = 0;
    tables.set(shell, tab);
  }
  const f = Math.min(range / NODE_M, MAX_NODES), i = Math.min(Math.floor(f), MAX_NODES - 1), u = f - i;
  if (tab.angle[i] < 0) solveNode(shell, i * NODE_M, tab, i);
  if (u < 1e-9) return tab[key][i];
  if (tab.angle[i + 1] < 0) solveNode(shell, (i + 1) * NODE_M, tab, i + 1);
  const lo = tab.angle[i], hi = tab.angle[i + 1];
  if (i > 0 && tab.angle[i - 1] < 0) solveNode(shell, (i - 1) * NODE_M, tab, i - 1);
  const bend = i > 0 ? hi - 2 * lo + tab.angle[i - 1] : 0;
  if (bend < MAX_BEND) return lerp(tab[key][i], tab[key][i + 1], u);
  if (f >= MAX_NODES) return refine(shell, tab, range, lerp(lo, hi, u))[key];
  let part = tab.fine.get(i);
  if (!part) {
    part = { angle: new Float64Array(FINE + 1), time: new Float64Array(FINE + 1), smooth: true };
    for (let j = 0; j <= FINE; j++) {
      const at = refine(shell, tab, (i + j / FINE) * NODE_M, lerp(lo, hi, j / FINE));
      part.angle[j] = at.angle;
      part.time[j] = at.time;
      if (j > 1 && Math.abs(part.angle[j] - 2 * part.angle[j - 1] + part.angle[j - 2]) >= MAX_BEND) part.smooth = false;
    }
    tab.fine.set(i, part);
  }
  if (!part.smooth) return refine(shell, tab, range, lerp(lo, hi, u))[key];
  const g = u * FINE, j = Math.min(Math.floor(g), FINE - 1);
  return lerp(part[key][j], part[key][j + 1], g - j);
}

function refine(shell: ShellDef, tab: Table, range: number, guess: number) {
  const m = tab.memo;
  if (m.range === range) return m;
  let a = guess, ya = heightAt(shell, a, range), b = clamp(a - ya / range, 0, MAX_ELEV);
  for (let n = 0; n < 6; n++) {
    const yb = heightAt(shell, b, range);
    if (Math.abs(yb) < range * 1e-6 || Math.abs(yb - ya) < 1e-9) break;
    const c = clamp(b - (yb * (b - a)) / (yb - ya), 0, MAX_ELEV);
    a = b;
    ya = yb;
    b = c;
  }
  if (Math.abs(heightAt(shell, b, range)) > range * 1e-3) heightAt(shell, (b = guess), range);
  m.range = range;
  m.angle = b;
  m.time = trace.t;
  return m;
}

const guided = (s: ShellDef) => !!s.guidance && s.guidance.kind !== 'none';
const launchable = (s: ShellDef) => s.velocity > 5;

export function dropAngle(shell: ShellDef, range: number): number {
  return range > 0 && launchable(shell) && !guided(shell) ? lookup(shell, range, 'angle') : 0;
}

export function flightTime(shell: ShellDef, range: number): number {
  if (range <= 0) return 0;
  return launchable(shell) ? lookup(shell, range, 'time') : range / Math.max(shell.motor?.topSpeed ?? 0, 60);
}

export function predictImpact(map: BattleMap, pos: Vector3, vel: Vector3, shell: ShellDef, out: Vector3, maxT = 40, wind?: Wind): Vector3 | null {
  p.copy(pos);
  v.copy(vel);
  const ground = (x: number, z: number) => Math.max(map.height(x, z), map.waterLevel);
  let t = 0, gap = p.y - ground(p.x, p.z);
  if (gap <= 0) return out.copy(p).setY(p.y - gap);
  while (t < maxT) {
    const closing = Math.max(1, Math.abs(v.y) + 0.7 * Math.hypot(v.x, v.z));
    const dt = clamp(gap / closing, 1 / 60, shell.motor && t < shell.motor.burnS + 0.1 ? 1 / 60 : 0.2);
    q.copy(p);
    w.copy(v);
    stepShell(p, v, shell, t, dt, wind);
    const g = p.y - ground(p.x, p.z);
    if (g <= 0) {
      let lo = 0, hi = dt;
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        p.copy(q);
        v.copy(w);
        stepShell(p, v, shell, t, mid, wind);
        if (p.y > ground(p.x, p.z)) lo = mid;
        else hi = mid;
      }
      return out.set(p.x, ground(p.x, p.z), p.z);
    }
    gap = g;
    t += dt;
  }
  return null;
}

export function leadPoint(shooter: Vector3, shooterVel: Vector3, target: Vector3, targetVel: Vector3, shell: ShellDef, out: Vector3): Vector3 {
  const range = target.distanceTo(shooter);
  if (range < 0.5 || !launchable(shell)) return out.copy(target);
  let t = flightTime(shell, range);
  aim.copy(target).addScaledVector(targetVel, t).addScaledVector(shooterVel, -t).sub(shooter);
  if (!guided(shell)) aim.y += 0.5 * G * t * t;
  aim.normalize();
  for (let i = 0; i < 7; i++) {
    const n = Math.max(8, Math.min(48, Math.ceil(t * 16))), dt = t / n;
    p.copy(shooter);
    v.copy(aim).multiplyScalar(shell.velocity).add(shooterVel);
    for (let k = 0; k < n; k++) {
      stepShell(p, v, shell, k * dt, dt);
      if (guided(shell)) { v.y += G * dt; p.y += 0.5 * G * dt * dt; }
    }
    miss.copy(target).addScaledVector(targetVel, t).sub(p);
    if (miss.lengthSq() < 1e-4) break;
    w.copy(v).sub(targetVel);
    const s = w.length();
    if (s < 1) break;
    w.multiplyScalar(1 / s);
    const along = miss.dot(w);
    t = clamp(t + along / s, 0.01, 30);
    aim.addScaledVector(miss.addScaledVector(w, -along), 1 / Math.max(p.distanceTo(shooter), 1)).normalize();
  }
  return out.copy(shooter).addScaledVector(aim, range);
}
