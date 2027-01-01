export type MouseState = 'free' | 'asking' | 'click' | 'held';

export const typing = (e: Event): boolean => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement;
export const writing = (): boolean => document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement;

const RETRY_MS = 120, PATIENCE_MS = 2200, SETTLE_MS = 60, ESC_MS = 1500;
interface KeyLock { lock(codes: string[]): Promise<void>; unlock(): void; }
const keyboard = () => (navigator as Navigator & { keyboard?: KeyLock }).keyboard;

export class Grip {
  state: MouseState = 'free';
  /** The game is played without the mouse, so nothing waits for it. */
  resting = false;
  onState: ((s: MouseState) => void) | null = null;
  onLost: (() => void) | null = null;
  doubled: (() => boolean) | null = null;
  onLeftFull: (() => void) | null = null;
  private readonly target: HTMLElement;
  private wanted = false;
  private pending = false;
  private since = 0;
  private gotAt = 0;
  private timer = 0;
  private leaving = false;
  private entering: Promise<void> | null = null;
  /** The player switched full screen off, unlike a swipe that only dropped out of it. */
  declined = false;
  private escAt = -Infinity;

  constructor(target: HTMLElement, signal: AbortSignal) {
    this.target = target;
    document.addEventListener('pointerlockchange', () => this.changed(), { signal });
    document.addEventListener('fullscreenchange', () => {
      if (document.fullscreenElement) return;
      keyboard()?.unlock();
      if (!this.leaving) this.onLeftFull?.();
      this.leaving = false;
    }, { signal });
    addEventListener('blur', () => { this.escAt = -Infinity; if (this.locked) document.exitPointerLock(); }, { signal });
    addEventListener('focus', () => this.renew(), { signal });
    addEventListener('pointerdown', () => this.renew(), { signal, capture: true });
    addEventListener('keydown', (e) => {
      if (this.state !== 'click' || e.code === 'Escape') return;
      if (typing(e)) return;
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') { e.preventDefault(); e.stopImmediatePropagation(); }
      this.renew();
    }, { signal, capture: true });
    addEventListener('keydown', (e) => { if (e.code === 'Escape') this.escAt = performance.now(); }, { signal, capture: true });
    addEventListener('keyup', (e) => { if (e.code === 'Escape') { this.escAt = -Infinity; this.renew(); } }, { signal, capture: true });
    signal.addEventListener('abort', () => this.drop());
  }
  get locked(): boolean { return document.pointerLockElement === this.target; }
  get waiting(): boolean { return !this.resting && (this.state === 'asking' || this.state === 'click'); }
  get settled(): boolean { return this.locked && this.state === 'held' && performance.now() - this.gotAt > SETTLE_MS; }

  want() {
    if (this.wanted) { this.renew(); return; }
    this.wanted = true;
    this.since = performance.now();
    this.timer = window.setInterval(() => { if (this.state === 'held' || navigator.userActivation?.isActive !== false) this.ask(); else this.weigh(); }, RETRY_MS);
    this.weigh(true);
    this.ask();
  }
  drop() {
    this.wanted = false;
    clearInterval(this.timer);
    if (this.locked) document.exitPointerLock();
    this.set('free');
  }
  private renew() {
    if (!this.wanted || this.locked) return;
    this.since = performance.now();
    this.ask();
  }
  private ask() {
    if (!this.wanted) return;
    // The lock is gone a moment before its event arrives; asking again in between would hide the loss.
    if (this.state === 'held') { this.changed(); return; }
    if (this.pending || this.locked) return;
    if (!document.hasFocus()) { this.weigh(); return; }
    if (performance.now() - this.escAt < ESC_MS) { this.weigh(true); return; }
    this.pending = true;
    const done = () => { this.pending = false; if (this.locked) this.changed(); else this.weigh(); };
    const request = (raw?: PointerLockOptions): Promise<void> => Promise.resolve(this.target.requestPointerLock(raw) as Promise<void> | undefined);
    request({ unadjustedMovement: true }).catch((e: unknown) => (e instanceof DOMException && e.name === 'NotSupportedError' ? request() : undefined)).then(done, done);
  }
  private weigh(hope = false) {
    if (!this.wanted || this.locked) return;
    const soon = hope || (document.hasFocus() && navigator.userActivation?.isActive !== false && performance.now() - this.since < PATIENCE_MS);
    this.set(soon ? 'asking' : 'click');
  }
  private changed() {
    if (this.locked) {
      if (!this.wanted || !document.hasFocus()) { document.exitPointerLock(); return; }
      if (this.state === 'held') return;
      this.gotAt = performance.now();
      this.set('held');
    } else if (this.wanted && this.state === 'held') {
      this.since = performance.now();
      this.weigh();
      if (!this.doubled?.()) this.onLost?.();
    }
  }
  private set(s: MouseState) { if (s !== this.state) { this.state = s; this.onState?.(s); } }

  get full(): boolean { return document.fullscreenElement !== null; }
  async setFull(on: boolean) {
    if (on === this.full) return;
    this.declined = !on;
    if (!on) { this.leaving = true; await document.exitFullscreen(); return; }
    // A second request for the same tap is refused by the browser.
    await (this.entering ??= this.enter().finally(() => { this.entering = null; }));
  }
  private async enter() {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    // With Ctrl held for the game, W, T and N would otherwise close or open pages.
    await keyboard()?.lock(['Escape', 'KeyW', 'KeyT', 'KeyN']);
  }
}
