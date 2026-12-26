import { Vector3 } from 'three';
import { DEG, clamp, lerp, wrapPi } from '../../core/math.ts';
import type { AirDef, GroundDef } from '../../core/types/vehicles.ts';
import type { ShellDef, WeaponDef } from '../../core/types/weapons.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import { probeArmor } from '../damage/index.ts';
import { floorAt } from './airframe.ts';
import { flatDist, headingTo, yawOf, type Ctx } from './context.ts';
import { soft } from './gunner.ts';
import { figures } from './match-up.ts';
import type { Contact } from './senses.ts';

export interface Way { side: number; dive: number; share: number; }
export interface Arm { kind: 'bombs' | 'rockets' | 'guns'; def: WeaponDef; index: number; dive: number; open: number; close: number; ways: readonly Way[]; value: number; low?: number; }
export interface Run extends Arm { id: number; heading: number; height: number; x: number; z: number; from: number; lead: number; floor: number; }

const SIDES = [0, Math.PI / 2, Math.PI], DIVES = [18 * DEG, 34 * DEG, 44 * DEG, 52 * DEG];
const known = new Map<string, readonly Way[]>();

export function gunWays(shell: ShellDef, td: GroundDef, rangeM: number): readonly Way[] {
  const key = `${shell.id} ${td.id} ${rangeM}`, hit = known.get(key);
  if (hit) return hit;
  const out: Way[] = [];
  for (const side of SIDES) for (const dive of DIVES) {
    const s = Math.sin(side), k = Math.cos(side), down = Math.sin(dive), flat = Math.cos(dive), d: V3 = [s * flat, -down, k * flat];
    let share = 0;
    for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) {
      const x = i * 0.65, y = j * 0.8, p = probeArmor(td, 0, 0, [k * x + s * down * y - d[0] * 20, td.dims[1] * 0.55 + flat * y - d[1] * 20, -s * x + k * down * y - d[2] * 20], d, shell, rangeM);
      if (p?.behind.length) share += p.chance / 15;
    }
    out.push({ side, dive, share });
  }
  known.set(key, out);
  return out;
}

const has = (me: VehicleState, i: number) => me.weapons[i].ammo.some((n) => n > 0);
const isGun = (w: WeaponDef) => (w.kind === 'autocannon' || w.kind === 'mg') && w.mount === 'fixed';
const ANY: readonly Way[] = [];
const USEFUL = 0.09, SETTLE_S = 6;

export function armsFor(me: VehicleState, def: AirDef, td: GroundDef, group: number): Arm[] {
  const out: Arm[] = [], light = soft(td), open = Math.round(620 * clamp(def.cornerMs / 130, 1, 1.6));
  let gun: Arm | null = null;
  def.weapons.forEach((w, index) => {
    if (!has(me, index)) return;
    const shell = w.ammo[0]!.shell, base = { def: w, index, ways: ANY };
    if (isGun(w)) {
      if (gun && gun.def.ammo[0]!.shell.caliberMm >= shell.caliberMm) return;
      if (light) { gun = shell.caliberMm >= 20 || td.cls === 'spaa' ? { ...base, kind: 'guns', dive: 24 * DEG, open: shell.caliberMm >= 30 ? 900 : 750, close: 260, value: shell.caliberMm >= 20 ? 1 : 0.6 } : null; return; }
      const ways = gunWays(shell, td, Math.round(open * 0.7)), best = Math.max(...ways.map((q) => q.share));
      gun = shell.caliberMm >= 20 && best >= USEFUL ? { ...base, ways, kind: 'guns', dive: 0, open, close: 200, value: 0.35 + 0.5 * Math.min(1, lethal(w, shell, best) / (td.era === 'modern' ? 2.5 : 1)) } : null;
    } else if (w.kind === 'bombs') {
      const kg = shell.tntKg;
      if (kg < 5) out.push({ ...base, kind: 'bombs', dive: 6 * DEG, open: 720, close: 90, low: 75, value: light ? 0.8 : 0.3 + 0.12 * Math.min(3, group) });
      else out.push({ ...base, kind: 'bombs', dive: 38 * DEG, open: 680, close: 150, value: 0.3 + Math.min(0.5, kg / 230) + 0.1 * Math.min(2, group - 1) });
    } else if (w.kind === 'rockets') {
      const heat = (shell.pen[0]?.[1] ?? 0) > 150;
      out.push({ ...base, kind: 'rockets', dive: 30 * DEG, open: 850, close: 220, value: light ? 0.7 : heat ? 0.62 : 0.3 + Math.min(0.3, shell.tntKg * 0.09) });
    }
  });
  if (gun) out.push(gun);
  return out.sort((a, b) => b.value - a.value);
}

