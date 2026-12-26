import { randomInt } from 'node:crypto';
import type { MapId } from '../../src/core/types/ids.ts';
import { MAPS } from '../../src/world/maps/list.ts';
import type { Ballot } from '../../src/net/protocol.ts';

const BALLOT = 3;

const shuffle = <T>(a: T[]) => {
  for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j]!, a[i]!]; }
  return a;
};

export class MapVote {
  due = false;
  private readonly fixed: MapId | null;
  private readonly rotation: MapId[];
  private ballot: MapId[] = [];
  private readonly votes = new Map<string, MapId>();
  constructor(fixed: MapId | null, first: MapId) {
    this.fixed = fixed;
    this.rotation = [first];
  }
  get open(): boolean { return this.ballot.length > 0; }

  next(now: MapId) {
    if (this.fixed) return this.fixed;
    const wish = this.favourite();
    this.ballot = [];
    this.votes.clear();
    if (wish) { const i = this.rotation.indexOf(wish); if (i >= 0) this.rotation.splice(i, 1); return wish; }
    if (!this.rotation.length) this.rotation.push(...this.others(now));
    return this.rotation.shift()!;
  }
  call(now: MapId) {
    this.ballot = [...new Set([...this.rotation, ...this.others(now)])].slice(0, BALLOT);
    this.due = true;
  }
  vote(id: string, map: MapId) { if (this.ballot.includes(map)) { this.votes.set(id, map); this.due = true; } }
  forget(id: string) { this.due = this.votes.delete(id) || this.due; }
  paper(id: string): Ballot { return { maps: this.ballot, votes: this.count(), mine: this.votes.get(id) ?? null }; }

  private others(now: MapId) { return shuffle(MAPS.map((m) => m.id).filter((id) => id !== now)); }
  private count() { return this.ballot.map((id) => [...this.votes.values()].filter((x) => x === id).length); }
  private favourite() { const n = this.count(), most = Math.max(0, ...n); return most ? this.ballot[n.indexOf(most)] : undefined; }
}
