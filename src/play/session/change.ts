import { ownOf, qualityOf, TIERS, type Graphics, type Quality } from '../../view/gpu/quality.ts';
import type { Input } from '../input/Input.ts';
import type { Picture } from '../stage/picture.ts';
import { store } from '../store.ts';
import type { Battle } from './battle.ts';

type Part = (f: number) => void;
type Live = () => boolean;
export interface Site {
  prepare(q: Quality, live: Live, part: Part): Promise<void>;
  drop(): void;
  build(live: Live, part: Part, seen: () => void): Promise<void>;
  leave(): void;
}
export interface ChangeParts { battle: Pick<Battle, 'session'>; picture: Pick<Picture, 'stale' | 'wanted' | 'built' | 'adopt' | 'lost'>; input: Pick<Input, 'release'>; site: Site; }

interface Early { q: Quality; f: number; tell: Part; run: Promise<void>; }

const AHEAD = 0.35, CHOSEN_MS = 400, UNDONE = 'These graphics did not work here. You have the former ones back.';
const weight = (g: Graphics): number => { const q = qualityOf(g); return q.phone ? -1 : TIERS.indexOf(q.tier); };
const painted = (): Promise<unknown> => (typeof document === 'undefined' || document.hidden ? Promise.resolve() : Promise.race([new Promise((r) => { requestAnimationFrame(() => setTimeout(r)); }), new Promise((r) => { setTimeout(r, 200); })]));

export class Change {
  private running: Promise<void> | null = null;
  private turn = 0;
  private anyway = false;
  private closed = false;
  private former: Graphics | null = null;
  private undone = false;
  private early: Early | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly parts: ChangeParts;

  constructor(parts: ChangeParts) { this.parts = parts; }

  ask(anyway = false): Promise<void> {
    this.anyway ||= anyway;
    if (this.closed) return Promise.resolve();
    if (this.running) return this.running;
    const run = this.work().finally(() => { if (this.running === run) this.running = null; });
    return this.running = run;
  }
  /** Prepares what is chosen while the settings are still open, so that `ask` has less left to do. */
  ahead(): void {
    const { picture } = this.parts;
    clearTimeout(this.timer);
    if (this.running) return;
    if (this.early?.q !== picture.wanted) this.early = null;
    this.timer = setTimeout(() => { if (!this.closed && !this.running && !picture.lost && picture.stale) this.prepare(picture.wanted); }, CHOSEN_MS);
  }
  private prepare(q: Quality): Early {
    if (this.early?.q === q) return this.early;
    const { turn } = this, own: Early = this.early = { q, f: 0, tell: () => {}, run: Promise.resolve() };
    own.run = this.parts.site.prepare(q, () => turn === this.turn && this.early === own, (f) => { own.f = f; own.tell(f); });
    own.run.catch(() => { if (this.early === own) this.early = null; });
    return own;
  }
  stop(): void {
    this.closed = false;
    this.cut();
  }
  shut(): void {
    const { former } = this;
    this.closed = true;
    this.cut();
    if (!former || weight(former) > weight(store.get().settings.graphics)) return;
    this.restore(former);
    this.undone = true;
  }
  open(): Promise<void> {
    this.closed = false;
    return this.anyway || this.parts.picture.stale ? this.ask() : Promise.resolve();
  }
  takeUndone(): string | null {
    const { undone } = this;
    this.undone = false;
    return undone ? UNDONE : null;
  }
  private cut() {
    this.turn++;
    this.anyway = false;
    clearTimeout(this.timer);
    this.running = this.former = this.early = null;
    if (store.get().changing) store.set({ changing: null });
  }
  private restore(to: Graphics) {
    const { settings } = store.get();
    store.set({ settings: { ...settings, graphics: { ...to, ...ownOf(settings.graphics) } } });
  }

  private async work() {
    while (this.anyway || this.parts.picture.stale) {
      const { turn } = this;
      this.anyway = false;
      await this.once(() => turn === this.turn);
      if (turn !== this.turn) return;
      store.set({ changing: null });
      if (this.parts.picture.lost) return;
    }
  }
  private async once(live: Live) {
    const { battle, picture, input, site } = this.parts, { session } = battle, solo = session?.mode === 'solo', { built } = picture;
    const sign = (f: number, held = false) => {
      const was = store.get().changing, share = Math.round(f * 100) / 100;
      if (live() && (was?.f !== share || was.held !== held)) store.set({ changing: { f: share, held } });
    };
    const rest = (seen = false) => site.build(live, (f) => sign(AHEAD + (1 - AHEAD) * f, solo || !seen), () => { seen = true; });
    let bare = false;
    try {
      sign(0);
      await painted();
      if (!live()) return;
      const early = this.prepare(picture.wanted);
      early.tell = (f) => sign(AHEAD * f);
      early.tell(early.f);
      await early.run;
      if (this.early === early) this.early = null;
      if (!live()) return;
      if (!session) { picture.adopt(); return; }
      input.release();
      sign(AHEAD, true);
      await painted();
      if (!live()) return;
      bare = true;
      this.former = built;
      site.drop();
      picture.adopt();
      await rest();
      if (live()) this.former = null;
    } catch (e) {
      if (!live() || picture.lost) return;
      this.former = null;
      console.warn('the graphics could not be changed', e);
      this.restore(built);
      store.set({ toast: UNDONE });
      picture.adopt();
      if (!bare) return;
      try { site.drop(); await rest(); } catch (again) {
        if (!live() || picture.lost) return;
        console.warn('the former graphics failed too', again);
        site.leave();
        store.set({ toast: 'The graphics card gave up. Load the page again before the next battle.' });
      }
    }
  }
}
