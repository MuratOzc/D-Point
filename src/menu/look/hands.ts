import type { MenuStep, PadMenu, Way } from '../../play/input/pad/Pad.ts';
import { store } from '../../play/store.ts';
import { uiSound } from '../parts.tsx';
import { Frame } from './frame.ts';
import { ahead, type Dir } from './steps.ts';

/** What a screen does with the hands. All of it is optional; see `Screen`. */
export interface Hands {
  board?: () => void;
  back?: () => void;
  first?: string;
  live?: boolean;
  /** Hears the `data-k` of what the hand moves onto. */
  at?: (k: string) => void;
  steps?: boolean;
  calm?: number;
  bump?: (by: 1 | -1) => void;
  trig?: (by: 1 | -1, round?: boolean) => void;
  y?: () => void;
  key?: (code: string, down: boolean, e?: KeyboardEvent) => boolean | void;
  pad?: (step: MenuStep) => boolean | void;
  stick?: (x: number, y: number, closer: number) => void;
  lstick?: (x: number, y: number) => boolean;
  drag?: (dx: number, dy: number, e: PointerEvent) => void;
  drop?: () => void;
  point?: (e: PointerEvent) => void;
  tap?: (e: MouseEvent) => void;
  wheel?: (dy: number) => void;
}
export interface Place { name: string; over: boolean; el: HTMLElement; does: Hands; }
export interface Acts { lr?: (by: 1 | -1) => void; slide?: (f: number) => void; }

const CALM_MS = 280, SCROLL_PX = 1500;
const DIRS: Record<string, Dir> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }, WAYS: Record<Way, Dir> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const REACH = '[data-f]:not([data-off]):not(:disabled)';
const of = (e: Event, q: string) => (e.target as Element | null)?.closest?.<HTMLElement>(q) ?? null;
const writes = (e: Event) => (e.target as Element | null)?.matches?.('input:not([type=range]), textarea') ?? false;

class HandsOn implements PadMenu {
  readonly acts = new WeakMap<Element, Acts>();
  /** Set while a key is being chosen: nothing here may answer it. */
  asleep = false;
  dir: 1 | -1 | 0 = 0;
  mouse = false;
  focus: HTMLElement | null = null;
  private readonly places: Place[] = [];
  private readonly left = new Map<string, string>();
  private readonly frame = new Frame(this);
  private readonly held = new Map<number, { x: number; y: number; slide: HTMLElement | null }>();
  private calmTill = 0;
  private listening = false;

  get now(): Place | undefined { return this.places.findLast((p) => p.over) ?? this.places.at(-1); }
  get open(): boolean { return this.places.length > 0; }

  enter(p: Place): () => void {
    this.listen();
    if (this.places.length || this.dir) this.calmTill = performance.now() + (p.does.calm ?? CALM_MS);
    this.places.push(p);
    document.documentElement.classList.add('look');
    const k = this.dir < 0 && this.left.get(p.name);
    this.put((k && p.el.querySelector<HTMLElement>(`[data-k="${CSS.escape(k)}"]:not([data-off])`)) || null, true);
    this.refocus();
    this.frame.start();
    return () => {
      const at = this.places.indexOf(p);
      if (this.focus?.dataset.k && p.el.contains(this.focus)) this.left.set(p.name, this.focus.dataset.k);
      this.places.splice(at, 1);
      if (this.places.length) this.refocus(); else queueMicrotask(() => { if (!this.open) document.documentElement.classList.remove('look'); });
    };
  }

