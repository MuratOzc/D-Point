import type { SimEvent } from '../../core/types/events.ts';
import { emit, type Blame, type Core, type VehRt } from './core.ts';

export const HIT_AGAIN_S = 3, BOT_REPORT_S = 8;
const tenth = (v: number) => Math.round(v * 10) / 10;

/** Must not carry anything the enemy does after this moment. */
export function markFoe(c: Core, rt: VehRt, why: Extract<SimEvent, { t: 'mark' }>['why'], by: Pick<Blame, 'playerId' | 'team'>): void {
  const { v } = rt, now = c.world.time;
  if (v.team === by.team || (why === 'hit' && now < rt.markAgainAt)) return;
  if (why === 'hit') rt.markAgainAt = now + HIT_AGAIN_S;
  emit(c, { t: 'mark', why, foe: v.id, def: v.defId, pos: [tenth(v.pos.x), tenth(v.pos.y), tenth(v.pos.z)], team: by.team, by: by.playerId });
}
