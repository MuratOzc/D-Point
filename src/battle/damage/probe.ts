import type { ShellDef } from '../../core/types/weapons.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { penAt } from '../ballistics.ts';
import { breachMm, effectiveMm, familyOf, jetFalloff, penChance, residual, ricochetChance } from './armor.ts';
import { partDrag } from './behind.ts';
import { EventList, Scene, compile, type Vec } from './geom.ts';

export interface Probe { chance: number; effectiveMm: number; penMm: number; angleDeg: number; plate: string; point: V3; normal: V3; behind: string[]; }

const ARRAY_GAP_M = 0.45;
const scene = new Scene();
const list = new EventList();
const dirN: Vec = [0, 0, 0];

export function probeArmor(def: VehicleDef, turretYaw: number, gunPitch: number, origin: V3, dir: V3, shell: ShellDef, dist: number): Probe | null {
  const c = compile(def), l = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  dirN[0] = dir[0] / l;
  dirN[1] = dir[1] / l;
  dirN[2] = dir[2] / l;
  scene.set(c, turretYaw, gunPitch).cast(origin, dirN, 1e4, list);
  if (!list.n) return null;
  const fam = familyOf(shell), table = penAt(shell, dist), penMm = fam === 'he' ? Math.max(table, breachMm(shell.tntKg)) : table;
  const first = list.items[0], point: V3 = [origin[0] + dirN[0] * first.t, origin[1] + dirN[1] * first.t, origin[2] + dirN[2] * first.t];
  const out: Probe = { chance: 0, effectiveMm: 0, penMm, angleDeg: 0, plate: '', point, normal: [-dirN[0], -dirN[1], -dirN[2]], behind: [] };

  let last = -1, surface = false;
  for (let i = 0; i < list.n; i++) {
    const e = list.items[i];
    if (e.part) { if (!e.part.external && last >= 0) break; continue; }
    if (e.plate!.secondary) continue;
    if (last >= 0 && e.t - list.items[last].t > ARRAY_GAP_M) break;
    if (e.cos < 0 || last < 0) last = i;
  }

  let pen = penMm, chance = 1, jetT = -1, wall = 0;
  const stopAt = last >= 0 ? last : list.n - 1;
  for (let i = 0; i <= stopAt; i++) {
    const e = list.items[i];
    if (fam === 'heat' && jetT < 0) jetT = e.t;
    if (e.part) {
      if (!out.plate) out.plate = e.part.name;
      if (fam === 'he' || fam === 'hesh') { if (last >= 0) chance = 0; } else pen -= partDrag(e.part, e.t1 - e.t) * (fam === 'rod' ? 0.6 : 1);
      if (pen <= 0) { pen = 0; chance = 0; }
      continue;
    }
    const p = e.plate!, cos = Math.abs(e.cos), eff = effectiveMm(fam, shell.caliberMm, p, cos, shell.tandem), live = fam === 'heat' ? pen * jetFalloff(e.t - jetT, shell.caliberMm) : pen;
    out.effectiveMm += eff;
    chance *= (1 - ricochetChance(shell, fam, p, cos)) * penChance(live, eff);
    if ((fam === 'he' || fam === 'hesh') && p.secondary && last >= 0) chance = 0;
    pen = residual(fam, live, eff) / (fam === 'heat' ? jetFalloff(e.t - jetT, shell.caliberMm) : 1);
    if (!surface) {
      surface = true;
      const n = scene.dirFrom(p.gi, p.n, [0, 0, 0]);
      out.normal = e.cos > 0 ? [-n[0], -n[1], -n[2]] : n;
      out.point = [origin[0] + dirN[0] * e.t, origin[1] + dirN[1] * e.t, origin[2] + dirN[2] * e.t];
    }
    if (eff >= wall || !p.secondary) {
      wall = eff;
      out.plate = p.src.name;
      out.angleDeg = (Math.acos(Math.min(1, cos)) * 180) / Math.PI;
    }
  }
  const airframe = def.kind === 'air' && last < 0;
  out.chance = last >= 0 || airframe ? chance : 0;
  for (let i = last >= 0 ? last + 1 : 0; i < list.n; i++) {
    const e = list.items[i]!;
    if (e.part && (!e.part.external || def.kind === 'air')) out.behind.push(e.part.name);
  }
  return out;
}
