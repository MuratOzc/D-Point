import { Quaternion, Vector3 } from 'three';
import { clamp } from '../../core/math.ts';
import type { HitReport } from '../../core/types/hits.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { penAt } from '../ballistics.ts';
import { PEN_SIGMA, PEN_SPREAD, breachMm, familyOf, jetFalloff, residual, ricochetChance, type Family } from './armor.ts';
import { burst, coreDamage, crewByCore, partDrag, spall, wear } from './behind.ts';
import { airBurst, contactBlast } from './explosive.ts';
import { EventList, Scene, compile, type CastEvent, type CPlate } from './geom.ts';
import { Job, at, unit, type HitContext } from './job.ts';

const BACK_OFF_M = 1;
const MAX_LEGS = 4;
const AIRFRAME = new Set<string>(['wing_l', 'wing_r', 'tail', 'controls']);
const list = new EventList();
const sweepScene = new Scene();
const a = new Vector3(), b = new Vector3(), q = new Quaternion();

const STANDOFF_M = 0.05;
export function sweepVehicle(v: VehicleState, def: VehicleDef, from: Vector3, to: Vector3): number {
  const c = compile(def);
  a.copy(from).sub(v.pos).applyQuaternion(q.copy(v.quat).invert());
  b.copy(to).sub(from);
  const len = b.length();
  if (len < 1e-6) return -1;
  b.multiplyScalar(1 / len).applyQuaternion(q);
  const x = c.center[0] - a.x, y = c.center[1] - a.y, z = c.center[2] - a.z, s = clamp(x * b.x + y * b.y + z * b.z, 0, len);
  if ((x - b.x * s) ** 2 + (y - b.y * s) ** 2 + (z - b.z * s) ** 2 > c.radius * c.radius) return -1;
  sweepScene.set(c, v.turretYaw, v.gunPitch).cast([a.x, a.y, a.z], [b.x, b.y, b.z], len, list);
  return list.n ? Math.max(0, list.items[0].t - STANDOFF_M) : -1;
}

/** Never touches `v.alive`; the caller acts on `deathCause`. `point` must be at or before first contact, `vel` in world space. */
export function resolveHit(v: VehicleState, def: VehicleDef, shell: ShellDef, point: Vector3, vel: Vector3, ctx: HitContext): HitReport | null {
  const job = new Job(v, def, shell, ctx);
  a.copy(vel).sub(v.vel);
  if (a.lengthSq() < 1) a.copy(vel);
  const speed = a.length(), dir = job.toHull(a, true), start = at(job.toHull(point, false), dir, -BACK_OFF_M);
  job.scene.cast(start, dir, job.c.radius * 2 + 50, list);
  if (!list.n) return null;
  const entry = at(start, dir, list.items[0]!.t), fam = familyOf(shell);
  const noise = 1 + clamp(ctx.rng.gauss() * PEN_SIGMA, -PEN_SPREAD, PEN_SPREAD), table = penAt(shell, ctx.dist);
  const full = (fam === 'he' ? Math.max(table, breachMm(shell.tntKg)) : table) * noise;
  let next: Leg | null = { from: start, dir, pen: full };
  for (let i = 0; next && i < MAX_LEGS; i++) next = follow(job, next, full, fam);
  return job.finish(entry, dir, speed, false);
}

interface Leg { from: V3; dir: V3; pen: number; }

