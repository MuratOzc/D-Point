import type { Hangar } from '../view/scenes/hangar.ts';
import type { Game } from '../play/Game.ts';
import { sayWheel, tapKey, type MenuStep, type PadMenu, type Way } from '../play/input/pad/Pad.ts';
import { store } from '../play/store.ts';
import { hands } from './look/hands.ts';
import { nextBox } from './nextBox.ts';
import { uiSound } from './parts.tsx';

const START = [
  '.extras input:checked', '.look-panel .on', '.esc-nav button', '.options .words .on', '.editor .on', '.menu nav button', '.setup-go .btn-go', '.invited .btn-go', '.lob', '.lobbies .btn', '.launch .go', '.takes .on', '.car.on', '.results-row button',
  '.results .back', '.veh.on', '.done', '.back',
];
const SCROLLS = '.esc-page, .options .split-main, .editor-body, .facts-body, .lobbies .split-main', FIELDS = 'button, input, select, a[href]';
const TURN_PX = 620, TURN_RAD = 2.1, SCROLL_PX = 1500, ZOOM_S = 0.07, REST_S = 0.12;
const NAMES = ['Gunner', 'Driver', 'Pilot', 'Loader', 'Scout', 'Ranger'];

const frameOf = (el: HTMLElement): HTMLElement => (el instanceof HTMLInputElement ? el.closest('label') ?? el : el);
function reachable(el: HTMLElement): boolean {
  if (el.tabIndex < 0 || el.matches(':disabled, [aria-hidden="true"]') || (el instanceof HTMLInputElement && !/^(radio|checkbox|range)$/.test(el.type) && !el.closest('.callsign'))) return false;
  const frame = frameOf(el), r = frame.getBoundingClientRect(), x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2;
  if (r.width < 1 || r.height < 1 || !el.checkVisibility({ visibilityProperty: true })) return false;
  const list = el.closest(SCROLLS), edge = list?.getBoundingClientRect(), head = list?.querySelector('.keys-page > header');
  if (edge && (y < Math.max(edge.top, head && !head.contains(el) ? head.getBoundingClientRect().bottom : 0) || y > edge.bottom)) return true;
  return [[x, y], [r.left + 6, y], [x, r.bottom - 4]].some(([a, b]) => { const hit = document.elementFromPoint(a!, b!); return hit !== null && (frame.contains(hit) || hit.closest('button') === el); });
}
const choices = () => [...document.querySelectorAll<HTMLElement>(FIELDS)].filter(reachable);
function focus(el: HTMLElement): void { el.focus({ preventScroll: true }); frameOf(el).scrollIntoView({ block: 'nearest' }); }

