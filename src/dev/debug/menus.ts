import type { VehicleId } from '../../core/types/ids.ts';
import { getDef } from '../../content/index.ts';
import { store, type Screen } from '../../play/store.ts';
import { removeVehicle } from '../../battle/match/wrecks.ts';
import { LOBBIES } from '../scenes.ts';
import { type Opts, type Orders, need, num } from './args.ts';
import type { Held } from './held.ts';

const PAGES: Record<string, Screen> = { menu: 'menu', solo: 'solo', online: 'online', vehicles: 'hangar', loading: 'loading' };

export class Menus {
  private readonly held: Held;

  constructor(held: Held) { this.held = held; }

  private async page(name: string, o: Opts): Promise<object> {
    const { game } = this.held;
    if (name === 'deploy') return this.muster(o);
    this.held.unpark();
    const screen = need(PAGES[name], `pages are ${Object.keys(PAGES).join(' ')} deploy; the results come with "end"`);
    this.held.clock.go();
    this.held.film = null;
    if (game.session) game.leave();
    this.held.paged = true;
    store.set({ callsign: 'Commander', screen, escOpen: false, toast: null, lobbies: LOBBIES, netStatus: name === 'online' ? 'online' : 'offline', loading: name === 'loading' ? { label: 'Growing the forest', f: 0.62 } : null });
    const t0 = this.held.clock.wall(), ready = () => { const art = document.querySelector('.key-art'); return !art || art.classList.contains('gone') || name === 'solo' || name === 'online'; };
    do { await new Promise((r) => { setTimeout(r, 150); }); if (this.held.clock.wall() - t0 > 60_000) throw new Error('the hangar never came up'); } while (!ready());
    await this.held.settle();
    return { page: name };
  }
  private async muster(o: Opts): Promise<object> {
    const s = this.held.solo, { game } = this.held, p = s.world.players.get(s.localPlayerId)!;
    if (p.vehicleId !== null) removeVehicle(this.held.core, p.vehicleId);
    Object.assign(p, { sp: num(o.sp, 3000), respawnAt: 0 });
    game.life['lastVehicleId'] = game.life['diedAt'] = game.life.remains = null;
    this.held.film = this.held.helm = this.held.goal = null;
    store.set({ screen: 'deploy', escOpen: false });
    await this.held.settle();
    if (o.veh) await this.click(getDef(o.veh as VehicleId).short);
    return { page: 'deploy', ...(o.veh && { veh: o.veh }) };
  }
  private async click(text: string): Promise<object> {
    const want = text.toLowerCase(), plain = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ').trim().toLowerCase(), all = [...document.querySelectorAll<HTMLElement>('button, a, label, summary, [role="button"], [role="tab"]')].filter((e) => e.getClientRects().length);
    const fit = (e: HTMLElement): number => { const t = plain(e.textContent); return t === want || plain(e.ariaLabel) === want ? 0 : [...e.querySelectorAll('*')].some((x) => plain(x.textContent) === want) ? 1 : t.startsWith(want) ? 2 : t.includes(want) ? 3 : 4; };
    const [best] = all.map((e) => ({ e, n: fit(e) })).filter((x) => x.n < 4).sort((a, b) => a.n - b.n);
    if (!best) throw new Error(`nothing to press says "${text}"; there is ${all.slice(0, 40).map((e) => plain(e.textContent).slice(0, 24)).filter(Boolean).join(' | ')}`);
    best.e.click();
    await this.held.settle();
    return { pressed: plain(best.e.textContent).slice(0, 60) };
  }

  readonly orders: Orders = {
    page: { opts: 'veh sp', run: ([name = 'menu'], o) => this.page(name, o) },
    click: { opts: '', run: (_, __, rest) => this.click(rest.replaceAll('"', '')) },
  };
}
