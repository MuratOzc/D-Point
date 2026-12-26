import { wrapPi } from '../../core/math.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import { flatDist, headingTo, yawOf, type Ctx } from './context.ts';
import { Gunner, soft } from './gunner.ts';
import type { Senses, Contact } from './senses.ts';

export function pickTarget(c: Ctx<GroundDef>, senses: Senses, gunner: Gunner, arc: number, posted: boolean, target: Contact | null): Contact | null {
  const { me, now, board, def } = c;
  let best: Contact | null = null, bestScore = 0.05;
  for (const k of senses.contacts.values()) {
    const age = now - k.seenAt;
    if (!k.seen && (age > (arc ? 14 : 7) || k !== target)) continue;
    const td = getDef(k.v.defId), dist = Math.hypot(k.pos.x - me.pos.x, k.pos.y - me.pos.y, k.pos.z - me.pos.z);
    const others = (board.focus.get(k.id) ?? 0) - (board.aims.get(me.id) === k.id ? 1 : 0), cap = k.v.bot ? c.skill.focusBot : c.skill.focusHuman;
    const close = !k.air && dist < 130, shotMe = now - k.shotMeAt < 5;
    if (others >= cap && !(close && k.v.bot) && !(shotMe && k.v.bot)) continue;
    let s: number;
    if (k.air) {
      if (def.cls === 'spaa') s = dist > 3600 ? 0 : 3.4 - dist / 1800 - (Math.abs(k.pos.y - me.pos.y) > 1500 ? 1 : 0);
      else if (def.weapons[0].kind === 'autocannon' && dist < 1000) s = 0.7 - dist / 2000;
      else if (td.kind === 'air' && td.rotor && dist < 1300 && k.vel.length() < 14) s = 0.95 - dist / 1700;
      else continue;
    } else {
      const range = engageRange(c, posted);
      if (dist > range && !(shotMe && dist < range * 1.4)) continue;
      s = 1.6 - dist / 1500 + Gunner.prospects(c, k) * 0.8;
      if (shotMe) s += 0.7; else if (arc) s -= Math.abs(wrapPi(headingTo(me.pos, k.pos) - yawOf(me))) * 0.16;
      if (close) s += 0.8;
      if (pointsAtMe(c, k.v)) s += 0.35;
      const z = c.world.zones.some((o) => flatDist(o, k.pos) < o.radius);
      if (z) s += 0.35;
      s -= Math.min(0.9, gunner.wasted(k.id) * 0.12);
      if (def.cls === 'spaa') s *= 0.5;
    }
    s -= others * 0.22;
    if (k === target) s += 0.45;
    if (!k.seen) s -= 0.5 + Math.min(age, arc ? 6 : 7) * 0.12;
    if (s > bestScore) { bestScore = s; best = k; }
  }
  board.claim(me.id, best?.id ?? null);
  return best;
}

export function engageRange(c: Ctx<GroundDef>, posted: boolean) {
  const { cls, era } = c.def;
  if (cls === 'spaa') return 900;
  return (era === 'modern' ? (soft(c.def) ? 1300 : 1700) : 950) * (posted ? 1.5 : 1);
}
export function pointsAtMe(c: Ctx, v: VehicleState) {
  return Math.abs(wrapPi(headingTo(v.pos, c.me.pos) - yawOf(v) - v.turretYaw)) < 0.12;
}
