import { Quaternion, Vector3 } from 'three';
import { clamp, type Rng } from '../../core/math.ts';
import type { DeathCause, VehicleState } from '../../core/types/state.ts';
import type { FragmentRay, HitOutcome, HitReport, PartHit, PlateHit } from '../../core/types/hits.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { effectiveMm, ricochetChance, type Family } from './armor.ts';
import { EventList, Scene, compile, type CPart, type CPlate, type Compiled, type Vec } from './geom.ts';
import { airframeLost, crewLost, loseRounds, rackRounds, runtime } from './state.ts';

export interface HitContext { reportId: number; time: number; shooter: VehicleState | null; dist: number; rng: Rng; }
export type Source = 'core' | 'jet' | 'frag' | 'blast';

export const RAY_CAP = 60;
export const AMMO_CHANCE: Record<Source, number> = { core: 0.62, jet: 0.7, frag: 0.42, blast: 0.5 };
export const FIRE_CHANCE: Record<Source, number> = { core: 0.45, jet: 0.65, frag: 0.28, blast: 0.35 };

const scene = new Scene();
const frags = new EventList();
const q = new Quaternion(), vec = new Vector3();
const tmp: Vec = [0, 0, 0];

export const at = (o: V3, d: V3, t: number): V3 => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
export const unit = (x: number, y: number, z: number): V3 => {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};
export const round = (p: V3): V3 => [Math.round(p[0] * 1e3) / 1e3, Math.round(p[1] * 1e3) / 1e3, Math.round(p[2] * 1e3) / 1e3];

export function scatter(axis: V3, cone: number, rng: Rng): V3 {
  const a = cone * Math.sqrt(rng.next()), b = rng.next() * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
  const up: V3 = Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = unit(axis[1] * up[2] - axis[2] * up[1], axis[2] * up[0] - axis[0] * up[2], axis[0] * up[1] - axis[1] * up[0]);
  const wx = axis[1] * u[2] - axis[2] * u[1], wy = axis[2] * u[0] - axis[0] * u[2], wz = axis[0] * u[1] - axis[1] * u[0];
  const x = s * Math.cos(b), y = s * Math.sin(b);
  return [axis[0] * c + u[0] * x + wx * y, axis[1] * c + u[1] * x + wy * y, axis[2] * c + u[2] * x + wz * y];
}

export class Job {
  readonly v: VehicleState;
  readonly def: VehicleDef;
  heavy = false;
  readonly c: Compiled;
  readonly scene = scene;
  readonly shell: ShellDef;
  readonly rng: Rng;
  readonly air: boolean;
  readonly rays: FragmentRay[] = [];
  readonly plates: PlateHit[] = [];
  readonly spent: Set<number>;
  cause: DeathCause | null = null;
  perforated = false;
  inner = false;
  bounced = false;
  readonly ctx: HitContext;
  private readonly parts = new Map<number, PartHit>();
  private readonly mute: boolean;
  private blastDown = 0;
  private otherDown = 0;

  constructor(v: VehicleState, def: VehicleDef, shell: ShellDef, ctx: HitContext) {
    this.v = v;
    this.def = def;
    this.c = compile(def);
    this.shell = shell;
    this.ctx = ctx;
    this.rng = ctx.rng;
    this.air = def.kind === 'air';
    this.mute = !v.alive || ctx.time < v.invulnerableUntil;
    this.spent = runtime(v).era;
    scene.set(this.c, v.turretYaw, v.gunPitch).spent = this.spent;
  }
  toHull(world: Vector3, dir: boolean): V3 {
    vec.copy(world);
    if (!dir) vec.sub(this.v.pos);
    vec.applyQuaternion(q.copy(this.v.quat).invert());
    return dir ? unit(vec.x, vec.y, vec.z) : [vec.x, vec.y, vec.z];
  }
  strike(f: Family, p: CPlate, cos: number, pen: number, point: V3, mode: 'roll' | 'bounce' | 'blast'): PlateHit {
    const eff = effectiveMm(f, this.shell.caliberMm, p, cos, this.shell.tandem);
    const hit: PlateHit = {
      plateId: p.src.id, name: p.src.name, group: p.src.group, material: p.src.material,
      point: round(this.scene.pointTo(p.gi, point, tmp)), thicknessMm: p.src.thicknessMm,
      angleDeg: (Math.acos(clamp(cos, 0, 1)) * 180) / Math.PI, effectiveMm: eff, penMm: Math.max(0, pen),
      result: mode === 'bounce' || (mode === 'roll' && this.rng.chance(ricochetChance(this.shell, f, p, cos))) ? 'ricochet' : pen >= eff ? 'pen' : 'stop',
    };
    this.plates.push(hit);
    if (hit.result === 'pen' && !p.secondary) this.perforated = true;
    if (p.src.material === 'era' && !this.mute && (f === 'heat' || this.shell.caliberMm >= 40) && hit.result !== 'ricochet') this.spent.add(p.index);
    return hit;
  }
  ray(from: V3, to: V3, kind: FragmentRay['kind'], hit: boolean) {
    this.rays.push({ from: round(from), to: round(to), kind, hit });
  }
  hurt(p: CPart, dmg: number, src: Source) {
    const st = p.kind === 'crew' ? this.v.crew[p.index] : this.v.modules[p.index];
    if (dmg <= 0 || st.hp <= 0) return false;
    if (this.mute) return true;
    if (!p.external) this.inner = true;
    const before = st.hp, key = p.kind === 'crew' ? p.index : p.index + 1000;
    let hp = Math.max(0, before - dmg);
    if (p.kind === 'crew' && this.def.kind === 'ground' && this.def.glides && !this.heavy) hp = Math.max(hp, (this.parts.get(key)?.before ?? before) - 0.25);
    if (hp < st.max * (p.kind === 'crew' ? 0.12 : 0.03)) hp = 0;
    st.hp = hp;
    const rec = this.parts.get(key);
    if (rec) {
      rec.after = hp;
      rec.killed = hp <= 0;
    } else this.parts.set(key, { kind: p.kind, index: p.index, name: p.name, before, after: hp, killed: hp <= 0 });
    if (p.kind === 'crew') {
      if (hp <= 0) { if (src === 'blast') this.blastDown++; else this.otherDown++; }
      return true;
    }
    const frac = clamp(dmg / st.max, 0, 1);
    if (p.type === 'ammo' || p.type === 'autoloader') this.ammo(p, frac, src, before);
    else if (p.type === 'fuel') {
      if (hp <= 0 && this.rng.chance(this.air ? 0.12 : src === 'core' || src === 'jet' ? 0.3 : 0.06)) this.cause ??= 'fuel';
      if (this.rng.chance(frac * FIRE_CHANCE[src] * (this.air ? 1.5 : 1))) this.ignite();
    } else if (p.type === 'engine' && this.rng.chance(frac * FIRE_CHANCE[src] * 0.6)) this.ignite();
    return true;
  }
  ignite() { if (!this.mute && this.v.fire <= 0) this.v.fire = 0.01; }
  private ammo(p: CPart, frac: number, src: Source, before: number) {
    const st = this.v.modules[p.index], m = this.def.modules[p.index], hp = st.hp;
    st.hp = before;
    const rounds = rackRounds(this.v, this.def, p.index), fill = rounds < 0.5 ? 0 : 0.45 + 0.55 * clamp(rounds / (0.6 * m.rounds!), 0, 1);
    if (fill > 0 && this.rng.chance(frac * fill * AMMO_CHANCE[src])) {
      if (m.blowout) loseRounds(this.v, this.def, p.index);
      else this.cause = 'ammo';
      st.hp = 0;
      const rec = this.parts.get(p.index + 1000)!;
      rec.after = 0;
      rec.killed = true;
      return;
    }
    if (hp <= 0) loseRounds(this.v, this.def, p.index);
    st.hp = hp;
  }

