import { handheld } from '../../core/handheld.ts';
import { preset, qualityOf } from '../../view/gpu/quality.ts';
import { store, type Screen } from '../store.ts';

const KEY = 'hulldown.running', RUNS = new Set<Screen>(['loading', 'deploy', 'battle', 'results']);

/** A mark that stays only when the page ends without a word, as when a phone runs out of memory. */
export class Mark {
  private set = false;
  private broken = false;
  private readonly keep: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  constructor(keep: Mark['keep']) { this.keep = keep; }
  take(): boolean {
    try { const had = this.keep.getItem(KEY) !== null; this.keep.removeItem(KEY); return had; } catch { return false; }
  }
  put(on: boolean) {
    if (on === this.set || this.broken) return;
    this.set = on;
    try { if (on) this.keep.setItem(KEY, '1'); else this.keep.removeItem(KEY); } catch { }
  }
  /** The graphics card gave up; the player will most likely reload. */
  fail() { if (this.set) this.broken = true; }
  heal() { this.broken = false; }
}

export function watchForClosing(canvas: HTMLCanvasElement): void {
  if (!handheld()) return;
  const mark = new Mark(localStorage), { settings } = store.get(), { graphics } = settings;
  if (mark.take() && !qualityOf(graphics).phone && graphics.preset !== 'auto') store.set({
    settings: { ...settings, graphics: { ...preset('phone', true), brightness: graphics.brightness, cap: graphics.cap } },
    toast: 'The last battle was cut off, probably for lack of memory. The graphics are back to Phone.',
  });
  const weigh = () => { const s = store.get(); mark.put(RUNS.has(s.screen) && !document.hidden && !qualityOf(s.settings.graphics).phone); };
  store.subscribe(weigh);
  document.addEventListener('visibilitychange', weigh);
  addEventListener('pagehide', () => mark.put(false));
  addEventListener('pageshow', weigh);
  canvas.addEventListener('webglcontextlost', () => { if (!document.hidden) mark.fail(); });
  canvas.addEventListener('webglcontextrestored', () => { mark.heal(); weigh(); });
}
