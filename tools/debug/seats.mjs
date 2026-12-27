import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const HOME = join(tmpdir(), 'dpoint-seats'), OLD_MS = 2 * 3600_000, FREE = /^(names|cut|sheet|diff|wait)\b/, PLAIN = ['1600x900', {}];
/** Who calls: the name given, else the conversation the call comes from. */
export const caller = (given, env = process.env) => (given ? given : createHash('sha1').update(env.T3CODE_THREAD_ID ?? env.CLAUDE_CODE_SESSION_ID ?? '').digest('hex').slice(0, 8));

/** One page for several callers: each finds its own battle, screen and quality again when its turn comes. */
export class Seats {
  constructor(stage, port, now = Date.now) {
    this.stage = stage; this.now = now; this.file = join(HOME, `${port}.json`); this.who = null; this.owed = false;
    try { this.all = new Map(Object.entries(JSON.parse(readFileSync(this.file, 'utf8'))).filter(([, s]) => now() - s.at < OLD_MS)); } catch { this.all = new Map(); }
  }
  note() {
    const { past, screenAs: look, scale, card, inLab, net } = this.stage;
    this.all.set(this.who, { past, look, scale, card, inLab, online: !!net, at: this.now() });
    mkdirSync(HOME, { recursive: true });
    writeFileSync(this.file, JSON.stringify(Object.fromEntries(this.all)));
  }
  async sit(who) {
    const { stage } = this, was = this.who, first = was === null;
    if (who === this.who) return;
    const mine = this.all.get(who) ?? { past: [], look: first ? stage.screenAs : PLAIN, scale: undefined, card: 'full', inLab: null };
    this.who = who;
    this.shared = !first;
    if (stage.net) { await stage.net.close(); stage.net = null; }
    if (mine.card !== stage.card) await stage.use(mine.card);
    if (JSON.stringify(mine.look) !== JSON.stringify(stage.screenAs)) await stage.screen(...mine.look);
    stage.scale = mine.scale;
    for (const s of stage.sides) if (!s.lame) { await stage.ask(s, (w, was) => window.debug.sit(w, was), who, was); await stage.ask(s, (l) => window.debug.order(l), `scale ${mine.scale ?? 0}`); }
    Object.assign(stage, { past: mine.past, inLab: mine.inLab });
    if (mine.inLab) stage.labStale = true;
    if (mine.online) { mine.online = false; stage.say('note: your online battle is over: another caller needed the page, or it was closed'); }
    this.owed = mine.past.length > 0;
  }
  /** Makes the caller's battle again before the first order that needs it. */
  async again(line, starts) {
    if (!this.owed || FREE.test(line)) return;
    this.owed = false;
    if (starts || !this.stage.past.length) return;
    const { stage } = this, { past } = stage, t = Date.now();
    try { await stage.again(past); } catch (e) { stage.past = []; throw new Error(`your last battle could not be made again (${e.message.slice(0, 200)}): begin with map or page`); }
    stage.say(`${((Date.now() - t) / 1000).toFixed(1).padStart(5)} s  YOUR BATTLE AGAIN, ${this.shared ? 'another caller used the page' : 'the page was closed'}: ${past.slice(0, 5).map((l) => l.slice(0, 60)).join(' | ')}${past.length > 5 ? ` and ${past.length - 5} more` : ''}`);
  }
}
