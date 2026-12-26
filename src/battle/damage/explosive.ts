import { clamp, smooth } from '../../core/math.ts';
import type { HitReport } from '../../core/types/hits.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { Vector3 } from 'three';
import { breachMm, effectiveMm } from './armor.ts';
import { burst, overpressure, spall } from './behind.ts';
import { EventList, type CPart, type CPlate, type Vec } from './geom.ts';
import { Job, at, unit, type HitContext } from './job.ts';

const list = new EventList();
const SPHERE: V3[] = Array.from({ length: 32 }, (_, i): V3 => {
  const y = 1 - (2 * (i + 0.5)) / 32, r = Math.sqrt(1 - y * y), a = i * 2.399963;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});

const structural = (cal: number, tnt: number) => 0.07 * cal ** 1.3 + 105 * tnt ** 0.55;

function enclosed(job: Job, from: V3): boolean {
  let n = 0;
  for (const s of SPHERE) {
    job.scene.cast(from, s, 6, list, false);
    for (let i = 0; i < list.n; i++) {
      const e = list.items[i];
      if (!e.plate || e.plate.secondary) continue;
      if (e.cos > 0) n++;
      break;
    }
  }
  return n > SPHERE.length * 0.55;
}

export interface Contact { p: V3; dir: V3; plate: CPlate | null; cos: number; part: CPart | null; }
export function contactBlast(job: Job, at0: Contact, tntKg: number, penMm: number, primary: boolean): void {
  if (tntKg <= 0) return;
  const { p, dir, plate } = at0, reach = 0.95 * Math.cbrt(tntKg);
  const out = plate ? job.scene.dirFrom(plate.gi, plate.n, [0, 0, 0]) : [-dir[0], -dir[1], -dir[2]] as Vec;
  if (plate && at0.cos > 0) { out[0] *= -1; out[1] *= -1; out[2] *= -1; }
  const origin = at(p, out, 0.06), inside = plate ? at0.cos > 0 && enclosed(job, origin) : !!at0.part && !at0.part.external;

  for (const part of job.c.parts) {
    if (!part.external) continue;
    const d = job.scene.partDist(part, p);
    const steel = !job.air && part.type !== 'optics' && part.hardMm > 5 ? Math.min(1, (tntKg / 0.5) ** 0.8) : 1;
    if (d < reach) job.hurt(part, structural(job.shell.caliberMm, tntKg) * (1 - d / reach) * 1.2 * steel, 'blast');
  }
  if (inside) burst(job, origin, dir, tntKg);
  let open = false;
  if (plate) {
    const hit = job.strike('he', plate, Math.abs(at0.cos), penMm, p, 'blast');
    if (!primary) job.plates.pop();
    open = hit.result === 'pen';
    if (open && !inside) {
      const margin = clamp(1 - hit.effectiveMm / penMm, 0, 1);
      spall(job, p, dir, plate, 'he', margin);
      if (!plate.secondary) {
        overpressure(job, at(p, out, -0.15), tntKg, 0.6 + 0.6 * margin);
        return;
      }
    }
  }
  if (inside) return;
  let best: CPlate | null = null, bestMargin = 0, bestT = 0, bestCos = 0, bestPen = 0, bestDir: V3 = dir;
  for (const s of SPHERE) {
    job.scene.cast(origin, s, reach, list, false);
    for (let i = 0; i < list.n; i++) {
      const e = list.items[i]!, q = e.plate!;
      if (q === plate && !open) break;
      if (q.secondary) continue;
      const pen = penMm * (1 - e.t / reach) ** 1.1, margin = 1 - effectiveMm('he', job.shell.caliberMm, q, Math.abs(e.cos)) / Math.max(pen, 0.01);
      if (margin > bestMargin && e.cos < 0) { best = q; bestMargin = margin; bestT = e.t; bestCos = Math.abs(e.cos); bestPen = pen; bestDir = s; }
      break;
    }
  }
  if (!best) return;
  const point = at(origin, bestDir, bestT);
  job.strike('he', best, bestCos, bestPen, point, 'blast');
  job.ray(origin, point, 'frag', true);
  spall(job, point, bestDir, best, 'he', bestMargin);
  overpressure(job, at(point, bestDir, 0.15), tntKg * (1 - bestT / reach), 0.6 + 0.5 * bestMargin);
}

function shielded(job: Job, p: V3, part: CPart, tntKg: number): boolean {
  const c = job.scene.pointFrom(part.gi, part.c, [0, 0, 0]), d: V3 = [c[0] - p[0], c[1] - p[1], c[2] - p[2]], len = Math.max(Math.hypot(...d), 1e-3);
  job.scene.cast(p, [d[0] / len, d[1] / len, d[2] / len], len, list, false);
  for (let i = 0; i < list.n; i++) if (list.items[i].plate!.baseMm > breachMm(tntKg)) return true;
  return false;
}
export function airBurst(job: Job, p: V3, dir: V3, tntKg: number, outside = false): void {
  const r = 0.35 + 1.1 * Math.cbrt(tntKg), dmg = structural(job.shell.caliberMm, tntKg);
  for (const part of job.c.parts) {
    const d = job.scene.partDist(part, p);
    if (d >= r || (outside && part.kind === 'crew' && shielded(job, p, part, tntKg))) continue;
    const f = 1 - d / r;
    job.hurt(part, part.kind === 'crew' ? 1.6 * f * clamp((tntKg / 0.04) ** 0.4, 0.3, 2) : dmg * f, 'blast');
  }
  const n = Math.round(clamp(6 + 24 * Math.sqrt(tntKg), 6, 26));
  for (let i = 0; i < n; i++) {
    const s = SPHERE[Math.floor(((i + job.rng.next()) * SPHERE.length) / n) % SPHERE.length];
    job.splinter(p, unit(s[0] + dir[0] * 0.5, s[1] + dir[1] * 0.5, s[2] + dir[2] * 0.5), 3, 3, 0.22 * clamp((tntKg / 0.04) ** 0.25, 0.6, 1.6), 'frag');
  }
}

