import { Quaternion, Vector3 } from 'three';
import { G, damp, smooth } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { BattleMap } from '../../world/types.ts';
import type { GameSession } from '../../battle/session.ts';
import type { ShellDef, WeaponDef } from '../../core/types/weapons.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleState, WeaponState } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import { flightTime, predictImpact, stepShell, type Wind } from '../../battle/ballistics.ts';
import { NUKE } from '../../battle/match/consts.ts';
import { harmonise, hung, salvoOf } from '../../battle/match/fire.ts';

const STEP = 1 / 60, IDLE_M = 600, MAX_M = 1500, CONE = Math.cos(0.35);
const p = new Vector3(), u = new Vector3(), last = new Vector3(), dir = new Vector3(), m = new Vector3(), to = new Vector3(), dv = new Vector3();
const inv = new Quaternion();
const mean: [number, number, number] = [0, 0, 0];

const isGun = (w: WeaponDef) => w.mount === 'fixed' && (w.kind === 'mg' || w.kind === 'autocannon');
const left = (st: WeaponState) => st.ammo.reduce((a, b) => a + b, 0);

function centre(muzzles: V3[], on?: boolean[]): V3 {
  let n = 0;
  mean.fill(0);
  muzzles.forEach((z, i) => { if (on && !on[i]) return; n++; for (let k = 0; k < 3; k++) mean[k] += z[k]; });
  if (!n) return muzzles[0] ?? [0, 0, 0];
  for (let k = 0; k < 3; k++) mean[k] /= n;
  return mean;
}

function shot(v: VehicleState, gun: WeaponDef, shell: ShellDef): void {
  const at = centre(gun.muzzles);
  p.set(at[0], at[1], at[2]).applyQuaternion(v.quat).add(v.pos);
  u.copy(harmonise(at, shell, dir)).applyQuaternion(v.quat).multiplyScalar(shell.velocity).add(v.vel);
}

export function gunPoint(v: VehicleState, gun: WeaponDef, shell: ShellDef, range: number, out: Vector3): number {
  shot(v, gun, shell);
  let d = p.distanceTo(v.pos), t = 0;
  while (t < 5) {
    last.copy(p);
    stepShell(p, u, shell, t, STEP);
    const e = p.distanceTo(v.pos);
    if (e >= range) { const f = Math.min(1, Math.max(0, (range - d) / Math.max(e - d, 1e-6))); out.copy(last).lerp(p, f); return t + f * STEP; }
    d = e;
    t += STEP;
  }
  out.copy(p);
  return t;
}

export function impactPoint(map: BattleMap, v: VehicleState, w: WeaponDef, st: WeaponState, shell: ShellDef, out: Vector3, wind?: Wind): Vector3 | null {
  if (w.kind === 'nuke') {
    p.set(0, -2, 0).applyQuaternion(v.quat).add(v.pos);
    const k = (1 - Math.exp(-0.55 * NUKE.fallS)) / 0.55;
    out.set(p.x + v.vel.x * k, 0, p.z + v.vel.z * k);
    return out.setY(Math.max(map.height(out.x, out.z), map.waterLevel));
  }
  const at = centre(w.muzzles, hung(w, st)), bomb = w.kind === 'bombs', n = Math.min(salvoOf(w, st), Math.max(1, left(st)));
  m.set(at[0], at[1], at[2]).applyQuaternion(v.quat).add(v.pos).addScaledVector(v.vel, ((n - 1) / 2) * (w.salvoGapS ?? 0.12));
  dir.set(0, bomb ? -1 : 0, bomb ? 0 : 1).applyQuaternion(v.quat).multiplyScalar(shell.velocity).add(v.vel);
  return predictImpact(map, m, dir, shell, out, bomb ? 60 : 14, wind);
}

export class AirSight {
  readonly pipper = new Vector3();
  readonly lead = new Vector3();
  range = IDLE_M;
  target: VehicleState | null = null;
  private ground = false;
  private readonly was = new Vector3();
  private readonly pull = new Vector3();
  private readonly line = new Vector3(0, 0, 1);
  private grip = 0;
  private lookAt = 0;

