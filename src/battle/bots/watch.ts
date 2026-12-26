import type { GroundDef } from '../../core/types/vehicles.ts';
import { foe } from './board.ts';
import { flatDist, headingTo, type Ctx } from './context.ts';
import type { Senses, Contact } from './senses.ts';

export class Watch {
  threatYaw = 0;
  threatAt = -99;
  private gaze = 0;
  private gazeAt = 0;
  private readonly senses: Senses;
  constructor(senses: Senses) { this.senses = senses; }

  assess(c: Ctx<GroundDef>, target: Contact | null) {
    const { me, now } = c;
    let by: Contact | null = null, best = 0;
    for (const k of this.senses.contacts.values()) {
      if (k.air || now - k.seenAt > 14) continue;
      const s = (k.seen ? 1 : 0.4) + (now - k.shotMeAt < 8 ? 1.4 : 0) + (k === target ? 0.4 : 0) - flatDist(k.pos, me.pos) / 2500;
      if (s > best) { best = s; by = k; }
    }
    if (by) { this.threatYaw = headingTo(me.pos, by.pos); this.threatAt = now; return; }
    const shooter = c.board.fireOn.get(me.id), heard = shooter && now - shooter.t < 6 ? c.board.shots.get(shooter.by) : null;
    if (heard) { this.threatYaw = headingTo(me.pos, heard); this.threatAt = now; }
  }
  outlook(c: Ctx<GroundDef>, site: number) {
    const { me, now } = c, z = c.world.zones[site] ?? { x: 0, z: 0 };
    if (now - this.threatAt < 12) return this.threatYaw;
    let near = 700, to = flatDist(me.pos, z) < 90 ? headingTo(me.pos, c.map.spawns[foe(me.team)].ground[1] ?? { x: 0, z: 0 }) : headingTo(me.pos, z);
    for (const k of this.senses.contacts.values()) if (!k.air && now - k.seenAt < 25 && flatDist(k.pos, me.pos) < near) { near = flatDist(k.pos, me.pos); to = headingTo(me.pos, k.pos); }
    return to;
  }
  lookAround(c: Ctx<GroundDef>, site: number, preyId: number) {
    const { me, now, input } = c;
    if (now >= this.gazeAt) {
      this.gazeAt = now + 2 + c.rng.next() * 2.5;
      const z = c.world.zones[site] ?? { x: 0, z: 0 };
      let base = headingTo(me.pos, z);
      if (flatDist(me.pos, z) < 90) base = headingTo(me.pos, c.map.spawns[foe(me.team)].ground[c.rng.int(3)] ?? { x: 0, z: 0 });
      if (now - this.threatAt < 12) base = this.threatYaw;
      else {
        let near = 700;
        for (const k of this.senses.contacts.values()) if (!k.air && now - k.seenAt < 25 && flatDist(k.pos, me.pos) < near) { near = flatDist(k.pos, me.pos); base = headingTo(me.pos, k.pos); }
      }
      const prey = this.senses.contacts.get(preyId);
      this.gaze = prey ? headingTo(me.pos, prey.pos) + c.rng.range(-0.06, 0.06) : base + c.rng.range(-0.55, 0.55);
    }
    const pitch = c.def.cls === 'spaa' ? 0.12 : 0;
    input.aim.set(Math.sin(this.gaze) * Math.cos(pitch), Math.sin(pitch), Math.cos(this.gaze) * Math.cos(pitch));
    input.zeroM = 0;
  }
  pressed(c: Ctx, target: Contact | null) { return c.now - this.threatAt < 6 && !!target?.seen && !target.air; }
  crippled(c: Ctx<GroundDef>) { return c.me.repair.kind !== 'none' && c.now - this.threatAt < 8; }
}
