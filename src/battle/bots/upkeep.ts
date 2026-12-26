import { Vector3 } from 'three';
import { clamp, lerp, wrapPi } from '../../core/math.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { ModuleType } from '../../core/types/armour.ts';
import { DAMAGED } from '../damage/tick.ts';
import { flatDist, yawOf, type Ctx } from './context.ts';
import type { Driver } from './driver.ts';
import type { SledDriver } from './glide.ts';
import type { Gunner } from './gunner.ts';
import type { Senses, Contact } from './senses.ts';
import type { Tactics } from './tactics.ts';
import type { Watch } from './watch.ts';
import type { CoverSearch } from './cover.ts';

const up = new Vector3();
const DRIVES = new Set<ModuleType>(['engine', 'transmission', 'track_l', 'track_r']);

export class Upkeep {
  private smokeAt = -99;
  private actAt = 0;
  private burnSeen = -1;
  private helpless = 0;
  private readonly senses: Senses;
  private readonly gunner: Gunner;
  private readonly tactics: Tactics;
  private readonly watch: Watch;
  private readonly cover: CoverSearch;
  private readonly driver: Driver | SledDriver;
  constructor(senses: Senses, gunner: Gunner, tactics: Tactics, watch: Watch, cover: CoverSearch, driver: Driver | SledDriver) {
    this.senses = senses;
    this.gunner = gunner;
    this.tactics = tactics;
    this.watch = watch;
    this.cover = cover;
    this.driver = driver;
  }

  see(c: Ctx<GroundDef>, canMove: boolean, canFire: boolean, target: Contact | null, site: number) {
    const { me, now, skill, actions } = c, hurt = now - this.senses.hitAt < 5;
    if (me.fire > 0) {
      if (this.burnSeen < 0) this.burnSeen = now + lerp(skill.reaction[0], skill.reaction[1], c.rng.next()) * 0.8;
      if (now >= this.burnSeen && me.fpe > 0 && me.repair.kind !== 'extinguish') { actions.push({ type: 'extinguish' }); this.burnSeen = now + 2; }
    } else this.burnSeen = -1;

    const pressed = this.watch.pressed(c, target), aside = Math.abs(wrapPi(this.watch.threatYaw - yawOf(me) - me.turretYaw)) < 0.7, z = c.world.zones[site];
    const crossing = !this.tactics.trick && now - this.cover.at > 9 && me.vel.length() > 3 && (this.gunner.plan?.kill ?? 0) < 0.15 && !!z && flatDist(me.pos, z) > z.radius + 60;
    if (me.smoke > 0 && now - this.smokeAt > 25 && (this.tactics.bare || crossing) && aside && this.senses.underFire(c) && c.rng.chance(skill.craft * 0.7 * c.dt)) { actions.push({ type: 'smoke' }); this.smokeAt = now; }
    if (me.smoke > 0 && now - this.smokeAt > 16 && hurt && (!canMove || !canFire || me.fire > 0 || (pressed && c.rng.chance(skill.craft * 0.25 * c.dt)))) {
      if (c.rng.chance(clamp(skill.craft * 1.6 * c.dt, 0, 1))) { actions.push({ type: 'smoke' }); this.smokeAt = now; }
    }

    if (now >= this.actAt && me.repair.kind === 'none' && me.fire <= 0 && broken(c, canMove, canFire)) {
      const covered = now - this.smokeAt < 8 || !pressed, idle = !canFire || this.gunner.reloadLeft(c) > 5;
      if (covered || idle) {
        if (me.vel.length() < 0.8) actions.push({ type: 'repair' });
        else if (!pressed) this.driver.hold(c, null);
        this.actAt = now + 0.7;
      }
    }

    const flipped = up.set(0, 1, 0).applyQuaternion(me.quat).y < 0.25;
    if (flipped || this.driver.stuckFor > 55) this.helpless += c.dt; else this.helpless = 0;
    if (this.helpless > 9 && !target?.seen) { actions.push({ type: 'bail' }); this.helpless = 0; }
  }
}
export function broken(c: Ctx<GroundDef>, canMove: boolean, canFire: boolean) {
  if ((!canMove || !canFire) && !c.def.airscrew) return true;
  if (c.def.airscrew && c.def.modules.some((m, i) => c.me.modules[i].hp < c.me.modules[i].max * DAMAGED && DRIVES.has(m.type))) return true;
  return c.def.modules.some((m, i) => c.me.modules[i].hp <= 0 && m.type !== 'ammo' && m.type !== 'fuel' && m.type !== 'radio');
}
