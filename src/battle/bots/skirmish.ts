import type { GroundDef } from '../../core/types/vehicles.ts';
import type { ZoneState } from '../../core/types/state.ts';
import { flatDist, type Ctx } from './context.ts';
import type { SledDriver } from './glide.ts';
import type { Contact } from './senses.ts';

interface Pt { x: number; z: number; }
const PASS_M = 170, QUIET_S = 9, HANG_S = 30, HANG_AGAIN_S = 45;

export class Skirmish {
  private lap: Pt | null = null;
  private lapUntil = 0;
  private passUntil = 0;
  private passAgain = 0;
  private side = 0;
  private foeAt = -QUIET_S;
  private hangUntil = 0;
  private hangAgain = 0;

  move(c: Ctx<GroundDef>, driver: SledDriver, zone: ZoneState, goal: Pt, target: Contact | null, rest: boolean, power: number, wary: boolean) {
    const { me, now } = c;
    if (wary || target?.seen) this.foeAt = now;
    if (rest || this.hangs(c)) { driver.hold(c, null); return; }
    if (flatDist(me.pos, zone) > zone.radius * 0.8) {
      this.lap = null;
      if (target?.seen && !target.air && power > 0.6 && flatDist(target.pos, me.pos) < PASS_M && now >= this.passAgain) { this.passUntil = now + 11; this.passAgain = now + 24; this.side = c.rng.chance(0.5) ? 1 : -1; }
      if (target?.seen && now < this.passUntil) { driver.go(c, { ...this.beside(c, target), speed: 0.8, arrive: 4, through: true }, power); return; }
      driver.go(c, { ...goal, speed: 1, arrive: 6, through: true }, power);
      return;
    }
    if (!this.lap || now > this.lapUntil || flatDist(me.pos, this.lap) < 8) { this.lap = this.nextLap(c, zone); this.lapUntil = now + 16; }
    driver.go(c, { ...this.lap, speed: target?.seen ? 0.42 : 0.34, arrive: 5, through: true }, power);
  }

  private hangs(c: Ctx<GroundDef>) {
    const i = c.def.weapons.findIndex((w) => w.byHandS), s = c.me.weapons[i], { now } = c;
    if (!s || now - this.foeAt < QUIET_S || s.magazine >= Math.min(c.def.weapons[i].magazine!, s.ammo[s.loaded])) { this.hangUntil = 0; return false; }
    if (!this.hangUntil && now >= this.hangAgain && s.magazine < 3) { this.hangUntil = now + HANG_S; this.hangAgain = this.hangUntil + HANG_AGAIN_S; }
    return now < this.hangUntil;
  }

  private beside(c: Ctx<GroundDef>, k: Contact): Pt {
    const x = k.pos.x + k.vel.x * 1.5, z = k.pos.z + k.vel.z * 1.5, dx = x - c.me.pos.x, dz = z - c.me.pos.z, l = Math.hypot(dx, dz) || 1;
    return { x: x + ((dx + dz * this.side) / l) * 16, z: z + ((dz - dx * this.side) / l) * 16 };
  }
  private nextLap(c: Ctx<GroundDef>, zone: ZoneState): Pt {
    const { me, map, rng } = c, others = [...c.board.ground.blue, ...c.board.ground.red, ...c.board.wrecks];
    let best: Pt = zone, score = -1e9;
    for (let i = 0; i < 12; i++) {
      const a = rng.next() * Math.PI * 2, r = zone.radius * Math.sqrt(rng.range(0.05, 0.6)), p = { x: zone.x + Math.sin(a) * r, z: zone.z + Math.cos(a) * r }, d = flatDist(p, me.pos);
      let s = rng.next() * 8 - Math.max(0, 22 - d) * 2 - Math.abs(map.height(p.x, p.z) - me.pos.y) * 3;
      if (map.height(p.x, p.z) < map.waterLevel + 0.1) s -= 60;
      if (map.queryProps(p.x, p.z, 4.5, []).some((q) => (q.part || q.crushT > 1) && !q.deck && !c.world.destroyed.has(q.id))) s -= 40;
      for (const v of others) if (v !== me) s -= Math.max(0, 14 - flatDist(v.pos, p));
      if (s > score) { score = s; best = p; }
    }
    return best;
  }
}
