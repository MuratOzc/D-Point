import { Vector3 } from 'three';
import { DEG, clamp } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import { inputOf, isAir, notice, type Core, type VehRt } from './core.ts';
import { aimLine, signature } from './guide.ts';

const o = new Vector3(), d = new Vector3(), n = new Vector3(), los = new Vector3();

interface Seeker { kind: 'ir' | 'radar'; cone: number; hold: number; range: number; timeS: number; }
export const hasRadar = (rt: VehRt): boolean => {
  if (isAir(rt.def)) return !!rt.def.radar;
  const i = rt.def.modules.findIndex((m) => m.type === 'radar');
  return i >= 0 && rt.v.modules[i].hp > 0;
};
export function aamWeapon(rt: VehRt): number {
  const ok = (i: number) => rt.def.weapons[i]?.kind === 'aam' && rt.v.weapons[i].ammo.some((n2) => n2 > 0);
  return ok(rt.v.activeWeapon) ? rt.v.activeWeapon : isAir(rt.def) ? rt.def.weapons.findIndex((_, i) => ok(i)) : -1;
}
function seekerOf(rt: VehRt): Seeker | null {
  const i = aamWeapon(rt);
  if (i >= 0) {
    const g = rt.def.weapons[i].ammo[0].shell.guidance;
    const cone = g?.seekerDeg ?? 12;
    return { kind: 'ir', cone, hold: Math.min(60, cone * 1.35), range: g?.rangeM ?? 5000, timeS: 1.1 };
  }
  if (!hasRadar(rt)) return null;
  const r = isAir(rt.def) ? (rt.def as AirDef).radar! : null;
  return { kind: 'radar', cone: r ? Math.min(r.coneDeg, 30) : 14, hold: r ? r.coneDeg : 40, range: r ? r.rangeM : 9000, timeS: 1.6 };
}
function offAxis(rt: VehRt, sk: Seeker, t: VehRt, coneDeg: number) {
  los.copy(t.v.pos).sub(o);
  const r = los.length();
  if (r > sk.range * (sk.kind === 'ir' ? signature(t.v, rt.v.pos) : t.v.defId === 'b2' ? 0.4 : 1)) return -1;
  n.set(0, 0, 1).applyQuaternion(rt.v.quat);
  const axis = isAir(rt.def) ? n : d;
  return Math.acos(clamp(los.dot(axis) / r, -1, 1)) <= coneDeg * DEG ? Math.acos(clamp(los.dot(d) / r, -1, 1)) : -1;
}
const sees = (c: Core, t: VehRt) => {
  los.copy(t.v.pos).sub(o);
  const r = los.length();
  return c.map.raycastTerrain(o, los.multiplyScalar(1 / r), r - 8) < 0;
};

export function startLock(c: Core, rt: VehRt, quiet = false): boolean {
  const { v } = rt, input = inputOf(c, v), sk = seekerOf(rt);
  if (!sk || !input) { if (!quiet) notice(c, v.playerId, 'No seeker or radar available', 'bad'); return false; }
  aimLine(rt, input, o, d);
  let best: VehRt | null = null, ang = Infinity;
  for (const t of c.vehs.values()) {
    if (t.dead || !isAir(t.def) || t.v.team === v.team || (t.v.grounded && t.v.vel.lengthSq() < 100)) continue;
    const a = offAxis(rt, sk, t, sk.cone);
    if (a < 0 || a >= ang || !sees(c, t)) continue;
    best = t;
    ang = a;
  }
  if (!best || v.lock?.targetId === best.v.id) {
    if (v.lock) { v.lock = null; return false; }
    if (!quiet) notice(c, v.playerId, 'No target in the seeker cone', 'bad');
    return false;
  }
  v.lock = { targetId: best.v.id, progress: 0 };
  rt.lockLos = true;
  rt.lockCheck = 0.1;
  const w = aamWeapon(rt);
  if (w >= 0) v.activeWeapon = w;
  return true;
}
export function updateLock(c: Core, rt: VehRt, dt: number): void {
  const { v } = rt, l = v.lock;
  if (!l) return;
  const t = c.vehs.get(l.targetId), sk = seekerOf(rt), input = inputOf(c, v);
  if (!t || t.dead || !sk || !input) { v.lock = null; return; }
  aimLine(rt, input, o, d);
  rt.lockCheck -= dt;
  if (rt.lockCheck <= 0) { rt.lockCheck = 0.15; rt.lockLos = sees(c, t); }
  const ok = rt.lockLos && offAxis(rt, sk, t, sk.hold) >= 0;
  l.progress = clamp(l.progress + (ok ? dt / sk.timeS : -2.2 * dt), 0, 1);
  if (!ok && l.progress <= 0) v.lock = null;
}
