import { SHOWN_S } from '../battle/match/fire.ts';
import type { FxRecord } from './protocol.ts';
import type { PredictedShot } from './predict.ts';

const STAMPS = 0x1000000;
const NEWS_S = 0.15, AUTO_S = 1.5;
interface Sent { stamp: number; heardAt: number | null; }

/** What the own weapons did here before the server knew of it. Only its echo of an input tells that its news is from after that. */
export class OwnShots {
  private shots: (PredictedShot & Sent)[] = [];
  private changes: (Sent | null)[] = [];
  private takenAt: number[] = [];

  reset(weapons: number) {
    this.shots = [];
    this.changes = Array<null>(weapons).fill(null);
    this.takenAt = Array<number>(weapons).fill(-Infinity);
  }
  change(weapon: number, stamp: number) { this.changes[weapon] = { stamp, heardAt: null }; }
  add(shot: PredictedShot, stamp: number) {
    this.shots.push({ ...shot, stamp, heardAt: null });
    this.change(shot.weapon, stamp);
  }
  hear(stamp: number, at: number) {
    for (const s of [...this.shots, ...this.changes]) if (s && s.heardAt === null && ((stamp - s.stamp) & (STAMPS - 1)) < STAMPS / 2) s.heardAt = at;
  }
  claim(r: Extract<FxRecord, { k: 'shell' | 'shot' }>, at: number): PredictedShot | null {
    const i = this.shots.findIndex((s) => (r.weapon === null ? s.shell === r.def.id : s.weapon === r.weapon));
    if (i < 0) return null;
    const [known] = this.shots.splice(i, 1);
    this.takenAt[known.weapon] = at;
    return known;
  }
  /** Takes out the shots the server let pass without firing. */
  refused(news: number): PredictedShot[] {
    const over = this.shots.filter((s) => s.heardAt !== null && news > s.heardAt + (s.auto ? AUTO_S : SHOWN_S + NEWS_S));
    if (over.length) this.shots = this.shots.filter((s) => !over.includes(s));
    return over;
  }
  settled(weapon: number, news: number): boolean {
    const c = this.changes[weapon];
    return !c || (c.heardAt !== null && news > c.heardAt + NEWS_S);
  }
  /** Whether a round more than here may still be the one that was fired. */
  spent(weapon: number, news: number): boolean { return news <= this.takenAt[weapon] + NEWS_S || this.shots.some((s) => s.weapon === weapon && !s.auto); }
  waiting(weapon: number, since: number): boolean { return this.shots.some((s) => s.weapon === weapon && !s.auto && s.at < since); }
}
