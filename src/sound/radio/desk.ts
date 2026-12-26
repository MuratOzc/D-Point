import { LINES, type LineId, type Part, type VoiceId } from './lines.ts';

export type RadioMode = 'all' | 'team' | 'off';
export interface Speaker {
  part: Part;
  voice: VoiceId;
  far: number;
  weight?: number;
  sent?: 'self' | 'mate';
}
export interface Said { line: LineId; speaker: Speaker; version: number; }
interface Wish { line: LineId; speaker: Speaker; rank: number; until: number; }

const REST: readonly (readonly [rank: number, s: number])[] = [[85, 0.4], [74, 1.5], [60, 4], [54, 7], [44, 12], [0, 20]];
const CUT_IN = 88, CUT_OFF = 60, SAME_SPEAKER_S = 5;
const SENT = { self: { rank: 99, gap: 0 }, mate: { rank: 76, gap: 3 } };

export class Desk {
  private wish: Wish | null = null;
  private saying: { rank: number; until: number } | null = null;
  private quietSince = -99;
  private readonly heard = new Map<string, number>();
  private readonly spoke = new Map<string, number>();
  private readonly last = new Map<LineId, number>();
  private readonly versions: (line: LineId, speaker: Speaker) => readonly number[];
  private readonly random: () => number;

  constructor(versions: (line: LineId, speaker: Speaker) => readonly number[], random: () => number = Math.random) {
    this.versions = versions;
    this.random = random;
  }

  ask(line: LineId, speaker: Speaker, now: number) {
    const rule = LINES[line], topic = rule.topic ?? line, sent = speaker.sent && SENT[speaker.sent], rank = sent?.rank ?? rule.rank + (speaker.weight ?? 0);
    if (now - (this.heard.get(topic) ?? -999) < (sent?.gap ?? rule.gap) || !this.versions(line, speaker).length) return false;
    if (speaker.part === 'mate' && !sent && now - (this.spoke.get(speaker.voice) ?? -999) < SAME_SPEAKER_S) return false;
    const w = this.wish;
    if (w && w.until >= now && w.rank > rank) return false;
    if (now + rule.life < this.free(rank, speaker)) return false;
    this.wish = { line, speaker, rank, until: now + rule.life };
    return true;
  }
  private free(rank: number, speaker: Speaker) {
    const s = this.saying;
    if (speaker.sent === 'self') return 0;
    if (s && rank >= CUT_IN && s.rank <= CUT_OFF) return 0;
    return (s ? s.until : this.quietSince) + REST.find(([r]) => rank >= r)![1];
  }
  next(now: number): Said | null {
    if (this.saying && now >= this.saying.until) { this.quietSince = this.saying.until; this.saying = null; }
    const w = this.wish;
    if (!w) return null;
    if (now > w.until) { this.wish = null; return null; }
    if (now < this.free(w.rank, w.speaker)) return null;
    this.wish = null;
    const all = this.versions(w.line, w.speaker), before = this.last.get(w.line), pick = all.length > 1 ? all.filter((v) => v !== before) : all;
    if (!pick.length) return null;
    const version = pick[Math.min(pick.length - 1, Math.floor(this.random() * pick.length))];
    this.last.set(w.line, version);
    this.heard.set(LINES[w.line].topic ?? w.line, now);
    if (w.speaker.part === 'mate') this.spoke.set(w.speaker.voice, now);
    this.saying = { rank: w.rank, until: now + 3 };
    return { line: w.line, speaker: w.speaker, version };
  }
  started(until: number) { if (this.saying) this.saying.until = until; }
  hush(now: number) {
    this.wish = null;
    if (this.saying) { this.quietSince = now; this.saying = null; }
  }
  delay(sec: number) {
    this.quietSince += sec;
    if (this.wish) this.wish.until += sec;
    for (const m of [this.heard, this.spoke]) for (const [k, t] of m) m.set(k, t + sec);
  }
  reset() {
    this.wish = this.saying = null;
    this.quietSince = -99;
    this.heard.clear();
    this.spoke.clear();
  }
}