function follow(job: Job, { from, dir, pen }: Leg, full: number, fam: Family): Leg | null {
  const { shell, scene, rng, air } = job, cal = shell.caliberMm;
  scene.cast(from, dir, job.c.radius * 2 + 50, list);
  if (!list.n) { job.ray(from, at(from, dir, 2.5), 'core', false); return null; }
  const path: CastEvent[] = [];
  for (let i = 0; i < list.n; i++) path.push({ ...list.items[i] });
  const kind = fam === 'heat' ? 'jet' : 'core', src = fam === 'heat' ? 'jet' : 'core', entered = path[0].t;
  let fuseT = Infinity, jetT = Infinity, hit = false;
  const stop = (t: number) => {
    const end = Math.min(t, fuseT);
    job.ray(at(from, dir, entered), at(from, dir, end), kind, hit);
    if (fuseT < Infinity) burst(job, at(from, dir, end - 0.02), dir, shell.tntKg);
    return null;
  };

  for (const e of path) {
    if (e.t >= fuseT) return stop(fuseT);
    const p = at(from, dir, e.t), { plate, part } = e, cos = Math.abs(e.cos), contact = { p, dir, plate, cos: e.cos, part };

    if (fam === 'he' || (fam === 'hesh' && (air || !plate))) {
      if (plate && rng.chance(ricochetChance(shell, fam, plate, cos))) {
        job.strike(fam, plate, cos, pen, p, 'bounce');
        return bounce(job, contact, entered, from, hit, 0);
      }
      job.ray(at(from, dir, Math.max(0, e.t - 0.4)), p, 'core', false);
      if (!air) contactBlast(job, contact, shell.tntKg, Math.max(breachMm(shell.tntKg), fam === 'he' ? pen : 0), true);
      else {
        if (plate) job.strike('he', plate, cos, pen, p, 'blast');
        airBurst(job, at(p, dir, shell.fuseDelayM ?? 0.2), dir, shell.tntKg);
      }
      return null;
    }
    if (fam === 'heat' && jetT === Infinity && !(plate && rng.chance(ricochetChance(shell, fam, plate, cos)))) {
      jetT = e.t;
      if (air) airBurst(job, at(p, dir, plate && plate.baseMm > breachMm(shell.tntKg) ? -0.05 : 0.2), dir, shell.tntKg, true);
      else contactBlast(job, contact, shell.tntKg * 0.5, breachMm(shell.tntKg * 0.5), false);
    }

    if (part) {
      const live = fam === 'heat' ? pen * jetFalloff(e.t - jetT, cal) : pen;
      if (live <= part.hardMm) return stop(e.t);
      const dmg = part.kind === 'crew' ? crewByCore(cal) * rng.range(0.7, 1.3) : part.hardMm > 0 ? wear(fam, cal, live, part) * rng.range(0.85, 1.15) : coreDamage(fam, cal, live / full) * (AIRFRAME.has(part.type) ? clamp(0.35 + cal / 120, 0, 1) : 1) * rng.range(0.85, 1.15);
      if (job.hurt(part, dmg, src)) hit = true;
      pen -= partDrag(part, e.t1 - e.t) * (fam === 'rod' ? 0.6 : 1);
      if (pen <= 0) return stop(Math.min(e.t1, e.t + 0.6));
      continue;
    }

    if (fam === 'heat' && jetT === Infinity) {
      job.strike(fam, plate!, cos, pen, p, 'bounce');
      return bounce(job, contact, entered, from, hit, 0);
    }
    const falloff = fam === 'heat' ? jetFalloff(e.t - jetT, cal) : 1, live = pen * falloff;
    const res = job.strike(fam, plate!, cos, live, p, fam === 'heat' ? 'blast' : 'roll');
    if (res.result === 'ricochet') return bounce(job, contact, entered, from, hit, fam === 'hesh' || cal < 15 ? 0 : pen * (fam === 'ap' ? 0.72 : 0.35));
    if (fam === 'hesh') {
      const through = res.result === 'pen' && !plate!.secondary;
      if (through) spall(job, at(p, dir, plate!.src.thicknessMm / 1000), dir, plate!, fam, clamp(1 - res.effectiveMm / live, 0, 1));
      contactBlast(job, contact, shell.tntKg, breachMm(shell.tntKg), false);
      return stop(e.t);
    }
    if (res.result === 'stop') return stop(e.t);
    const left = residual(fam, live, res.effectiveMm);
    if (e.cos < 0 || air) {
      if (!plate!.secondary) spall(job, p, dir, plate!, fam, left / full);
      if (fam === 'ap' && fuseT === Infinity && arms(shell, plate!, cos)) fuseT = e.t + (shell.fuseDelayM ?? 1);
    }
    pen = left / falloff;
    if (left <= 0.5) return stop(e.t + 0.05);
  }
  let end = 0;
  for (const e of path) end = Math.max(end, e.t1);
  if (fuseT > end) fuseT = Infinity;
  return stop(fuseT < Infinity ? fuseT : end + 1.2);
}

const arms = (s: ShellDef, p: CPlate, cos: number) => s.tntKg > 0 && s.fuseMm !== undefined && p.baseMm / Math.max(cos, 0.2) >= s.fuseMm;

function bounce(job: Job, c: { p: V3; dir: V3; plate: CPlate | null }, entered: number, from: V3, hit: boolean, pen: number): Leg | null {
  job.bounced = true;
  const { p, dir } = c, n = job.scene.dirFrom(c.plate!.gi, c.plate!.n, [0, 0, 0]), k = 1.45 * (dir[0] * n[0] + dir[1] * n[1] + dir[2] * n[2]);
  const out = unit(dir[0] - k * n[0], dir[1] - k * n[1], dir[2] - k * n[2]);
  job.ray(at(from, dir, entered), p, 'core', hit);
  if (pen > 0) return { from: at(p, out, 0.01), dir: out, pen };
  job.ray(p, at(p, out, 2.5), 'core', false);
  return null;
}
