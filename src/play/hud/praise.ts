import type { DeathCause } from '../../core/types/state.ts';
import type { GameSession } from '../../battle/session.ts';
import type { HitReport } from '../../core/types/hits.ts';
import type { SimEvent } from '../../core/types/events.ts';
import type { Team, VehicleClass, ZoneId } from '../../core/types/ids.ts';
import { NUKE_KILLS, getDef } from '../../content/index.ts';

type KillEvent = Extract<SimEvent, { t: 'kill' }>;
export const CAUSE: Record<DeathCause, string> = {
  ammo: 'ammunition blew up', crew: 'crew knocked out', fire: 'burned out', overpressure: 'crushed by the blast', crash: 'crashed', breakup: 'broke up in the air', nuke: 'nuclear strike', bailout: 'abandoned', drowned: 'drowned', fuel: 'fuel exploded',
};
export const CHAIN_S = 16;
const GAP_S = 0.45, STALE_S = 4, EARN_S = 0.3, VOLLEY_S = 3;
const FAR_M = { ww2: 1000, modern: 1800 } as const;
const HEFT: Record<VehicleClass, number> = { light: 0, spaa: 1, ifv: 1, td: 2, medium: 2, mbt: 3, heavy: 4, fighter: 0, attacker: 0, helicopter: 0, bomber: 0 };

const LINES = {
  plain: ['Get rekt', 'Deleted', 'Scrap metal', 'Good night', 'Next, please', 'Out of warranty', 'Rest in pieces', 'Uninstalled', 'Sit down', 'Too easy', 'Back to the garage', 'Certified wreck', 'Skill issue', 'Thanks for coming'],
  strike: ['Not today'],
  first: ['First blood'],
  revenge: ['Payback', 'Remember me?', 'Return to sender', 'Now we are even'],
  flak: ['No-fly zone', 'Gravity wins', 'Cleared to crash', 'Get down here', 'Wings are optional'],
  volley: ['Bulk delivery', 'Buy one, get more', 'Carpet cleaned'],
  ram: ['Road rage', 'Right of way', 'No brakes'],
  ghost: ['Last laugh', 'From beyond the grave'],
  far: ['Long-distance call', 'Different postcode', 'Never saw it coming', 'Postage paid'],
  ammo: ['Turret toss', 'Lid off', 'Lift-off', 'Pop goes the turret'],
  giant: ['David 1, Goliath 0', 'Bigger they are'],
  fire: ['Well done', 'Extra crispy', 'Toasted'],
  blast: ['Instant pancake', 'Special delivery'],
  crash: ['Flying lesson over', 'Lawn dart', 'Gravity wins'],
  drown: ['Submarine mode'],
  sled: ['Beaten by plywood', 'Slay ride', 'Blown away'],
  rails: ['Pocket Katyusha', 'Signed for', 'Fins up'],
  plywood: ['Kindling', 'Flat-pack, unpacked', 'Sleigh cancelled'],
} as const;
type Theme = keyof typeof LINES;
const CHAIN: readonly (readonly string[])[] = [
  ['Double kill', 'Two for two'], ['Triple kill', 'Hat trick'], ['Quad kill', 'Four on the floor'], ['High five', 'Full hand'], ['Scrapyard king', 'One-crew army'], ['Send reinforcements', 'They want to go home'], ['Leave some for us', 'Absolute carnage'],
];
const TAKEN = ['Site taken', 'Ours now', 'New management'], CLUTCH = ['Clutch capture', 'Buzzer beater'];

export interface Card {
  kind: 'kill' | 'capture';
  at: number;
  shownAt: number;
  level: number;
  line: string;
  label: string;
  vehicle: string;
  team: Team | null;
  how: string;
  tags: string[];
  points: number;
  toNuke: number;
}

export class Praise {
  card: Card | null = null;
  chain = 0;
  chainAt = -1e9;
  streak = 0;
  private readonly queue: Card[] = [];
  private readonly bags = new Map<string, string[]>();
  private readonly hits = new Map<number, HitReport>();
  private volley = { at: -1e9, weapon: '', n: 0 };
  private latest: Card | null = null;
  private nemesis: string | null = null;
  private bled = false;
  private kills = 0;
  private readonly random: () => number;

  constructor(random: () => number = Math.random) { this.random = random; }

  reset() {
    this.card = this.latest = this.nemesis = null;
    this.chain = this.streak = this.kills = this.queue.length = 0;
    this.chainAt = this.volley.at = -1e9;
    this.bled = false;
    this.hits.clear();
    this.bags.clear();
  }
  left(now: number) { return this.chain ? Math.max(0, 1 - (now - this.chainAt) / CHAIN_S) : 0; }

