import { Vector3 } from 'three';
import { G } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { ShellDef, WeaponDef } from '../../core/types/weapons.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { flightTime, leadPoint, predictImpact } from '../ballistics.ts';
import { flatDist, type Ctx } from './context.ts';
import type { Contact } from './senses.ts';
import type { Run } from './strike.ts';

/** One for all pilots: a run between two looks steers by the mark that was set last, whoever set it. */
export const mark = new Vector3();
const ZEROED_M = 400;
const hit = new Vector3(), tmp = new Vector3(), from = new Vector3();
export interface Store { def: WeaponDef; index: number; }

export class AirArms {
  storeAt = 0;
  private lockAt = 0;
  private burstUntil = 0;
  private restUntil = 0;

  guns(c: Ctx<AirDef>) {
    let best: WeaponDef | null = null;
    for (let i = 0; i < c.def.weapons.length; i++) {
      const w = c.def.weapons[i];
      if ((w.kind !== 'autocannon' && w.kind !== 'mg') || w.mount !== 'fixed' || !c.me.weapons[i].ammo.some((n) => n > 0)) continue;
      if (!best || w.ammo[0].shell.caliberMm > best.ammo[0].shell.caliberMm) best = w;
    }
    return best;
  }
  store(c: Ctx<AirDef>, kind: WeaponDef['kind']): Store | null {
    for (let i = 0; i < c.def.weapons.length; i++) {
      const w = c.def.weapons[i];
      if (w.kind === kind && c.me.weapons[i].ammo.some((n) => n > 0)) return { def: w, index: i };
    }
    return null;
  }
  arm(c: Ctx<AirDef>, index: number) {
    if (c.me.activeWeapon === index) return true;
    c.actions.push({ type: 'selectWeapon', weapon: index });
    return false;
  }
  gunLine(c: Ctx<AirDef>, at: Vector3, vel: Vector3, shell: ShellDef, dir: Vector3) {
    const t = flightTime(shell, ZEROED_M);
    leadPoint(c.me.pos, c.me.vel, at, vel, shell, dir).sub(c.me.pos).normalize();
    dir.addScaledVector(tmp.set(0, 1, 0).applyQuaternion(c.me.quat), (-0.5 * G * t * t) / ZEROED_M).normalize();
  }
  squeeze(c: Ctx<AirDef>, len: number, rest: number) {
    if (c.now < this.burstUntil) { c.input.fire = true; return; }
    if (c.now < this.restUntil) return;
    this.burstUntil = c.now + len * (0.7 + c.rng.next() * 0.7);
    this.restUntil = this.burstUntil + rest * (0.6 + c.rng.next());
    c.input.fire = true;
  }
  flyMissile(c: Ctx<AirDef>, k: Contact, dist: number, off: number) {
    const s = this.store(c, 'aam');
    if (!s || c.skill.careless || c.now < this.storeAt || dist > (s.def.ammo[0].shell.guidance?.rangeM ?? 4000) * 0.75 || dist < 500 || off > 0.32 || !this.arm(c, s.index)) return;
    const lock = c.me.lock;
    if (lock?.targetId === k.id && lock.progress >= 1) {
      c.input.fireSecondary = true;
      this.storeAt = c.now + 5 + c.rng.next() * 4;
    } else if (lock?.targetId !== k.id && c.now >= this.lockAt) {
      c.actions.push({ type: 'lock' });
      this.lockAt = c.now + 0.5;
    }
  }
  ownMissile(c: Ctx, type: ShellDef['type']) {
    for (const s of c.world.shells.values()) if (s.ownerId === c.me.id && s.def.type === type) return true;
    return false;
  }
  ready(c: Ctx<AirDef>, run: Run) {
    if (c.now < this.storeAt || !this.arm(c, run.index)) return false;
    const count = this.stick(run);
    if (count === (c.me.weapons[run.index].salvo ?? run.def.salvo ?? 1)) return true;
    c.actions.push({ type: 'salvo', weapon: run.index, count });
    return false;
  }
  private stick(run: Run) {
    const all = run.def.salvos, usual = run.def.salvo ?? 1;
    if (!all) return usual;
    return run.kind === 'bombs' && run.def.ammo[0].shell.tntKg < 60 ? all.find((n) => n >= usual * 2) ?? usual : usual;
  }
  fall(c: Ctx<AirDef>, index: number) {
    const { me } = c, w = c.def.weapons[index], shell = w.ammo[0].shell, st = me.weapons[index], n = Math.min(st.salvo ?? w.salvo ?? 1, st.ammo[0]);
    from.set(0, 0, 0);
    for (const m of w.muzzles) from.add(tmp.set(0, m[1], m[2]));
    from.divideScalar(w.muzzles.length).applyQuaternion(me.quat).add(me.pos).addScaledVector(me.vel, ((n - 1) / 2) * (w.salvoGapS ?? 0.12));
    tmp.set(0, w.kind === 'bombs' ? -1 : 0, w.kind === 'bombs' ? 0 : 1).applyQuaternion(me.quat).multiplyScalar(shell.velocity).add(me.vel);
    return predictImpact(c.map, from, tmp, shell, hit, 40, c.world.weather.wind);
  }
  spent(c: Ctx<AirDef>, idleAt: number) {
    const heavy = !!this.store(c, 'bombs') || !!this.store(c, 'rockets') || !!this.store(c, 'atgm');
    if (c.def.cls === 'bomber') return !this.store(c, 'bombs');
    if (c.def.cls === 'attacker' && this.emptied(c) && c.now - idleAt > 8) return true;
    if (heavy) return false;
    if (c.def.cls !== 'attacker') return !this.guns(c) && !this.store(c, 'aam');
    let most = 0;
    for (const w of c.def.weapons) if (w.mount === 'fixed') most = Math.max(most, w.ammo[0].shell.caliberMm);
    return (this.guns(c)?.ammo[0]!.shell.caliberMm ?? 0) < most;
  }
  private emptied(c: Ctx<AirDef>) { return c.def.weapons.some((w, i) => w.kind === 'atgm' && !c.me.weapons[i].ammo.some((n) => n > 0)); }
}
export function friendNear(c: Ctx, at: Vector3, r: number) {
  return c.board.ground[c.me.team].some((v: VehicleState) => flatDist(v.pos, at) < r);
}
