import type { SimEvent } from '../../core/types/events.ts';
import type { WorldState } from '../../core/types/state.ts';
import { Desk, type RadioMode, type Speaker } from './desk.ts';
import { PACKS, type PackId } from './clips.ts';
import type { LineId } from './lines.ts';
import { RadioSet, type Transmission } from './set.ts';
import { Watch } from './watch.ts';
import { asset } from '../../core/files.ts';

export type { RadioMode, Speaker } from './desk.ts';
export type { LineId } from './lines.ts';

const LOOK_S = 1, PARALLEL = 3;
const NONE: readonly number[] = [];

export class Radio {
  private readonly ctx: BaseAudioContext;
  private readonly set: RadioSet;
  private readonly desk = new Desk((line, s) => this.versions(line, s));
  private readonly watch = new Watch((line, s, now) => this.desk.ask(line, s, now));
  private readonly packs = new Map<PackId, ArrayBuffer | null>();
  private loading = 0;
  private lookAt = 0;
  private on: Transmission | null = null;
  private turn = 0;
  private closed = false;

  constructor(ctx: BaseAudioContext, out: AudioNode) {
    this.ctx = ctx;
    this.set = new RadioSet(ctx, out);
  }

  get speaking(): boolean { return this.on !== null && this.ctx.currentTime < this.on.until; }
  setMode(mode: RadioMode) {
    if (mode === this.watch.mode) return;
    this.watch.mode = mode;
    if (mode === 'off') this.cut();
  }
  onEvent(e: SimEvent, world: WorldState, me: string | null) {
    const taken = this.watch.onEvent(e, world, me, this.ctx.currentTime);
    if (e.t === 'nuke' && (e.stage === 'released' || e.stage === 'detonated')) this.cut();
    return taken;
  }
  say(line: LineId, speaker: Speaker) { return this.watch.mode !== 'off' && this.desk.ask(line, speaker, this.ctx.currentTime); }
  update(world: WorldState, me: string | null) {
    const now = this.ctx.currentTime;
    if (this.watch.mode === 'off') return;
    if (now >= this.lookAt) { this.lookAt = now + LOOK_S; if (me !== null && world.players.has(me)) this.fetch(); }
    this.watch.update(world, me, now);
    const next = this.desk.next(now);
    if (next) void this.speak(next.line, next.speaker, next.version);
  }

  private async speak(line: LineId, s: Speaker, version: number): Promise<void> {
    const id: PackId = `${s.part}-${s.voice}`, [from, to] = PACKS[id]!.lines[line]![version], turn = ++this.turn;
    this.on?.stop();
    this.on = null;
    const clip = await this.ctx.decodeAudioData(this.packs.get(id)!.slice(from, to));
    if (turn !== this.turn || this.closed) return;
    this.on = this.set.speak(clip, s.far);
    this.desk.started(this.on.until);
  }
  private cut() {
    this.turn++;
    this.on?.stop();
    this.on = null;
    this.desk.hush(this.ctx.currentTime);
  }
  private versions(line: LineId, s: Speaker): readonly number[] {
    const id: PackId = `${s.part}-${s.voice}`;
    return this.packs.get(id) ? (PACKS[id]!.lines[line] ?? []).map((_, i) => i) : NONE;
  }

  private fetch() {
    for (const id of Object.keys(PACKS) as PackId[]) {
      if (this.packs.has(id) || (this.watch.mode !== 'all' && id.startsWith('crew'))) continue;
      if (this.loading >= PARALLEL) return;
      this.loading++;
      this.packs.set(id, null);
      void this.get(id, PACKS[id]!.file).finally(() => { this.loading--; });
    }
  }
  private async get(id: PackId, file: string) {
    try {
      const r = await fetch(asset(`audio/voice/${file}`));
      if (!r.ok) throw new Error(`${r.status}`);
      this.packs.set(id, await r.arrayBuffer());
    } catch (err) {
      if (!this.closed) console.warn(`voice ${file} unavailable`, err);
    }
  }

  pause() { this.cut(); }
  delay(sec: number) {
    this.desk.delay(sec);
    this.watch.delay(sec);
  }
  reset() {
    this.cut();
    this.desk.reset();
    this.watch.reset();
    this.lookAt = 0;
  }
  dispose() {
    this.closed = true;
    this.on?.stop();
    this.packs.clear();
  }
}