  put(n: HTMLElement | null, quiet = false): void {
    if (this.focus !== n) { this.focus?.removeAttribute('data-fo'); this.focus = n; this.now?.does.at?.(n?.dataset.k ?? ''); }
    n?.setAttribute('data-fo', '');
    if (n && !quiet) n.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }
  /** Puts the hand on what carries this name, as `data-k`. */
  putOn(k: string): void { const n = this.now?.el.querySelector<HTMLElement>(`[data-k="${CSS.escape(k)}"]`); if (n) this.put(n); }
  refocus(): void {
    const p = this.now, f = this.focus;
    if (!p) { this.put(null); return; }
    if (f?.isConnected && p.el.contains(f) && f.matches(REACH)) { this.put(f, true); return; }
    const k = f?.dataset.k, find = (q: string) => p.el.querySelector<HTMLElement>(q);
    this.put((k && find(`[data-k="${CSS.escape(k)}"]${REACH}`)) || (p.does.first && find(p.does.first)) || find(`.on${REACH}`) || find(`[data-board]${REACH}`) || find(REACH), true);
  }

  board(): boolean {
    const p = this.now, go = p?.does.board, n = p?.el.querySelector<HTMLElement>('[data-board]:not([data-press])');
    if (!go || n?.hasAttribute('data-off')) return false;
    if (n) this.flash(n);
    uiSound('click');
    this.dir = 1;
    go();
    return true;
  }
  back(): boolean {
    const go = this.now?.does.back;
    if (!go) return false;
    uiSound('back');
    this.dir = -1;
    go();
    return true;
  }
  flash(n: HTMLElement): void { n.animate([{ transform: 'translateY(.2rem)', filter: 'brightness(1.35)' }, { transform: 'none', filter: 'none' }], { duration: 160, easing: 'ease-out' }); }
  private press(): boolean {
    const n = this.focus;
    if (!n || (n.hasAttribute('data-board') && !n.hasAttribute('data-press'))) return this.board();
    if (n.classList.contains('on') && !n.hasAttribute('data-press')) return this.now?.does.live !== false && this.board();
    if (n.hasAttribute('data-press')) this.flash(n);
    n.click();
    return true;
  }
  private step(d: Dir): void {
    const p = this.now!, all = [...p.el.querySelectorAll<HTMLElement>(REACH)].filter((n) => n.checkVisibility({ visibilityProperty: true }));
    if (!this.focus || !all.includes(this.focus)) { this.put(null); this.refocus(); return; }
    const lr = d[0] && this.acts.get(this.focus)?.lr;
    if (lr) { lr(d[0] as 1 | -1); uiSound('tick'); return; }
    const to = ahead(this.focus, all, d);
    if (!to) return;
    this.put(to);
    if (to.matches('[data-press], [data-board], [data-live="0"], .on, [data-lr]')) uiSound('hover'); else to.click();
  }
  private early(): boolean { return performance.now() < this.calmTill; }

  pad(s: MenuStep, again: boolean): void {
    const does = this.now?.does;
    if (!does) return;
    this.mouse = false;
    if ((s === 'press' || s === 'x') && (again || this.early())) return;
    if (does.pad?.(s)) return;
    if (s in WAYS) { if (does.steps !== false) this.step(WAYS[s as Way]); }
    else if (s === 'press') this.press();
    else if (s === 'back') this.back();
    else if (s === 'x') { if (!this.board()) this.press(); }
    else if (s === 'y') does.y?.();
    else if (s === 'before' || s === 'after') does.bump?.(s === 'after' ? 1 : -1);
    else if (s === 'lt' || s === 'rt') does.trig?.(s === 'rt' ? 1 : -1);
    else does.key?.(s === 'menu' ? 'PadMenu' : 'PadView', true);
  }
  turn(x: number, y: number, closer: number): void {
    const p = this.now;
    if (!p) return;
    if (p.does.stick) { p.does.stick(x, y, closer); return; }
    [...p.el.querySelectorAll('.scroll')].find((e) => e.scrollHeight > e.clientHeight + 2)?.scrollBy(0, y * SCROLL_PX);
  }
  aim(x: number, y: number): boolean { return this.now?.does.lstick?.(x, y) ?? false; }

