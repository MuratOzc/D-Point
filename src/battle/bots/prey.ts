import { Vector3 } from 'three';
import { DEG, clamp } from '../../core/math.ts';
import type { AirDef, GroundDef } from '../../core/types/vehicles.ts';
import { getDef } from '../../content/index.ts';
import { flatDist, type Ctx } from './context.ts';
import { soft } from './gunner.ts';
import type { Senses, Contact } from './senses.ts';
import { armsFor, type Arm } from './strike.ts';
import type { AirArms } from './arms.ts';

const tmp = new Vector3(), rel = new Vector3();
const AIR_FOCUS_HUMAN = 1;
const AIR_FOCUS_BOT = 2;

export interface Memory { hurt: number; readonly worked: { x: number; z: number; until: number }; }

export function pickPrey(c: Ctx<AirDef>, senses: Senses, arms: AirArms, ahead: Vector3, past: Memory, target: Contact | null): Contact | null {
  const { me, def, now, board } = c, attacker = def.cls === 'attacker', armed = !!arms.guns(c);
  let best: Contact | null = null, bestScore = 0;
  for (const k of senses.contacts.values()) {
    if (now - k.seenAt > (k.air ? 10 : 25)) continue;
    const dist = flatDist(k.pos, me.pos), others = (board.focus.get(k.id) ?? 0) - (board.aims.get(me.id) === k.id ? 1 : 0);
    if (k !== target && others >= (k.v.bot ? AIR_FOCUS_BOT : AIR_FOCUS_HUMAN + (c.difficulty === 'veteran' ? 1 : 0))) continue;
    const td = getDef(k.v.defId);
    let s: number;
    if (k.air) {
      if (k.v.grounded || (!armed && !arms.store(c, 'aam'))) continue;
      s = (attacker ? 0.5 : 2.2) - dist / 5000 + (td.cls === 'fighter' ? 0 : 0.35) - others * 0.35;
      if (onMySix(c, k, ahead)) s += 0.8;
      if (k.seen) {
        tmp.set(0, 0, 1).applyQuaternion(k.v.quat);
        rel.copy(k.pos).sub(me.pos).normalize();
        if (tmp.dot(rel) > 0.2) s += 0.35 * c.skill.craft;
        s += clamp((me.pos.y - k.pos.y) / 600, -1, 1) * 0.25 * c.skill.craft;
        if (board.air[me.team].some((f) => f !== me && !f.grounded && rel.copy(f.pos).sub(k.pos).lengthSq() < 1000 * 1000 && tmp.dot(rel.normalize()) > 0.93)) s += 0.9 * c.skill.craft;
      }
    } else {
      const arm = armsAt(c, senses, arms, k)[0], value = Math.max(arm?.value ?? 0, arms.store(c, 'atgm') ? (soft(td) ? 0.5 : 1) : 0);
      if (!value || Math.max(Math.abs(k.pos.x), Math.abs(k.pos.z)) > c.map.groundHalf) continue;
      s = (attacker ? 1.6 : def.era === 'modern' ? 0.8 : 1.05) - dist / 5000 + (value - 0.6) + (k.seen ? 0.2 : 0);
      for (const z of c.world.zones) if (flatDist(z, k.pos) < z.radius * 2.5) { s += 0.45; break; }
      const far = !!arms.store(c, 'atgm'), modern = def.era === 'modern', flak = flakAt(senses, k.pos, modern ? 2600 : 1200) - (td.cls === 'spaa' ? 1 : 0);
      if (modern && !far && c.skill.craft > 0.5 && (td.cls === 'spaa' || flakAt(senses, k.pos, 1300) > 0)) continue;
      s -= flak * (far ? 0 : modern ? 0.5 : 0.3) * c.skill.craft;
      if (td.cls === 'spaa') s += far ? 0.5 : attacker ? 0.1 - (modern ? 1.1 : 0.6) * c.skill.craft : -0.4 - 0.6 * c.skill.craft;
      if (now < past.worked.until && flatDist(k.pos, past.worked) < 700) s -= 1.2;
      if (k.id === past.hurt) s += 0.5 * c.skill.craft;
    }
    s -= others * 0.4;
    if (k === target) s += 0.4;
    if (s > bestScore) { bestScore = s; best = k; }
  }
  return best;
}

export function onMySix(c: Ctx, k: Contact, ahead: Vector3) {
  if (!k.air || !k.seen) return false;
  rel.copy(c.me.pos).sub(k.pos);
  const d = rel.length();
  if (d > 1100) return false;
  rel.divideScalar(d);
  if (d > 700 && tmp.copy(k.vel).sub(c.me.vel).dot(rel) < 15) return false;
  tmp.set(0, 0, 1).applyQuaternion(k.v.quat);
  return tmp.dot(rel) > 0.93 && ahead.dot(rel) > 0.1;
}

export function flakAt(senses: Senses, at: { x: number; z: number }, r: number) {
  let n = 0;
  for (const k of senses.contacts.values()) if (!k.air && k.v.alive && getDef(k.v.defId).cls === 'spaa' && flatDist(k.pos, at) < r) n++;
  return n;
}

export function armsAt(c: Ctx<AirDef>, senses: Senses, arms: AirArms, k: Contact): Arm[] {
  if (k.air) { const def = arms.guns(c); return def ? [{ kind: 'guns', def, index: c.def.weapons.indexOf(def), ways: [], dive: 20 * DEG, open: 950, close: 280, value: 1 }] : []; }
  let group = 0;
  for (const e of senses.contacts.values()) if (!e.air && e.v.alive && flatDist(e.pos, k.pos) < 45) group++;
  return armsFor(c.me, c.def, getDef(k.v.defId) as GroundDef, group);
}
