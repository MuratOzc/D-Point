import type { Game } from '../Game.ts';
import { writing } from '../input/Grip.ts';
import type { ActionId } from '../input/keys.ts';
import { repeat } from '../input/repeat.ts';
import { tapKey } from '../input/pad/Pad.ts';
import { codeFor } from '../input/touching.ts';
import { store } from '../store.ts';
import { Fingers, type Port } from './fingers.ts';
import { followFingers } from './follow.ts';
import { STEPS, unitOf, type Area, type Deed } from './layout.ts';
import { watchPinch } from './pinch.ts';
import { TouchScreen } from './screen.ts';

const BAIL_S = 1.5, TURNED_MS = 500, SLOW_GAIN = 1.25, FAST_GAIN = 2.6, FAST_PX_MS = 1.4, STEPPING = { slow: 90, steps: 8, fast: 40 };
export const gainOf = (pxPerMs: number): number => SLOW_GAIN + (FAST_GAIN - SLOW_GAIN) * Math.min(1, pxPerMs / FAST_PX_MS);
type Sideways = ScreenOrientation & { lock?(way: 'landscape'): Promise<void> };

export class Touch implements Port {
  private readonly game: Game;
  private readonly pad = document.createElement('div');
  private readonly fingers = new Fingers(this);
  private readonly off = new AbortController();
  private readonly screen: TouchScreen;
  private edges: Area | null = null;
  private readonly stepping = new Map<Deed, () => void>();
  private leaveFrom = 0;
  private vehicle = -1;

  constructor(game: Game) {
    this.game = game;
    const { pad } = this, o = { signal: this.off.signal };
    pad.className = 'touch-pad';
    document.querySelector('#root')!.before(pad);
    followFingers(pad, this.fingers, { down: (e) => this.down(e), moved: () => { game.input.touched = performance.now(); }, lifted: () => this.fill() }, this.off.signal);
    for (const t of ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'contextmenu']) pad.addEventListener(t, (e) => e.preventDefault(), { ...o, passive: false });
    addEventListener('resize', () => { this.edges = null; }, o);
    addEventListener('orientationchange', () => { this.edges = null; setTimeout(() => { this.edges = null; }, TURNED_MS); }, o);
    addEventListener('click', () => this.fill(), o);
    watchPinch(this.off.signal);
    this.off.signal.addEventListener('abort', store.subscribe(() => this.follow()));
    this.screen = new TouchScreen(this.fingers, { area: () => this.area(), power: () => this.throttle(), leaving: () => (this.leaveFrom ? Math.min(1, (performance.now() - this.leaveFrom) / 1000 / BAIL_S) : 0) });
    game.hudOverlay.small = this.screen;
    this.follow();
  }
  dispose() {
    this.fingers.clear();
    this.off.abort();
    this.pad.remove();
    this.game.hudOverlay.small = null;
  }

  private follow() {
    const { screen, escOpen, scoreboard } = store.get(), on = screen === 'battle' && !escOpen;
    this.pad.hidden = !on;
    if (!on || scoreboard) this.fingers.clear();
  }
  private area(): Area {
    if (this.edges) return this.edges;
    const s = getComputedStyle(this.pad), n = (v: string) => Number.parseFloat(v) || 0;
    const area = { w: innerWidth, h: innerHeight, left: n(s.paddingLeft), right: n(s.paddingRight), top: n(s.paddingTop), bottom: n(s.paddingBottom) };
    document.documentElement.style.setProperty('--touch-unit', String(unitOf(area)));
    if (!this.pad.hidden) this.edges = area;
    return area;
  }
  private throttle(): number {
    const { commands, input, battle } = this.game, id = battle.vehicle?.id ?? -1, brake = codeFor('powerDown');
    if (id !== this.vehicle) { this.vehicle = id; this.fingers.clear(); input.held.delete(brake); }
    if (commands.throttle <= 0.01) input.held.add(brake); else input.held.delete(brake);
    return commands.throttle;
  }
  private fill() {
    const { grip } = this.game.input;
    // Changing to full screen while a field is open closes the keyboard of the phone.
    if (grip.full || grip.declined || writing()) return;
    void grip.setFull(true).then(() => {
      store.set({ settings: { ...store.get().settings, fullScreen: true } });
      return (screen.orientation as Sideways).lock?.('landscape');
    }).catch(() => {});
  }

  private down(e: PointerEvent) {
    const { input, battle, life } = this.game;
    e.preventDefault();
    input.touched = performance.now();
    if (store.get().scoreboard) { store.set({ scoreboard: false }); return; }
    if (!battle.vehicle && !life.ride.on) { input.onPress?.('Space', false); return; }
    this.pad.setPointerCapture(e.pointerId);
    this.fingers.start(e.pointerId, e.clientX, e.clientY, e.timeStamp);
  }

  press(act: Deed) {
    const { input, overlays, hudOverlay } = this.game;
    switch (act) {
      case 'pause': overlays.openMenu(); return;
      case 'talk': tapKey(codeFor('radio')); return;
      case 'openMap': overlays.setMap('map'); return;
      case 'openGuns': overlays.setMap('artillery'); return;
      case 'closeMap': overlays.setMap('off'); return;
      case 'call': { const { cursor } = hudOverlay; cursor.onPick?.(cursor.x, cursor.y, 0); return; }
      case 'before': input.onPress?.('Mouse2', false); return;
      case 'next': input.onPress?.('Mouse0', false); return;
      case 'deploy': input.onPress?.('Space', false); return;
    }
    if (act === 'bail') this.leaveFrom = performance.now();
    input.held.add(codeFor(act));
    if (STEPS.has(act)) this.stepping.set(act, repeat(() => input.onPress?.(codeFor(act), false), STEPPING));
    else input.onPress?.(codeFor(act), false);
  }
  release(act: Deed) {
    this.stepping.get(act)?.();
    this.stepping.delete(act);
    if (act === 'bail') this.leaveFrom = 0;
    this.game.input.held.delete(codeFor(act as ActionId));
  }
  aim(dx: number, dy: number, ms: number) {
    const { input } = this.game, gain = gainOf(Math.hypot(dx, dy) / ms);
    input.dx += dx * gain;
    input.dy += dy * gain;
  }
  look(on: boolean) { const { held } = this.game.input; if (on) held.add(codeFor('freeLook')); else held.delete(codeFor('freeLook')); }
  tilt(right: number, up: number) {
    const { input, battle, station } = this.game, air = battle.vehicle && input.realm === 'air';
    for (const [id, t] of [[air ? 'rollRight' : 'right', right], [air ? 'rollLeft' : 'left', -right], [air ? 'powerUp' : 'forward', up], [air ? 'powerDown' : 'back', -up]] as const) input.tilts.set(codeFor(id), Math.max(0, t));
    if (up) station.cruise.stop();
  }
  power(share: number) { this.game.commands.throttle = share; }
  chart(x: number, y: number, lifted: boolean) {
    const { cursor } = this.game.hudOverlay, at = (v: number, from: number) => Math.min(1, Math.max(0, (v - from) / cursor.size));
    cursor.x = at(x, cursor.left);
    cursor.y = at(y, cursor.top);
    if (lifted && store.get().mapMode === 'map' && x >= cursor.left && x <= cursor.left + cursor.size) cursor.onPick?.(cursor.x, cursor.y, 0);
  }
}