  private key(e: KeyboardEvent): boolean {
    const { does } = this.now!, enter = /^(Numpad)?Enter$/.test(e.code), hover = this.mouse && this.focus?.matches('.backward');
    this.mouse = false;
    if ((enter || e.code === 'Space') && (e.repeat || this.early())) return true;
    if (does.key?.(e.code, true, e)) return true;
    const d = DIRS[e.code];
    if (d) { if (does.steps === false) return false; this.step(d); return true; }
    if (e.repeat) return e.code === 'Tab';
    if (enter) return (hover && this.board()) || (this.focus?.hasAttribute('data-press') || does.live === false ? this.press() : this.board() || this.press());
    if (e.code === 'Space') return this.press();
    if (e.code === 'Escape') return this.back();
    if ((e.code === 'KeyQ' || e.code === 'KeyE') && does.bump) { does.bump(e.code === 'KeyE' ? 1 : -1); return true; }
    if (e.code === 'Tab' && does.trig) { does.trig(e.shiftKey ? -1 : 1, true); return true; }
    return e.code === 'Tab' && does.steps !== false;
  }
  private slide(e: PointerEvent, n: HTMLElement): void { const r = n.getBoundingClientRect(); this.acts.get(n)?.slide?.(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))); }

  private listen(): void {
    if (this.listening) return;
    this.listening = true;
    const root = document.documentElement, on = <T extends Event>(type: string, f: (e: T, p: Place) => void) => addEventListener(type, (e) => { const p = this.now; if (p && !this.asleep) f(e as T, p); }, { capture: true, passive: false });
    on<KeyboardEvent>('keydown', (e) => { if (writes(e) || e.ctrlKey || e.metaKey || /^F\d/.test(e.key) || !this.key(e)) return; e.preventDefault(); e.stopImmediatePropagation(); });
    on<KeyboardEvent>('keyup', (e, p) => { if (!writes(e)) p.does.key?.(e.code, false, e); });
    on<PointerEvent>('pointermove', (e, p) => {
      const h = this.held.get(e.pointerId);
      if (h?.slide) { this.slide(e, h.slide); return; }
      if (h) { root.classList.add('grab'); p.does.drag?.(e.clientX - h.x, e.clientY - h.y, e); h.x = e.clientX; h.y = e.clientY; return; }
      if (e.pointerType === 'touch' || (store.get().pad && Math.abs(e.movementX) + Math.abs(e.movementY) < 1)) return;
      this.mouse = true;
      p.does.point?.(e);
      const n = of(e, REACH);
      if (n && n !== this.focus && p.el.contains(n)) this.put(n, true);
    });
    on<PointerEvent>('pointerdown', (e, p) => {
      this.mouse = e.pointerType !== 'touch';
      const slide = of(e, '[data-slide]');
      if (slide && p.el.contains(slide)) {
        const row = of(e, REACH);
        if (row) this.put(row, true);
        this.held.set(e.pointerId, { x: 0, y: 0, slide });
        this.slide(e, slide);
        e.preventDefault();
        return;
      }
      if (p.does.drag && !of(e, '[data-f], button, input, .scroll, [data-nodrag]')) this.held.set(e.pointerId, { x: e.clientX, y: e.clientY, slide: null });
    });
    for (const t of ['pointerup', 'pointercancel']) on<PointerEvent>(t, (e, p) => { const h = this.held.get(e.pointerId); if (!this.held.delete(e.pointerId)) return; if (!h!.slide) p.does.drop?.(); if (!this.held.size) root.classList.remove('grab'); });
    on<MouseEvent>('click', (e, p) => {
      if (e.isTrusted && p.el.contains(e.target as Node) && this.early()) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      const n = of(e, REACH);
      if (n && p.el.contains(n)) this.put(n, true); else if (!of(e, 'button, input, [data-nodrag]')) p.does.tap?.(e);
    });
    addEventListener('wheel', (e) => { if (!of(e, '.scroll')) this.now?.does.wheel?.(e.deltaY); }, { passive: true });
  }
}
export const hands = new HandsOn();