  ahead(s: GameSession, v: VehicleState, def: AirDef, aim: Vector3) {
    const wd = def.weapons[v.activeWeapon], shell = (wd?.kind === 'rockets' ? wd : def.weapons[def.rotor!.chin?.weapon ?? 0]).ammo[0].shell;
    if (s.world.time >= this.lookAt || s.world.time < this.lookAt - 1) {
      this.lookAt = s.world.time + 0.2;
      this.target = null;
      let near = Math.cos(0.1);
      for (const t of s.world.vehicles.values()) {
        if (!t.alive || t.team === v.team || t.vel.lengthSq() < 4) continue;
        const d = to.copy(t.pos).sub(v.pos).length(), k = to.dot(aim) / d;
        if (d > MAX_M || k < near || !s.map.visible(v.pos, last.copy(t.pos).setY(t.pos.y + 1.5), s.world.destroyed)) continue;
        near = k;
        this.target = t;
      }
    }
    const t = this.target;
    return t ? this.lead.copy(t.pos).setY(t.pos.y + (getDef(t.defId).kind === 'ground' ? 1.2 : 0)).addScaledVector(t.vel, flightTime(shell, t.pos.distanceTo(v.pos))) : null;
  }
  update(s: GameSession, v: VehicleState, def: AirDef, strike: Vector3 | null, steady: boolean, dt: number) {
    const ok = this.solve(s, v, def, dt), rockets = strike !== null && strike.distanceTo(v.pos) < 2500;
    const on = !steady && (rockets || (ok && (this.target !== null || this.ground)));
    this.grip = damp(this.grip, on ? 1 : 0, 4, dt);
    if (on) {
      to.copy(rockets ? strike : this.pipper).sub(v.pos).normalize().applyQuaternion(inv.copy(v.quat).conjugate());
      this.line.lerp(to, 1 - Math.exp(-8 * dt)).normalize();
    }
    return ok;
  }
  lay(v: VehicleState, aim: Vector3, cmd: Vector3) {
    dir.set(0, 0, 1).applyQuaternion(v.quat);
    const k = this.grip * (1 - smooth(0.12, 0.3, aim.angleTo(dir)));
    if (k > 0) cmd.addScaledVector(dir.sub(to.copy(this.line).applyQuaternion(v.quat)), k).normalize();
  }

  private solve(s: GameSession, v: VehicleState, def: AirDef, dt: number) {
    let gi = -1;
    def.weapons.forEach((w, i) => {
      if (!isGun(w) || !(w.ammo[0].count > 0)) return;
      const b = gi < 0 ? null : def.weapons[gi], dry = left(v.weapons[i]) === 0;
      if (!b || (left(v.weapons[gi]) === 0 && !dry) || (!dry && w.ammo[0].shell.caliberMm > b.ammo[0].shell.caliberMm)) gi = i;
    });
    const before = this.target;
    this.target = null;
    this.ground = false;
    if (gi < 0) return false;
    const gun = def.weapons[gi], shell = gun.ammo[v.weapons[gi].loaded].shell, reach = def.era === 'modern' ? MAX_M : 1000;
    this.target = this.pick(s, v, reach);
    const t = this.target;
    let want = IDLE_M;
    if (t) {
      if (t !== before) { this.pull.set(0, 0, 0); this.was.copy(t.vel); }
      if (dt > 0) {
        dv.copy(t.vel).sub(this.was).divideScalar(dt).clampLength(0, 9 * G);
        this.pull.lerp(dv, 1 - Math.exp(-5 * dt));
      }
      this.was.copy(t.vel);
      let time = 0;
      want = t.pos.distanceTo(v.pos);
      for (let i = 0; i < 4; i++) {
        time = gunPoint(v, gun, shell, want, this.pipper);
        this.lead.copy(t.pos).addScaledVector(t.vel, time).addScaledVector(this.pull, time * time * 0.5);
        want = this.lead.distanceTo(v.pos);
      }
      this.range = want;
    } else {
      to.copy(this.pipper).sub(v.pos);
      const far = to.length(), hit = far > 1 ? s.map.raycastTerrain(v.pos, to.divideScalar(far), MAX_M) : -1;
      this.ground = hit > 0;
      if (hit > 0) want = hit;
      this.range = damp(this.range, want, 7, dt);
    }
    gunPoint(v, gun, shell, this.range, this.pipper);
    return true;
  }

  private pick(s: GameSession, v: VehicleState, reach: number) {
    let best: VehicleState | null = null, score = CONE;
    const nose = dir.set(0, 0, 1).applyQuaternion(v.quat);
    for (const e of s.world.vehicles.values()) {
      if (!e.alive || e.team === v.team || getDef(e.defId).kind !== 'air') continue;
      const r = to.copy(e.pos).sub(v.pos).length();
      if (r > reach || r < 1) continue;
      const k = to.divideScalar(r).dot(nose) + (e.id === v.lock?.targetId ? 1 : e === this.target ? 0.02 : 0);
      if (k <= score || s.map.raycastTerrain(v.pos, to, r - 5) >= 0) continue;
      best = e;
      score = k;
    }
    return best;
  }
}