  splinter(from: V3, dir: V3, reach: number, pierce: number, power: number, kind: FragmentRay['kind']) {
    this.scene.cast(from, dir, reach, frags);
    let t = reach, hit = false;
    for (let i = 0; i < frags.n; i++) {
      const e = frags.items[i];
      if (e.plate) {
        const mm = e.plate.baseMm / Math.max(0.2, Math.abs(e.cos));
        if (mm > pierce) { t = e.t; break; }
        pierce -= mm;
        power *= 0.7;
        continue;
      }
      const p = e.part!;
      if (p.external && !this.air) continue;
      if (this.hurt(p, p.kind === 'crew' ? power * this.rng.range(0.6, 1.4) : power * (this.air ? 5 : 26), 'frag')) hit = true;
      t = p.kind === 'crew' ? e.t + Math.min(0.25, e.t1 - e.t) : e.t + Math.min(0.1, e.t1 - e.t);
      if (p.kind === 'module' || power < 0.35) break;
      power *= 0.4;
      t = reach;
    }
    this.ray(from, at(from, dir, t), kind, hit);
  }

  finish(entry: V3, dir: V3, impactMs: number, blast: boolean): HitReport {
    const v = this.v;
    if (!this.mute && !this.cause) {
      if (airframeLost(v, this.def)) this.cause = 'breakup';
      else if (crewLost(v, this.def)) this.cause = this.blastDown > this.otherDown ? 'overpressure' : 'crew';
    }
    const parts = [...this.parts.values()], s = this.ctx.shooter, last = this.plates[this.plates.length - 1];
    let outcome: HitOutcome;
    if (this.cause) outcome = 'kill';
    else if (blast) outcome = 'splash';
    else if (this.inner || (this.perforated && !this.mute)) outcome = 'pen';
    else if (parts.length > 0 || !last) outcome = 'external';
    else outcome = this.bounced && last.result !== 'pen' ? 'ricochet' : 'nopen';
    this.rays.sort((a, b) => Number(b.kind === 'core' || b.kind === 'jet') - Number(a.kind === 'core' || a.kind === 'jet') || Number(b.hit) - Number(a.hit));
    if (this.rays.length > RAY_CAP) this.rays.length = RAY_CAP;
    return {
      id: this.ctx.reportId, time: this.ctx.time,
      shooterId: s?.id ?? -1, shooterName: s?.name ?? '', shooterDef: s?.defId ?? v.defId,
      victimId: v.id, victimName: v.name, victimDef: v.defId,
      shell: this.shell.name, shellType: this.shell.type, distM: this.ctx.dist, impactMs,
      turretYaw: v.turretYaw, gunPitch: v.gunPitch, dir: round(dir), entry: round(entry),
      plates: this.plates, parts, rays: this.rays, outcome, deathCause: this.cause, ...(v.alive && this.mute ? { spawnProtected: true } : {}),
      crewHp: v.crew.map((c) => c.hp), moduleHp: v.modules.map((m) => m.hp),
    };
  }
}