  hit(r: HitReport, now: number) {
    if (this.hits.size > 40) this.hits.clear();
    this.hits.set(r.victimId, { ...r, time: now });
  }
  earn(points: number, now: number) {
    if (!this.latest || now - this.latest.at > EARN_S) return false;
    this.latest.points += points;
    return true;
  }
  died(killer: string | null) {
    this.nemesis = killer ?? this.nemesis;
    this.streak = 0;
  }
  kill(e: KillEvent, s: GameSession, mine: boolean, strike: boolean, now: number) {
    let total = 0;
    for (const p of s.world.players.values()) total += p.kills;
    const first = !this.bled && total <= 1 && e.killerId !== null;
    this.bled = true;
    if (!mine || e.cause === 'nuke' || !e.killerDef) return;
    if (now - this.chainAt > CHAIN_S) this.chain = 0;
    this.chain++;
    this.chainAt = now;
    this.streak++;
    const me = s.world.players.get(s.localPlayerId);
    this.kills = Math.max(this.kills + 1, me?.kills ?? 0);

    const by = getDef(e.killerDef), foe = getDef(e.victimDef), hit = this.hits.get(e.victimId), fresh = hit && now - hit.time < 1 ? hit : null;
    const air = foe.kind === 'air', type = fresh?.shellType, dropped = by.kind === 'air' && (type === 'BOMB' || type === 'GBU' || type === 'ROCKET'), dist = fresh && !dropped && fresh.outcome === 'kill' ? fresh.distM : 0;
    this.hits.delete(e.victimId);
    this.volley = now - this.volley.at < VOLLEY_S && this.volley.weapon === e.weapon ? { at: now, weapon: e.weapon, n: this.volley.n + 1 } : { at: now, weapon: e.weapon, n: 1 };
    const several = this.volley.n > 1 && (dropped || e.weapon === 'Artillery'), flak = air && by.kind === 'ground', far = by.kind === 'ground' && dist >= FAR_M[by.era];
    const revenge = this.nemesis !== null && e.victimName === this.nemesis, ghost = me?.vehicleId !== e.killerId || s.world.vehicles.get(e.killerId!)?.alive === false;
    const giant = by.kind === 'ground' && !air && HEFT[foe.cls] - HEFT[by.cls] >= 2, ram = e.weapon === 'Ramming' || e.weapon === 'Collision';
    if (revenge) this.nemesis = null;

    const metres = `${Math.round(dist / 10) * 10} m`, tags: string[] = [];
    if (strike) tags.push('Bomber stopped');
    if (first) tags.push('First blood');
    if (revenge) tags.push('Revenge');
    if (several) tags.push(`${this.volley.n} with one drop`);
    if (flak) tags.push('Tank beats plane');
    if (far) tags.push(`Long shot, ${metres}`);
    if (ram) tags.push('Rammed');
    if (ghost) tags.push('After death');
    if (giant) tags.push('Giant slayer');
    if (this.streak >= 3) tags.push(`${this.streak} without a loss`);

    const theme: Theme = strike ? 'strike' : first ? 'first' : revenge ? 'revenge' : by.kind === 'ground' && by.airscrew ? (type === 'ROCKET' ? 'rails' : 'sled') : foe.kind === 'ground' && foe.airscrew ? 'plywood' : flak ? 'flak' : several ? 'volley' : ram ? 'ram' : ghost ? 'ghost' : far ? 'far' : e.cause === 'ammo' && !air ? 'ammo' : giant ? 'giant'
      : e.cause === 'fire' ? 'fire' : e.cause === 'overpressure' ? 'blast' : air && (e.cause === 'crash' || e.cause === 'breakup') ? 'crash' : e.cause === 'drowned' ? 'drown' : 'plain';
    const loud = this.chain > 1 && !strike, plain = theme === 'first' && !loud ? tags.filter((x) => x !== 'First blood') : tags, step = Math.min(this.chain, CHAIN.length + 1) - 2;
    const card: Card = {
      kind: 'kill', at: now, shownAt: now, level: this.chain, line: loud ? this.draw(`x${step}`, CHAIN[step]) : this.draw(theme, LINES[theme]),
      label: strike ? 'Nuclear bomber destroyed' : '', vehicle: '', team: e.victimTeam,
      how: fresh?.outcome === 'kill' ? '' : CAUSE[e.cause].replace(/^./, (x) => x.toUpperCase()), tags: plain.slice(0, 3), points: 0, toNuke: me && s.world.phase === 'battle' && !me.nukeUsed && this.kills <= NUKE_KILLS ? this.kills : 0,
    };
    this.queue.push(card);
    this.latest = card;
  }
  capture(site: ZoneId, label: string, points: number, s: GameSession, now: number): void {
    const w = s.world, me = w.players.get(s.localPlayerId);
    const clutch = w.phase === 'battle' && (w.clock < 60 || (me !== undefined && w.tickets[me.team] < Math.min(90, w.stake * 0.25)));
    const card: Card = {
      kind: 'capture', at: now, shownAt: now, level: 0, line: clutch ? this.draw('clutch', CLUTCH) : this.draw('taken', TAKEN), label: `Site ${site} captured`, vehicle: label, team: me?.team ?? null,
      how: clutch ? `Taken with ${w.clock < 60 ? `${Math.ceil(w.clock)} s` : `${Math.ceil(w.tickets[me!.team])} tickets`} left` : '', tags: [], points, toNuke: 0,
    };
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
  private draw(name: string, lines: readonly string[]) {
    let bag = this.bags.get(name);
    if (!bag) {
      bag = [...lines];
      this.bags.set(name, bag);
      return bag.shift()!;
    }
    if (!bag.length) bag.push(...lines);
    return bag.splice(Math.floor(this.random() * bag.length), 1)[0];
  }
}
