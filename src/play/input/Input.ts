import { Grip, typing } from './Grip.ts';
import { ACTIONS, codeOf, graspOf, hits, isHeld, tiltOf, type ActionId } from './keys.ts';

const HELD_BIT: Record<string, number> = { Mouse0: 1, Mouse1: 4, Mouse2: 2, Mouse3: 8, Mouse4: 16 };
const CLICK_MS = 120;
const OURS = new Set(['Tab', 'Space', 'AltLeft', 'AltRight', 'F10', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown']);
const BROWSER = new Set(['F5', 'F11', 'F12']);

export class Input {
  readonly held = new Set<string>();
  readonly tilts = new Map<string, number>();
  realm: 'ground' | 'air' = 'ground';
  dx = 0;
  dy = 0;
  readonly grip: Grip;
  onPress: ((code: string, again: boolean) => void) | null = null;
  onRelease: (() => void) | null = null;
  touched = performance.now();
  private readonly switched = new Set<ActionId>();
  private readonly clicked = new Map<string, number>();
  private readonly off = new AbortController();

  constructor(target: HTMLElement) {
    const o = { signal: this.off.signal };
    this.grip = new Grip(target, this.off.signal);
    const touch = () => { this.touched = performance.now(); };
    for (const t of ['keydown', 'mousedown', 'mousemove', 'wheel']) addEventListener(t, touch, { ...o, capture: true, passive: true });
    addEventListener('keydown', (e) => {
      if (typing(e)) return;
      if (OURS.has(e.code) || (this.grip.locked && !BROWSER.has(e.code))) e.preventDefault();
      if (!e.repeat) this.held.add(e.code);
      this.onPress?.(e.code, e.repeat);
    }, o);
    addEventListener('keyup', (e) => {
      if (e.code.startsWith('Alt')) e.preventDefault();
      if (e.code.startsWith('Meta')) this.release(); else this.held.delete(e.code);
    }, o);
    addEventListener('blur', () => this.release(), o);
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.release(); }, o);
    addEventListener('mousemove', (e) => {
      for (const b in HELD_BIT) if (this.held.has(b) && !(e.buttons & HELD_BIT[b]!)) this.held.delete(b);
      // Windows keeps the Alt of Alt+Tab to itself, so its release may never come.
      if (!e.altKey && !e.getModifierState('AltGraph')) { this.held.delete('AltLeft'); this.held.delete('AltRight'); }
      if (this.grip.settled) { this.dx += e.movementX; this.dy += e.movementY; }
    }, o);
    addEventListener('mousedown', (e) => {
      if (e.button) e.preventDefault();
      if (this.grip.settled) { this.held.add(codeOf(e)); this.onPress?.(codeOf(e), false); }
    }, o);
    addEventListener('mouseup', (e) => { if (e.button > 2) e.preventDefault(); this.held.delete(codeOf(e)); }, o);
    addEventListener('contextmenu', (e) => e.preventDefault(), o);
    addEventListener('wheel', (e) => {
      if (!this.grip.locked || !e.deltaY) return;
      this.held.add(codeOf(e));
      this.clicked.set(codeOf(e), performance.now());
      this.onPress?.(codeOf(e), false);
    }, { ...o, passive: true });
    document.addEventListener('pointerlockchange', () => { if (!this.grip.locked) this.release(); }, o);
  }

  on(id: ActionId) { return graspOf(id) === 'toggle' ? this.switched.has(id) : this.down(id); }
  down(id: ActionId, steady = false) {
    if (!steady || !this.clicked.size) return isHeld(this.held, id, this.realm);
    const raw = new Set<string>();
    for (const c of this.held) if (!this.clicked.has(c)) raw.add(c);
    return isHeld(raw, id, this.realm);
  }
  axis(pos: ActionId, neg: ActionId, steady = false) { return this.push(pos, steady) - this.push(neg, steady); }
  private push(id: ActionId, steady = false) { return (this.tilts.size && tiltOf(this.tilts, id, this.realm)) || (this.down(id, steady) ? 1 : 0); }
  flip(code: string) {
    for (const { id } of ACTIONS) if (graspOf(id) === 'toggle' && hits(code, id, this.realm)) { if (this.switched.has(id)) this.switched.delete(id); else this.switched.add(id); }
  }
  release() { this.held.clear(); this.tilts.clear(); this.clicked.clear(); this.switched.clear(); this.dx = this.dy = 0; this.onRelease?.(); }
  consume() {
    const r = { dx: this.dx, dy: this.dy }, now = performance.now();
    this.dx = this.dy = 0;
    for (const [code, at] of this.clicked) if (now - at > CLICK_MS) { this.held.delete(code); this.clicked.delete(code); }
    return r;
  }
  dispose() { this.off.abort(); }
}
