import type { GameSession } from '../../battle/session.ts';
import type { SimEvent } from '../../core/types/events.ts';
import { NUKE_KILLS, getDef } from '../../content/index.ts';

type KillEvent = Extract<SimEvent, { t: 'kill' }>;
export const CHAIN_S = 16;
const GAP_S = 0.45, STALE_S = 4, EARN_S = 0.3;

export interface Card { at: number; shownAt: number; level: number; vehicle: string; points: number; toNuke: number; }

export class Praise {
  card: Card | null = null;
  chain = 0;
  private chainAt = -1e9;
  private readonly queue: Card[] = [];
  private latest: Card | null = null;
  private kills = 0;

  reset() {
    this.card = this.latest = null;
    this.chain = this.kills = this.queue.length = 0;
    this.chainAt = -1e9;
  }
  earn(points: number, now: number) {
    if (!this.latest || now - this.latest.at > EARN_S) return false;
    this.latest.points += points;
    return true;
  }
  kill(e: KillEvent, s: GameSession, mine: boolean, now: number) {
    if (!mine || e.cause === 'nuke' || !e.killerDef) return;
    if (now - this.chainAt > CHAIN_S) this.chain = 0;
    this.chain++;
    this.chainAt = now;
    const me = s.world.players.get(s.localPlayerId);
    this.kills = Math.max(this.kills + 1, me?.kills ?? 0);
    const card: Card = { at: now, shownAt: now, level: this.chain, vehicle: getDef(e.victimDef).short, points: 0, toNuke: me && s.world.phase === 'battle' && !me.nukeUsed && this.kills <= NUKE_KILLS ? this.kills : 0 };
    this.queue.push(card);
    this.latest = card;
  }
  tick(now: number): Card | null {
    while (this.queue.length && now - this.queue[0]!.at > STALE_S) this.queue.shift();
    const next = this.queue[0];
    if (!next || (this.card && now - this.card.shownAt < GAP_S)) return null;
    this.queue.shift();
    next.shownAt = now;
    return this.card = next;
  }
}