const reach = (tntKg: number) => Math.min(0.8 * tntKg ** 0.55, tntKg ** 0.4);
const lethalReach = (tntKg: number, mm: number) => reach(tntKg) * clamp((45 / Math.max(mm, 5)) ** 0.3, 0.9, 1.9);
const fragPierce = (tntKg: number, d: number) => 11 * tntKg ** 0.25 * Math.exp(-d / (12 * tntKg ** 0.3));

function poisson(job: Job, mean: number) {
  if (mean > 24) return Math.round(mean);
  let k = 0, p = job.rng.next();
  const l = Math.exp(-mean);
  while (p > l) { k++; p *= job.rng.next(); }
  return k;
}

const FILL: Record<string, number> = { tail: 0.35, wing_l: 0.8, wing_r: 0.8, crew: 0.6 };
const catches = (p: CPart, far: number): number =>
  Math.min(0.35, (2 * (p.h[0] * p.h[1] + p.h[1] * p.h[2] + p.h[0] * p.h[2]) * (FILL[p.type] ?? 1)) / (4 * Math.PI * Math.max(far, 0.4) ** 2));

export function resolveBlast(v: VehicleState, def: VehicleDef, shell: ShellDef, center: Vector3, tntKg: number, ctx: HitContext): HitReport | null {
  if (tntKg <= 0) return null;
  const range = center.distanceTo(v.pos);
  const job = new Job(v, def, shell, ctx);
  if (range > job.c.radius + 6 + 8 * tntKg ** 0.4) return null;
  job.heavy = tntKg >= 20;
  const c = job.toHull(center, false);
  const tough = def.kind === 'ground' && def.glides ? 0.4 : 1;
  const air = def.kind === 'air', frags = 500 * Math.sqrt(tntKg), fragDmg = 2.5 + Math.log(1 + 10 * tntKg);
  const to: Vec = [0, 0, 0];
  let struck = false;

  for (const part of job.c.parts) {
    job.scene.pointFrom(part.gi, part.c, to);
    const dx = to[0] - c[0], dy = to[1] - c[1], dz = to[2] - c[2], far = Math.max(Math.hypot(dx, dy, dz), 0.05), dir: V3 = [dx / far, dy / far, dz / far];
    const gap = job.scene.partDist(part, c);
    let mm = 0, first: CPlate | null = null, firstCos = 0, firstT = 0;
    if (!part.external) {
      job.scene.cast(c, dir, far, list, false);
      for (let i = 0; i < list.n; i++) {
        const e = list.items[i]!;
        mm += e.plate!.baseMm;
        if (!first && !e.plate!.secondary) { first = e.plate; firstCos = Math.abs(e.cos); firstT = e.t; }
      }
    }
    const pierce = fragPierce(tntKg, gap), hits = pierce > mm * job.rng.range(0.7, 1.3) ? poisson(job, frags * catches(part, far)) : 0;
    let dmg = 0, blast = 0;
    if (part.kind === 'crew') {
      const dose = (tough * lethalReach(tntKg, mm)) / Math.max(0.25, far - 0.8);
      blast = dose >= 1 ? 2 : dose > 0.6 ? ((dose - 0.6) / 0.4) ** 1.5 * 0.8 * job.rng.range(0.7, 1.2) : 0;
      dmg = hits * 0.35;
    } else if (part.type === 'track_l' || part.type === 'track_r') {
      const r = tough * Math.min(1.15 * tntKg ** 0.45, 1.24 * tntKg ** 0.4);
      blast = gap < r * 1.4 ? def.modules[part.index].hp * 1.15 * smooth(r * 1.4, r * 0.8, gap) : 0;
      dmg = pierce > 12 ? Math.min(hits, 12) * 0.8 : 0;
    } else if (air) {
      const r = 1.7 * Math.sqrt(tntKg);
      blast = gap < r ? structural(shell.caliberMm * 0.3, tntKg) * (1 - gap / r) * 1.6 : 0;
      dmg = hits * fragDmg;
    } else {
      const dose = (tough * lethalReach(tntKg, mm)) / Math.max(0.25, gap);
      blast = dose > 1 ? def.modules[part.index].hp * 0.6 * Math.min(1, dose - 1) : 0;
      dmg = Math.min(hits, 8) * fragDmg * 0.7;
    }
    if (blast <= 0 && dmg <= 0) continue;
    let hit = blast > 0 && job.hurt(part, blast, 'blast');
    if (dmg > 0 && job.hurt(part, dmg, 'frag')) hit = true;
    if (!hit) continue;
    struck = true;
    job.ray(c, [to[0], to[1], to[2]], 'frag', true);
    if (first && !job.plates.some((h) => h.plateId === first.src.id)) job.strike('he', first, firstCos, Math.max(pierce, breachMm(tntKg) * clamp(1 - firstT / (1.2 * Math.cbrt(tntKg)), 0, 1)), at(c, dir, firstT), 'blast');
  }
  if (!struck) return null;
  if (shell.type === 'NUKE') job.cause = 'nuke';
  return job.finish(c, unit(v.pos.x === center.x && v.pos.z === center.z ? 0 : -c[0], job.c.center[1] - c[1], -c[2]), 0, true);
}
