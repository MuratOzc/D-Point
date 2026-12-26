import { store } from '../../play/store.ts';
import { n1 } from './args.ts';
import type { Held } from './held.ts';
import type { Menus } from './menus.ts';

interface TouchButton { id: string; x: number; y: number; w: number; h: number; }
type Fingers = { small?: { fingers?: { layout?: { buttons: TouchButton[] } | null } } | null };
export const nameOf = (e: Element): string => {
  const text = (e.textContent || e.ariaLabel || '').replace(/\s+/g, ' ').trim().slice(0, 40), kind = [e.tagName.toLowerCase(), ...e.classList].join('.');
  return text ? `${kind} "${text}"` : `${kind}${e.id ? `#${e.id}` : ''}`;
};

/** What fingers, keys and a controller find on the screen, and what came of it. */
export class Feel {
  private readonly held: Held;
  private readonly menus: Menus;

  constructor(held: Held, menus: Menus) { this.held = held; this.menus = menus; }

  /** The buttons the game draws for fingers, where it has them. */
  get buttons(): TouchButton[] { return (this.held.game.hudOverlay as Fingers).small?.fingers?.layout?.buttons ?? []; }
  where(text: string): [number, number] {
    const own = this.buttons.find((b) => b.id === text);
    if (own) return [own.x + own.w / 2, own.y + own.h / 2];
    let e: HTMLElement;
    try { e = this.menus.find(text); } catch (err) { throw this.buttons.length ? new Error(`no touch button "${text}", only ${this.buttons.map((b) => b.id).join(' ')}`) : err; }
    e.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    const r = e.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  }
  under(x: number, y: number): string {
    const own = this.buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h), e = document.elementFromPoint(x, y);
    return own ? `touch button ${own.id}` : e ? nameOf(e.closest('button, label, a, input, select') ?? e) : 'nothing';
  }
  felt(): object {
    const { screen, escOpen, scoreboard, mapMode } = store.get(), { game } = this.held, v = game.vehicle, at = document.activeElement, on = at && at !== document.body ? nameOf(at.closest('label') ?? at) : null, { control } = game.commands;
    return {
      screen: escOpen ? `${screen}, pause menu` : screen, ...(on && { on }), ...(document.documentElement.dataset.pad && { pad: document.documentElement.dataset.pad }), ...(scoreboard && { scores: true }), ...(mapMode !== 'off' && { map: mapMode }),
      ...(v && screen === 'battle' && { view: game.station.view, kmh: n1(v.vel.length() * 3.6), throttle: n1(control.throttle), steer: n1(control.steer), firing: control.fire }),
    };
  }
}
