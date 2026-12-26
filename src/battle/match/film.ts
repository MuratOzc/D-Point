import { Vector3 } from 'three';
import type { DeathCause, VehicleLook, VehicleState } from '../../core/types/state.ts';
import type { DeathFilm, HitReport, Stance } from '../../core/types/hits.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { V3 } from '../../core/types/ids.ts';
import { CREDIT_S } from './consts.ts';
import { blameOf, emit, playerOf, type Blame, type Core, type ShellRt, type VehRt } from './core.ts';

export interface Shot { stance: Stance; look?: VehicleLook; weapon: number; }
export interface Proof { at: number; shell: ShellDef | null; report: HitReport | null; film: Omit<DeathFilm, 'cause' | 'lateS' | 'report'>; }

const MOST = 16, FIRST_GAP_S = 1 / 30;
const cm = (x: number) => Math.round(x * 100) / 100, spot = (p: { x: number; y: number; z: number }): V3 => [cm(p.x), cm(p.y), cm(p.z)];
const a = new Vector3();

export const stanceOf = (v: Pick<VehicleState, 'pos' | 'quat' | 'turretYaw' | 'gunPitch'>, vel: Vector3): Stance =>
  ({ pos: spot(v.pos), quat: [v.quat.x, v.quat.y, v.quat.z, v.quat.w], vel: spot(vel), turretYaw: v.turretYaw, gunPitch: v.gunPitch });

export class Trail {
  readonly at: DeathFilm['path'];
  private gap = FIRST_GAP_S;
  private kept = 1;
  constructor(from: Vector3) { this.at = [[0, ...spot(from)]]; }
  follow(age: number, p: Vector3): void {
    const { at } = this;
    if (age < at[at.length - 1]![0] + this.gap) return;
    at.push([age, ...spot(p)]);
    if (at.length < MOST) return;
    this.gap *= 2;
    const { kept } = this, rest = at.splice(kept);
    at.push(...rest.filter((_, i) => i % 2));
  }
  corner(age: number, p: Vector3): void { this.at.push([age, ...spot(p)]); this.kept = Math.min(this.at.length, MOST / 2); }
}

const byOf = (b: Blame) => ({ id: b.playerId, name: b.name, team: b.team, def: b.defId, weapon: b.weapon });
export function remember(c: Core, rt: VehRt, rep: HitReport, by: Blame, sh: ShellRt | undefined): void {
  const { v } = rt, end = spot(a.set(...rep.entry).applyQuaternion(v.quat).add(v.pos)), from = sh?.shot;
  rt.proof = {
    at: c.world.time, shell: sh?.s.def ?? null, report: rep,
    film: { why: 'shot', by: byOf(by), shooter: from ? { ...from.stance, weapon: from.weapon, ...(from.look && { look: from.look }) } : null, victim: stanceOf(v, v.vel), path: [...(sh?.trail.at ?? []), [sh?.s.age ?? 0, ...end]] },
  };
  if (v.fire > 0) rt.lit ??= rt.proof;
}
export function collided(c: Core, rt: VehRt, other: VehRt, closing?: number): void {
  const { v } = rt, o = other.v, vel = closing === undefined ? o.vel : a.copy(v.pos).sub(o.pos).setLength(closing);
  rt.proof = { at: c.world.time, shell: null, report: null, film: { why: 'ram', by: byOf(blameOf(o, '')), shooter: { ...stanceOf(o, vel), weapon: 0, ...(o.look && { look: o.look }) }, victim: stanceOf(v, closing === undefined ? v.vel : new Vector3()), path: [] } };
}

function reason(c: Core, rt: VehRt, cause: DeathCause) {
  if (cause === 'nuke' || cause === 'bailout' || cause === 'drowned') return null;
  const { proof, lit } = rt, now = c.world.time;
  if (proof?.at !== now && rt.v.fire > 0 && lit) return lit;
  return proof && now - proof.at <= CREDIT_S ? proof : null;
}
/** Tells a player, and nobody else, how the vehicle was lost. Must not carry anything the enemy does after its shot. */
export function tellDeath(c: Core, rt: VehRt, cause: DeathCause, leftArea: boolean): void {
  const p = playerOf(c, rt.v), why = p && !p.bot && !leftArea ? reason(c, rt, cause) : null;
  if (!why) return;
  const lateS = cm(c.world.time - why.at);
  emit(c, { t: 'film', to: p!.id, film: { ...why.film, cause, lateS, report: lateS ? why.report : why.report?.id ?? null }, ...(why.shell && { shell: why.shell }) });
}
