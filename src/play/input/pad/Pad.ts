import type { AudioEngine } from '../../../sound/index.ts';
import type { SimEvent } from '../../../core/types/events.ts';
import { store } from '../../store.ts';
import type { Overlays } from '../overlays.ts';
import { touching } from '../touching.ts';
import { steer, type AimParts } from './aim.ts';
import { Echo } from './echo.ts';
import { BUTTONS, LAYER, MENU, STICK, codeAt, codeFor, hand, type PadKind } from './layout.ts';
import { Rumble, shakeOf } from './rumble.ts';
import { loadSigns } from './signs.ts';
import { aimCurve, crossed } from './sticks.ts';

export type Way = 'up' | 'down' | 'left' | 'right';
export type MenuStep = Way | 'press' | 'back' | 'before' | 'after' | 'menu' | 'view' | 'x' | 'y' | 'lt' | 'rt';
export interface PadMenu { step(s: MenuStep, again: boolean): void; turn(x: number, y: number, closer: number): void; rest(dt: number): void; aim(x: number, y: number): boolean; readonly open: boolean; }
export interface PadParts extends AimParts { overlays: Overlays; audio: AudioEngine; isMine: (vehicleId: number) => boolean; }

const PRESS = 0.45, LET_GO = 0.3, STICK_PRESS = 0.5, STICK_LET_GO = 0.38, WAKE = 0.55, ASLEEP = 0.35;
const NUDGE_PX = 24, NUDGE_MS = 400, REPEAT_S = 0.38, AGAIN_S = 0.085, CURSOR = 0.75, WHEEL_PX = 200, LOOK_S = 0.5;
const STEPS: Partial<Record<number, MenuStep>> = { 0: 'press', 1: 'back', 2: 'x', 3: 'y', 4: 'before', 5: 'after', 6: 'lt', 7: 'rt', 8: 'view', 9: 'menu', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
const WAYS: readonly Way[] = ['up', 'down', 'left', 'right'], REPEATS = new Set<MenuStep>([...WAYS, 'press']);

const kindOf = (gp: Gamepad): PadKind => (/054c|playstation|dualshock|dualsense|wireless controller/i.test(gp.id) && !/xbox/i.test(gp.id) ? 'ps' : 'xbox');
const usable = (g: Gamepad | null | undefined): g is Gamepad => !!g?.connected && g.mapping === 'standard';
/** Set while the settings wait for a button to be chosen. */
export const choosing = { on: false };

const ours = new WeakSet<Event>();
export const isOurs = (e: Event): boolean => ours.has(e);
/** Sent from inside the page: straight at the window, capturing listeners would not come first. */
function say(e: Event, at: Element = document.documentElement): void { ours.add(e); at.dispatchEvent(e); }
export function sayKey(type: 'keydown' | 'keyup', code: string): void { say(new KeyboardEvent(type, { code, key: code, bubbles: true, cancelable: true })); }
export function tapKey(code: string): void { sayKey('keydown', code); sayKey('keyup', code); }
export function sayWheel(at: Element, deltaY: number): void { say(new WheelEvent('wheel', { deltaY, cancelable: true }), at); }
function sayMouse(type: string, movementX = 0, movementY = 0, button = 0): void {
  const e = new MouseEvent(type, { button, bubbles: true, cancelable: true });
  Object.defineProperties(e, { movementX: { value: movementX }, movementY: { value: movementY } });
  say(e);
}

export class Pad {
  menu: PadMenu | null = null;
  private index: number | null = null;
  private look = 0;
  /** The press that made the browser show the controller may be over before the next frame. */
  private tapped = false;
  private readonly echo = new Echo();
  private inBattle = false;
  private readonly rumble = new Rumble();
  private readonly pressed = BUTTONS.map(() => false);
  private readonly pushed = STICK.map(() => false);
  /** What each button that is down now stands for; a button without an entry waits to be let go. */
  private readonly said = new Map<string, string>();
  private repeat: { step: MenuStep; from: string; left: number } | null = null;
  private awake = false;
  private using: AbortController | null = null;
  private readonly parts: PadParts;

  constructor(parts: PadParts) {
    this.parts = parts;
    addEventListener('gamepadconnected', ({ gamepad: gp }) => { if (this.index === null && usable(gp)) { this.index = gp.index; this.tapped = gp.buttons.some((b) => b.pressed); } });
    parts.input.grip.doubled = () => { this.sense(); return hand.on && this.echo.clicked(performance.now()); };
    for (const t of Echo.heard) addEventListener(t, (e) => {
      if (ours.has(e)) return;
      this.sense();
      if (!hand.on || !this.echo.doubles(e, performance.now())) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    }, { capture: true, passive: false });
  }

  feel(e: SimEvent, mine: number | null): void {
    const { rumble } = store.get().settings;
    if (!hand.on || !rumble || this.index === null) return;
    const { battle, station, isMine } = this.parts, s = shakeOf(e, mine, isMine, station.view === 'bombcam' ? null : battle.vehicle?.pos ?? null);
    if (s) this.rumble.play(this.now()?.vibrationActuator, s, rumble);
  }

  update(dt: number): void {
    if (this.index === null && ((this.look -= dt) > 0 || !this.seek())) return;
    const gp = this.now();
    if (!gp) { this.lose(); return; }
    this.notice(gp);
    if (!document.hasFocus()) { this.letGo(); return; }
    if (!hand.on) return;
    const battle = this.fighting;
    if (battle !== this.inBattle) { this.letGo(); this.inBattle = battle; }
    if (choosing.on) this.choose();
    else if (battle) this.fight(gp, dt);
    else this.walk(gp, dt);
    for (const list of [this.pressed, this.pushed]) list.forEach((on, i) => { if (!on) this.said.delete(this.nameOf(list, i)); });
  }

  private get fighting(): boolean { const { screen, escOpen } = store.get(); return screen === 'battle' && !escOpen && !this.menu?.open; }
  private nameOf(list: readonly boolean[], i: number) { return list === this.pressed ? BUTTONS[i] : STICK[i]; }
  private seek(): boolean {
    this.look = LOOK_S;
    this.index = navigator.getGamepads().find(usable)?.index ?? null;
    return this.index !== null;
  }
  private sense(): void { const gp = this.index === null ? null : this.now(); if (gp) this.notice(gp); }
  private notice(gp: Gamepad): void {
    const fresh = this.read(gp) || this.tapped;
    this.tapped = false;
    this.echo.hear(gp, performance.now());
    if (!fresh || !document.hasFocus()) return;
    if (!hand.on) this.take(gp);
    this.parts.audio.resume();
  }
  private now(): Gamepad | null {
    const all = navigator.getGamepads(), own = all[this.index!];
    const busy = all.find((g) => usable(g) && g !== own && g.buttons.some((b) => b.pressed));
    if (busy && !(usable(own) && own.buttons.some((b) => b.pressed))) { this.index = busy.index; return busy; }
    return usable(own) ? own : null;
  }
  /** Takes in what is down and answers whether something was pressed or pushed just now. A stick that never comes to rest must not count again and again. */
  private read(gp: Gamepad): boolean {
    let fresh = false;
    this.pressed.forEach((was, i) => {
      const b = gp.buttons[i], on = !!b && (was ? b.value > LET_GO || (b.pressed && b.value === 0) : b.value > PRESS || (b.pressed && b.value === 0));
      if (on && !was) fresh = true;
      this.pressed[i] = on;
    });
    const [x = 0, y = 0, u = 0, v = 0] = gp.axes, far = Math.max(Math.hypot(x, y), Math.hypot(u, v));
    [-y, y, -x, x].forEach((t, i) => { this.pushed[i] = t > (this.pushed[i] ? STICK_LET_GO : STICK_PRESS); });
    if (far < ASLEEP) this.awake = false;
    else if (far > WAKE && !this.awake) this.awake = fresh = true;
    return fresh;
  }

  private take(gp: Gamepad): void {
    const { input, overlays } = this.parts, stop = this.using = new AbortController(), o = { signal: stop.signal, capture: true, passive: true };
    this.inBattle = this.fighting;
    touching.leave();
    hand.on = true;
    hand.kind = kindOf(gp);
    input.grip.resting = true;
    document.documentElement.dataset.pad = hand.kind;
    loadSigns(() => { if (hand.on) store.set({ pad: hand.kind }); });
    store.set({ pad: hand.kind });
    let moved = 0, since = 0;
    const leave = (e: Event) => { if (!ours.has(e)) this.leave(); };
    for (const t of ['keydown', 'mousedown', 'wheel', 'touchstart']) addEventListener(t, leave, o);
    addEventListener('mousemove', (e) => {
      if (ours.has(e)) return;
      if (e.timeStamp - since > NUDGE_MS) { moved = 0; since = e.timeStamp; }
      moved += Math.abs(e.movementX) + Math.abs(e.movementY);
      if (moved > NUDGE_PX) leave(e);
    }, o);
    addEventListener('blur', (e) => { if (e.target !== window) return; this.letGo(); if (!input.grip.locked && !store.get().escOpen) overlays.openMenu(); }, o);
  }
  private leave(): void {
    if (!hand.on) return;
    this.letGo();
    this.using?.abort();
    hand.on = false;
    this.parts.input.grip.resting = false;
    delete document.documentElement.dataset.pad;
    store.set({ pad: null });
  }
  private lose(): void {
    this.seek();
    this.pressed.fill(false);
    this.pushed.fill(false);
    if (!hand.on) return;
    const { battle, station, input, overlays } = this.parts;
    this.leave();
    input.release();
    station.cruise.stop();
    store.set({ toast: 'The controller is no longer connected.' });
    if (battle.session?.mode === 'solo') overlays.openMenu();
  }
  private letGo(): void {
    const { tilts } = this.parts.input;
    for (const code of this.said.values()) if (code.startsWith('Pad')) sayKey('keyup', code);
    this.said.clear();
    for (const list of [this.pressed, this.pushed]) list.forEach((on, i) => { if (on) this.said.set(this.nameOf(list, i), ''); });
    this.repeat = null;
    tilts.clear();
    this.rumble.stop(this.index === null ? null : navigator.getGamepads()[this.index]?.vibrationActuator);
  }

  private fight(gp: Gamepad, dt: number): void {
    const { input } = this.parts, layer = this.pressed[LAYER], [x = 0, y = 0, u = 0, v = 0] = gp.axes, map = store.get().mapMode !== 'off', wheel = input.down('radio');
    this.pressed.forEach((on, i) => {
      if (i === LAYER) return;
      const name = BUTTONS[i], news = on && !this.said.has(name);
      if (news && map && i < 2) this.once(name, () => { sayMouse('mousedown', 0, 0, i ? 2 : 0); }); else if (news && i === MENU && !layer) this.once(name, () => { tapKey('Escape'); }); else this.key(name, on, layer);
    });
    if (store.get().escOpen) return;
    input.tilts.clear();
    if (Math.hypot(x, y) > ASLEEP || Math.hypot(u, v) > ASLEEP) input.touched = performance.now();
    if (wheel) { this.wheel(x, y, u, v); this.pushed.forEach((_, i) => { this.key(STICK[i], false, layer); }); return; }
    const [sx, sy] = crossed(x, y);
    [-sy, sy, -sx, sx].forEach((t, i) => {
      this.key(STICK[i], this.pushed[i], layer);
      if (t > 0 && this.said.get(STICK[i]) !== '') input.tilts.set(codeFor(STICK[i], layer, input.realm), t);
    });
    if (map) { const [cx, cy] = aimCurve(u, v), k = CURSOR * dt * Math.min(innerWidth, innerHeight); if (cx || cy) sayMouse('mousemove', cx * k, cy * k); } else steer(this.parts, store.get().settings, u, v, dt);
  }
  private once(name: string, act: () => void): void { if (!this.said.has(name)) { this.said.set(name, ''); act(); } }
  private key(name: string, on: boolean, layer: boolean): void {
    const was = this.said.get(name);
    if (!on) { if (was) sayKey('keyup', was); this.said.delete(name); return; }
    if (was !== undefined && (was === '' || !name.startsWith('Ls'))) return;
    const code = codeFor(name, layer, this.parts.input.realm);
    if (code === was) return;
    if (was) sayKey('keyup', was);
    this.said.set(name, code);
    sayKey('keydown', code);
  }
  /** The radio wheel follows the mouse; whichever stick is pushed farther takes its place. */
  private wheel(x: number, y: number, u: number, v: number): void {
    const [a, b] = Math.hypot(x, y) > Math.hypot(u, v) ? [x, y] : [u, v];
    if (Math.hypot(a, b) > WAKE) sayMouse('mousemove', a * WHEEL_PX, b * WHEEL_PX);
  }

  private choose(): void {
    const layer = this.pressed[LAYER];
    if (layer) this.once(BUTTONS[LAYER], () => {});
    for (const list of [this.pressed, this.pushed]) list.forEach((on, i) => {
      if (list === this.pressed && i === LAYER) return;
      const name = this.nameOf(list, i);
      if (on && choosing.on) this.once(name, () => { tapKey(i === MENU && list === this.pressed && !layer ? 'Escape' : codeAt(name, layer)); });
    });
  }
  private walk(gp: Gamepad, dt: number): void {
    const { menu } = this;
    if (!menu) return;
    const step = (name: string, on: boolean, s: MenuStep | undefined) => {
      if (!on) { if (this.repeat?.from === name) this.repeat = null; return; }
      if (s) this.once(name, () => { menu.step(s, false); if (REPEATS.has(s)) this.repeat = { step: s, from: name, left: REPEAT_S }; });
    };
    this.pressed.forEach((on, i) => { step(BUTTONS[i], on, STEPS[i]); });
    const [x = 0, y = 0, u = 0, v = 0] = gp.axes, upright = Math.abs(y) >= Math.abs(x), aims = menu.aim(...(aimCurve(x, y).map((a) => a * dt) as [number, number]));
    this.pushed.forEach((on, i) => { step(STICK[i], on && !aims && upright === i < 2, WAYS[i]); });
    const { repeat } = this;
    if (repeat && (repeat.left -= dt) <= 0) { repeat.left = AGAIN_S; menu.step(repeat.step, true); }
    const [ax, ay] = aimCurve(u, v), closer = (gp.buttons[7]?.value ?? 0) - (gp.buttons[6]?.value ?? 0);
    if (ax || ay || Math.abs(closer) > 0.1) menu.turn(ax * dt, ay * dt, Math.abs(closer) > 0.1 ? closer * dt : 0);
    menu.rest(dt);
  }
}