function setValue(el: HTMLInputElement | HTMLSelectElement, value: string): void {
  const kind = el instanceof HTMLSelectElement ? HTMLSelectElement : HTMLInputElement;
  Object.getOwnPropertyDescriptor(kind.prototype, 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
}
/** A name for a player who has no keyboard at hand. */
export const anyName = (): string => `${NAMES[Math.floor(Math.random() * NAMES.length)]} ${100 + Math.floor(Math.random() * 900)}`;

export class MenuPad implements PadMenu {
  hangar: Hangar | null = null;
  private idle = 0;
  private rolled = 0;
  private row: HTMLElement | null = null;
  private readonly game: Game;

  constructor(game: Game) { this.game = game; }

  private get at(): HTMLElement | null { const el = document.activeElement; return el instanceof HTMLElement && el.matches(FIELDS) && reachable(el) ? el : null; }
  private begin(): HTMLElement | null {
    const all = choices(), { row } = this, near = row?.isConnected ? all.filter((e) => row.contains(e)) : [], next = near.find((e) => e.matches('.slot button')) ?? near.at(-1);
    this.row = null;
    if (next) { focus(next); return next; }
    for (const s of START) { const el = all.find((e) => e.matches(s)); if (el) { focus(el); return el; } }
    if (all[0]) focus(all[0]);
    return all[0] ?? null;
  }
  get open(): boolean { return hands.open; }
  aim(x: number, y: number): boolean { return hands.open && hands.aim(x, y); }
  rest(dt: number): void {
    if (hands.open) return;
    this.idle += dt;
    if (this.idle < REST_S) return;
    this.idle = 0;
    if (!this.at) this.begin();
  }

  step(s: MenuStep, again: boolean): void {
    if (hands.open) { hands.pad(s, again); return; }
    if (s === 'lt' || s === 'rt') return;
    const { screen, escOpen, scoreboard } = store.get(), deploy = screen === 'deploy' && !escOpen;
    if (s === 'press') this.press(again);
    else if (s === 'back') { if (deploy && scoreboard) store.set({ scoreboard: false }); else if (!deploy || document.querySelector('.editor:not(.take-map)')) tapKey('Escape'); }
    else if (s === 'before' || s === 'after') this.page(s === 'after' ? 1 : -1);
    else if (s === 'menu') { if (escOpen) { if (screen === 'battle') this.game.resume(); else store.set({ escOpen: false }); } else if (deploy) store.set({ escOpen: true }); }
    else if (s === 'view') { if (deploy) store.set({ scoreboard: !scoreboard }); else if (screen === 'results') tapKey('Tab'); }
    else if (s === 'x') { if (deploy) this.game.rideAlong(); }
    else if (s === 'y') { if (deploy) document.querySelector<HTMLButtonElement>('.launch .go:not(:disabled)')?.click(); }
    else this.go(s, again);
  }
  private go(way: Way, again: boolean): void {
    const el = this.at;
    if (!el) { this.begin(); return; }
    const by = way === 'right' ? 1 : way === 'left' ? -1 : 0;
    if (by && el instanceof HTMLInputElement && el.type === 'range') { if (by > 0) el.stepUp(); else el.stepDown(); el.dispatchEvent(new Event('input', { bubbles: true })); return; }
    if (by && el instanceof HTMLSelectElement) { this.pick(el, by, false); return; }
    const all = choices().filter((e) => e !== el), i = nextBox(frameOf(el).getBoundingClientRect(), all.map((e) => frameOf(e).getBoundingClientRect()), way);
    if (i < 0) return;
    if (!again) uiSound('hover');
    focus(all[i]!);
  }
  private pick(el: HTMLSelectElement, by: number, round: boolean): void {
    const n = el.options.length, to = round ? (el.selectedIndex + by + n) % n : Math.min(n - 1, Math.max(0, el.selectedIndex + by));
    if (to !== el.selectedIndex) setValue(el, el.options[to]!.value);
  }
  private press(again: boolean): void {
    const el = this.at;
    if (again && !el?.matches('.step')) return;
    if (!el) { this.begin(); return; }
    this.row = el.closest<HTMLElement>('.keys-page li, .keys-page > header');
    if (el instanceof HTMLSelectElement) this.pick(el, 1, true);
    else if (el instanceof HTMLInputElement && el.closest('.callsign')) { uiSound('click'); setValue(el, anyName()); } else if (!(el instanceof HTMLInputElement && el.type === 'range')) el.click();
  }
  private page(by: number): void {
    const tabs = [...document.querySelectorAll<HTMLButtonElement>('.options .words button')], now = tabs.findIndex((t) => t.classList.contains('on')), to = tabs[(now + by + tabs.length) % tabs.length];
    if (!to || now < 0) return;
    to.click();
    focus(to);
  }

  turn(x: number, y: number, closer: number): void {
    if (hands.open) { hands.turn(x, y, closer); return; }
    const { screen, escOpen } = store.get(), page = [...document.querySelectorAll<HTMLElement>(SCROLLS)].reverse().find((e) => e.scrollHeight > e.clientHeight + 2), stage = screen === 'hangar' ? '.backdrop' : screen === 'deploy' && !escOpen ? '#stage' : null;
    const scrolls = page && Math.abs(y) > Math.abs(x) && (!stage || page.matches('.editor-body, .facts-body'));
    if (scrolls) page.scrollBy(0, y * SCROLL_PX);
    else if (screen === 'hangar') this.hangar?.turn(x * TURN_PX, y * TURN_PX);
    else if (stage) this.game.muster.turn(-x * TURN_RAD);
    this.rolled += closer;
    if (stage && Math.abs(this.rolled) > ZOOM_S) { const el = document.querySelector(stage); if (el) sayWheel(el, this.rolled > 0 ? -90 : 90); this.rolled = 0; }
  }
}