const lethal = (w: WeaponDef, shell: ShellDef, share: number): number => (((w.rpm ?? 60) / 60) * 1.6 * share) / (10 * (30 / shell.caliberMm) ** 1.7 * (shell.type === 'SAP' && shell.caliberMm >= 30 ? 2 : 1));

const gate = new Vector3(), at = new Vector3();
interface Try { h: number; dive: number; s: number; floor: number; }

export function planRun(c: Ctx<AirDef>, k: Contact, to: Vector3, arm: Arm, speed: number, contacts: Iterable<Contact>, last: number | null): Run {
  const { me, map, skill, board, rng } = c, climb = figures(c.def).climb * 0.6, craft = skill.craft, course = headingTo(me.pos, to), yaw = k.seen ? yawOf(k.v) : null, tries: Try[] = [], flak: Contact[] = [];
  for (const e of contacts) if (!e.air && e !== k && e.v.alive && getDef(e.v.defId).cls === 'spaa' && flatDist(e.pos, to) < 2200) flak.push(e);
  const mates = board.air[me.team].filter((f) => f !== me && !f.grounded && board.aims.get(f.id) === k.id);
  const best = Math.max(0.01, ...arm.ways.map((w) => w.share)), limit = lerp(26 * DEG, 60 * DEG, craft);
  const add = (h: number, dive: number, worth: number) => {
    const slant = arm.open + speed * SETTLE_S, r = slant * Math.cos(dive), x = to.x - Math.sin(h) * r, z = to.z - Math.cos(h) * r;
    if (Math.max(Math.abs(x), Math.abs(z)) > map.airHalf * 0.8) return;
    const way = flatDist(me.pos, { x, z }), turn = Math.abs(wrapPi(h - Math.atan2(x - me.pos.x, z - me.pos.z)));
    let s = worth - way / 4500 - (turn > 1.9 ? (turn - 1.9) * 0.6 : turn < 0.5 && dive > 0.7 ? 0.35 : 0) - Math.max(0, (arm.low ?? slant * Math.sin(dive)) * 0.95 - (me.pos.y - to.y) - (way / speed) * climb) / 200 + rng.next() * 0.12;
    if (last !== null) s -= 0.8 * craft * Math.max(0, Math.cos(wrapPi(h - last)));
    for (const f of flak) s -= 0.5 * craft * (Math.hypot(f.pos.x - x, f.pos.z - z) < 1300 ? 1 : 0.3);
    for (const f of mates) s -= 0.35 * craft * Math.max(0, Math.cos(wrapPi(h - headingTo(f.pos, to))));
    let top = 0;
    for (let i = 1; i <= 6; i++) top = Math.max(top, floorAt(c, lerp(me.pos.x, x, i / 6), lerp(me.pos.z, z, i / 6)));
    if (top > me.pos.y - 60) s -= Math.min(1.5, (top - me.pos.y + 60) / 150);
    tries.push({ h, dive, s, floor: top + (arm.low ?? 200) });
  };
  if (craft < 0.2) add(course, Math.min(limit, arm.dive || 20 * DEG), 0);
  else if (arm.ways.length && yaw !== null) for (const w of arm.ways) { if (w.share >= USEFUL) for (const sign of w.side % Math.PI ? [-1, 1] : [1]) for (const off of [-0.4, 0, 0.4]) add(yaw + sign * w.side + off, Math.min(limit, w.dive), (1.1 * craft * w.share) / best - (off ? 0.1 : 0)); }
  if (!tries.length) for (let i = -2; i <= 3; i++) add(course + (i * Math.PI) / 3, Math.min(limit, arm.dive || 34 * DEG), 0);
  if (!tries.length) add(headingTo(me.pos, { x: 0, z: 0 }), Math.min(limit, arm.dive || 34 * DEG), 0);
  tries.sort((p, q) => q.s - p.s);
  let run: Run | null = null;
  for (const t of tries.length ? tries.slice(0, 4) : [{ h: course, dive: 30 * DEG, s: 0, floor: floorAt(c, me.pos.x, me.pos.z) + 300 }]) {
    const slant = arm.open + speed * SETTLE_S, r = slant * Math.cos(t.dive), height = arm.low ?? slant * Math.sin(t.dive), x = to.x - Math.sin(t.h) * r, z = to.z - Math.cos(t.h) * r;
    const plan: Run = { ...arm, id: k.id, dive: t.dive, heading: t.h, height, x: x - to.x, z: z - to.z, from: c.now, floor: t.floor, lead: 1 + clamp(rng.gauss(), -2, 2) * skill.leadErr };
    run ??= plan;
    if (map.visible(gate.set(x, to.y + height, z).lerp(at.copy(to), 0.45), at.setY(to.y + 1), c.world.destroyed)) return plan;
  }
  return run!;
}
