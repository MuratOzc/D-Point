import type { GroundDef } from '../../core/types/vehicles.ts';
import { artilleryRadius } from '../match/actions.ts';
import { flatDist, type Ctx } from './context.ts';
import type { Senses, Contact } from './senses.ts';

const WORTH_A_BARRAGE = 2 / 48 ** 2;

export class Calls {
  private commandAt = 0;
  private scoutAt = 0;

  radio(c: Ctx<GroundDef>, site: number) {
    const { board, me, now, world } = c, z = world.zones[site];
    if (world.phase !== 'battle' || now < board.radioAt[me.team] || !c.rng.chance(0.3)) return;
    board.radioAt[me.team] = now + 25 + c.rng.next() * 25;
    c.actions.push({ type: 'radio', msg: `${z.owner === me.team ? 'defend' : 'attack'}${z.id}` as const });
  }
  command(c: Ctx<GroundDef>, senses: Senses, target: Contact | null, scouts: boolean) {
    if (c.now < this.commandAt || c.world.phase !== 'battle') return;
    const { board, me, now, world, rng } = c, k = target;
    this.commandAt = now + 1.5 + rng.next() * 1.5;
    if (scouts && k?.seen && !k.air && now >= this.scoutAt && k.v.spottedUntil < now) { this.scoutAt = now + 9; c.actions.push({ type: 'scout', targetId: k.id }); }
    if (now < board.barrageAt[me.team] || now < (board.calledBy.get(c.playerId) ?? -99) + 65 || !rng.chance(c.skill.craft * 0.5)) return;
    let best = WORTH_A_BARRAGE, goal: { x: number; z: number; r: number } | null = null;
    for (const z of world.zones) {
      const held = [...senses.contacts.values()].filter((e) => !e.air && now - e.seenAt < 8 && e.vel.length() < 4 && flatDist(e.pos, z) < z.radius * 1.4);
      if (held.length < 2) continue;
      for (const { pos } of held) {
        const r = artilleryRadius(me.pos, pos.x, pos.z), worth = held.filter((e) => flatDist(e.pos, pos) < r).length / (r * r);
        if (worth > best && !board.ground[me.team].some((v) => flatDist(v.pos, pos) < r + 86)) { best = worth; goal = { x: pos.x, z: pos.z, r }; }
      }
    }
    if (!goal) return;
    board.barrageAt[me.team] = now + 80 + rng.next() * 50;
    board.calledBy.set(c.playerId, now);
    c.actions.push({ type: 'artillery', x: goal.x + rng.gauss() * goal.r * 0.4, z: goal.z + rng.gauss() * goal.r * 0.4 });
  }
}
