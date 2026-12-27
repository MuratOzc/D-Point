import { Quaternion, Vector3 } from 'three';
import { Rng } from '../../core/math.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import { freshParts, resolveHit } from '../damage/index.ts';
import { loadout } from './loadout.ts';

/** Metres in front of the plate a trial shot starts. `resolveHit` looks no further than 50 m and the size of the vehicle. */
export const TRIAL_M = 40;

export interface TrialPart { name: string; kind: 'crew' | 'module'; share: number; }
export interface TrialResult { shots: number; through: number; lost: number; plate: string; thicknessMm: number; angleDeg: number; effectiveMm: number; penMm: number; parts: TrialPart[]; }

const untouched = (def: VehicleDef): VehicleState => {
  const ammo = loadout(def, {});
  return {
    id: 1, defId: def.id, playerId: '', name: def.name, bot: true, team: 'red', alive: true, bornAt: 0, diedAt: 0, deathCause: null,
    pos: new Vector3(), quat: new Quaternion(), vel: new Vector3(), angVel: new Vector3(), turretYaw: 0, gunPitch: 0, trackL: 0, trackR: 0, rpm: 0.2, gear: 1, grounded: true, spread: 0,
    throttle: 0, afterburner: false, gLoad: 1, aoa: 0, stick: new Vector3(), gearDown: false, gEffect: 0, flares: 0,
    weapons: def.weapons.map((w, i) => ({ ammo: [...ammo[i]], loaded: 0, next: 0, reload: 0, reloadTotal: w.reloadS, magazine: w.magazine ?? 1, muzzle: 0 })),
    activeWeapon: 0, ...freshParts(def), fire: 0, repair: { kind: 'none', left: 0, total: 0 }, fpe: 0, smoke: 0, rangeM: null, lock: null, spottedUntil: 0, invulnerableUntil: 0,
  };
};

/** The same round at the same spot, again and again, each time at an untouched vehicle and through the damage model of the battle. */
export class Trial {
  private readonly rng = new Rng(4711);
  private readonly from: Vector3;
  private readonly vel: Vector3;
  private readonly tally = new Map<string, TrialPart>();
  private readonly def: VehicleDef;
  private readonly shell: ShellDef;
  private readonly dist: number;
  private readonly most: number;
  private readonly sum: TrialResult = { shots: 0, through: 0, lost: 0, plate: '', thicknessMm: 0, angleDeg: 0, effectiveMm: 0, penMm: 0, parts: [] };
  missed = false;

  constructor(def: VehicleDef, shell: ShellDef, dist: number, from: V3, dir: V3, most = 100) {
    this.def = def;
    this.shell = shell;
    this.dist = dist;
    this.most = most;
    this.from = new Vector3(...from);
    this.vel = new Vector3(...dir).setLength(Math.max(shell.velocity, 100));
  }
  get done(): boolean { return this.missed || this.sum.shots >= this.most; }
  run(ms = Infinity): this {
    const end = performance.now() + ms;
    do this.shoot(); while (!this.done && performance.now() < end);
    return this;
  }
  private shoot() {
    const { def, sum } = this;
    if (this.done) return;
    const r = resolveHit(untouched(def), def, this.shell, this.from, this.vel, { reportId: 0, time: 1, shooter: null, dist: this.dist, rng: this.rng });
    if (!r) { this.missed = true; return; }
    if (!sum.shots++) {
      const wall = r.plates.find((p) => p.result !== 'pen') ?? r.plates.reduce<(typeof r.plates)[number] | null>((a, p) => (a && a.effectiveMm >= p.effectiveMm ? a : p), null);
      if (wall) Object.assign(sum, { plate: wall.name, thicknessMm: wall.thicknessMm, angleDeg: wall.angleDeg, effectiveMm: wall.effectiveMm, penMm: wall.penMm }); else sum.plate = r.parts[0]?.name ?? '';
    }
    if (r.outcome === 'pen' || r.outcome === 'kill') sum.through++;
    if (r.outcome === 'kill') sum.lost++;
    for (const p of r.parts) {
      if (!p.killed) continue;
      const key = `${p.kind}${p.index}`, t = this.tally.get(key) ?? { name: p.name, kind: p.kind, share: 0 };
      t.share++;
      this.tally.set(key, t);
    }
  }
  get result(): TrialResult | null {
    const { sum } = this, n = sum.shots;
    if (!n) return null;
    return { ...sum, through: sum.through / n, lost: sum.lost / n, parts: [...this.tally.values()].map((p) => ({ ...p, share: p.share / n })).sort((a, b) => b.share - a.share) };
  }
}
