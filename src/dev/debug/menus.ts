import type { VehicleId } from '../../core/types/ids.ts';
import { getDef } from '../../content/index.ts';
import { store, type Screen } from '../../play/store.ts';
import { removeVehicle } from '../../battle/match/wrecks.ts';
import { LOBBIES } from '../scenes.ts';
import { type Opts, type Orders, need, num } from './args.ts';
import { nameOf } from './names.ts';
import type { Held } from './held.ts';
import type { Hide } from './hide.ts';

const PAGES: Record<string, Screen> = { menu: 'menu', solo: 'solo', online: 'online', vehicles: 'hangar', loading: 'loading', settings: 'menu', host: 'online' };
const IN_BATTLE = ['deploy', 'pause', 'results'], LATE_MS = 2000;

export class Menus {
  private readonly held: Held;

  private readonly hide: Hide;

  constructor(held: Held, hide: Hide) { this.held = held; this.hide = hide; }

  private async page(name: string, o: Opts): Promise<object> {
    const { game } = this.held;
    if (name === 'deploy') return this.muster(o);
    if (name === 'pause') { need(game.session, 'pause belongs to a battle: map first'); store.set({ escOpen: true }); await this.held.settle(); return { page: name }; }
    if (name === 'results') { need(game.session, 'results belong to a battle: map first'); store.set({ screen: 'results', escOpen: false }); await this.held.settle(); return { page: name }; }
    this.held.unpark();
    this.hide.clear();
    const screen = need(PAGES[name], `pages are ${Object.keys(PAGES).join(' ')}, and in a battle ${IN_BATTLE.join(' ')}`);
    this.held.clock.go();
    this.held.film = null;
    if (game.session) game.leave();
    this.held.paged = true;
    if (store.get().screen === screen) { store.set({ screen: screen === 'menu' ? 'solo' : 'menu' }); await this.held.nap(30); }
    store.set({ callsign: 'Commander', screen, escOpen: false, toast: null, lobbies: LOBBIES, netStatus: name === 'online' || name === 'host' ? 'online' : 'offline', loading: name === 'loading' ? { label: 'Growing the forest', f: 0.62 } : null });
    const t0 = this.held.clock.wall(), ready = () => { const art = document.querySelector('.key-art'); return !art || art.classList.contains('gone') || screen === 'solo' || screen === 'online'; };
    do { await new Promise((r) => { setTimeout(r, 30); }); if (this.held.clock.wall() - t0 > 20_000) throw new Error('the hangar never came up'); } while (!ready());
    await this.held.settle();
    if (name === 'settings') { await this.click('Settings'); if (o.tab) await this.click(o.tab); }
    if (name === 'host') await this.click('Create lobby');
    return { page: name, ...(o.tab && { tab: o.tab }) };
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
  private async wait(secs: number): Promise<object> {
    if (this.held.clock.held && store.get().screen === 'battle') return this.held.run(secs);
    await this.held.nap(secs * 1000);
    return { waited: secs };
  }
  find(text: string): HTMLElement {
    const want = text.toLowerCase(), plain = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ').trim().toLowerCase(), all = [...document.querySelectorAll<HTMLElement>('button, a, label, summary, [role="button"], [role="tab"]')].filter((e) => e.getClientRects().length);
    const fit = (e: HTMLElement): number => { const t = plain(e.textContent); return t === want || plain(e.ariaLabel) === want ? 0 : [...e.querySelectorAll('*')].some((x) => plain(x.textContent) === want) ? 1 : t.startsWith(want) ? 2 : t.includes(want) ? 3 : 4; };
    const [best] = all.map((e) => ({ e, n: fit(e) })).filter((x) => x.n < 4).sort((a, b) => a.n - b.n);
    if (!best) throw new Error(`nothing to press says "${text}"; there is ${all.slice(0, 40).map((e) => plain(e.textContent).slice(0, 24)).filter(Boolean).join(' | ')}`);
    return best.e;
  }
  async seek<T>(find: () => T): Promise<T> {
    for (const t0 = this.held.clock.wall(); ;) try { return find(); } catch (e) { if (this.held.clock.wall() - t0 > LATE_MS) throw e; await this.held.nap(50); }
  }
  private async click(text: string): Promise<object> {
    const e = await this.seek(() => this.find(text)), pressed = (e.textContent || e.ariaLabel || '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 60);
    if (e.matches(':disabled')) throw new Error(`"${pressed}" is switched off`);
    const others = [...document.querySelectorAll('#root :is(button, a, label, h1, h2)')].filter((x) => !e.contains(x) && x.checkVisibility()).map((x) => ({ x, at: x.getBoundingClientRect() }));
    e.click();
    await this.held.settle();
    const moved = others.filter(({ x }) => x.isConnected).map(({ x, at }) => { const r = x.getBoundingClientRect(); return { x, by: [Math.round(r.left - at.left), Math.round(r.top - at.top)] }; }).filter(({ by }) => Math.abs(by[0]!) + Math.abs(by[1]!) > 1);
    return { pressed, ...(moved.length && { moved: `${moved.length} things, ${moved.slice(0, 3).map(({ x, by }) => `${nameOf(x)} by ${by.join()}`).join('; ')}` }) };
  }

  readonly orders: Orders = {
    wait: { opts: '', run: ([secs = '1']) => this.wait(num(secs, 1)) },
    page: { opts: 'veh sp tab', run: ([name = 'menu'], o) => this.page(name, o) },
    click: { opts: '', run: (_, __, rest) => this.click(rest.replaceAll('"', '')) },
  };
}
