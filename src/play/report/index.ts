import type { GameSession } from '../../battle/session.ts';
import { handheld } from '../../core/handheld.ts';
import { FAULTS_MAX, plainFault, type Device, type Report } from '../../net/report.ts';
import { randomId } from '../../net/person.ts';
import { store, type Screen } from '../store.ts';
import type { Picture } from '../stage/picture.ts';
import type { Battle } from '../session/battle.ts';
import { browserOf, cardOf, systemOf } from './device.ts';
import { Meter } from './meter.ts';

declare const GAME_VERSION: string;
const version = typeof GAME_VERSION === 'undefined' ? 'development' : GAME_VERSION;
const KEY = 'hulldown.report', LOOK_MS = 1000, SAVE_EVERY = 10, DEAD_MS = 25_000, LEAST_S = 20;

interface Tally { session: GameSession; time: number; meter: Meter; vehicles: number; loadS: number | null; }
interface Draft { id: string; saved: number; report: Report; }
export interface ReporterParts { battle: Pick<Battle, 'session' | 'autoplay'>; picture: Pick<Picture, 'size' | 'quality'>; device: Device; send: (text: string) => void; keep: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>; }

/** Tells how the game runs, but only for a player who has said yes. */
export class Reporter {
  private readonly o: ReporterParts;
  private readonly id = randomId(4);
  private tally: Tally | null = null;
  private faults: string[] = [];
  private lost = 0;
  private looks = 0;
  private saved = 0;
  private screen: Screen = store.get().screen;
  private hidden = false;
  private loading: { at: number; hidden: boolean } | null = null;
  private loadS: number | null = null;

  constructor(o: ReporterParts) { this.o = o; }

  private get on() { return store.get().settings.reports === 'on' && !this.o.battle.autoplay; }
  frame(now: number, workMs: number, gpuMs: number, fighting: boolean): void {
    const { tally } = this;
    if (!tally || tally.session !== this.o.battle.session) return;
    if (fighting) tally.meter.frame(now, workMs, gpuMs); else tally.meter.skip();
  }
  fault(e: unknown): void {
    if (this.faults.length >= FAULTS_MAX) return;
    const [head = '', ...stack] = (e instanceof Error ? e.stack ?? e.message : String(e)).split('\n'), said = e instanceof Error && !head.includes(e.message) ? `${e.name}: ${e.message} ${head}` : head;
    const text = plainFault(`${said} ${stack.find((s) => /^\s*at |@/.test(s)) ?? ''}`);
    if (text && !/^Script error\.?$/.test(text) && !this.faults.includes(text)) this.faults.push(text);
  }
  loss(): void { this.lost++; }

  turned(screen: Screen, now: number): void {
    if (screen === this.screen) return;
    if (this.screen === 'loading' && this.loading) this.loadS = this.loading.hidden || (screen !== 'deploy' && screen !== 'battle') ? null : Math.round((now - this.loading.at) / 1000);
    this.loading = screen === 'loading' ? { at: now, hidden: false } : null;
    this.screen = screen;
  }
  look(): void {
    const { session } = this.o.battle, { tally: t } = this;
    if (t && (t.session !== session || t.session.world.time < t.time || t.session.world.phase === 'ended')) this.finish(t.session === session && t.session.world.phase === 'ended' ? 'over' : 'left');
    if (!this.on) { this.drop(); return; }
    if (!this.tally && session && session.world.phase !== 'ended' && this.screen !== 'loading') { this.tally = { session, time: 0, meter: new Meter(), vehicles: 0, loadS: this.loadS }; this.loadS = null; }
    if (!this.tally) return;
    this.tally.time = this.tally.session.world.time;
    this.tally.vehicles = Math.max(this.tally.vehicles, this.tally.session.world.vehicles.size);
    if (++this.looks % SAVE_EVERY === 0 && !this.hidden) this.save('cut');
  }
  show(): void { this.hidden = false; }
  hide(): void {
    this.hidden = true;
    if (this.loading) this.loading.hidden = true;
    this.tally?.meter.skip();
    if (this.on && this.tally) this.save('left');
  }
  leave(now: number): void {
    if (this.tally) this.finish('left');
    else if (this.on && this.loading) this.send(this.report('loading', Math.round((now - this.loading.at) / 1000)));
    else if (this.on && this.faults.length) this.send(this.report('menu', null));
    this.loading = null;
  }
  /** What a page that died left behind. Another window may still be writing it, so it counts only once it stays the same. */
  async recover(wait = DEAD_MS): Promise<void> {
    const was = this.read();
    if (!was) return;
    await new Promise((r) => setTimeout(r, wait));
    const now = this.read(), mine = now !== null && (JSON.parse(now) as Partial<Draft>).id === this.id;
    if (!this.on || (now !== was && !mine)) return;
    if (!mine) this.wipe();
    try { this.o.send(JSON.stringify((JSON.parse(was) as Draft).report)); } catch { }
  }

  private finish(end: Report['end']) {
    const { tally } = this;
    if (this.on && tally && (tally.meter.seconds >= LEAST_S || this.faults.length || this.lost)) this.send(this.report(end, tally.loadS));
    this.tally = null;
    this.wipe();
  }
  private send(r: Report) { this.o.send(JSON.stringify(r)); this.faults = []; this.lost = 0; }
  private drop() { if (this.tally) { this.tally = null; this.wipe(); } this.faults = []; this.lost = 0; if (store.get().settings.reports === 'off' && this.read()) this.wipe(); }
  private report(end: Report['end'], loadS: number | null): Report {
    const { tally: t } = this, { picture, device } = this.o, { settings: { graphics: g }, battlefield } = store.get(), s = t?.session, m = t?.meter, { drawn, window } = picture.size, mega = ([w, h]: [number, number]) => Math.round((w * h) / 1e5) / 10;
    return {
      ...device, version, end, map: s ? s.world.mapId : end === 'loading' ? battlefield : null, mode: s ? (s.drill ? 'drill' : s.mode) : null, weather: s ? s.world.weather.kind : null, vehicles: t ? t.vehicles : null,
      quality: picture.quality.phone ? 'phone' : picture.quality.tier, choice: g.preset === 'auto' || g.preset === 'custom' ? g.preset : 'set', cap: g.cap, window: mega(window), drawn: mega(drawn),
      minutes: Math.round((m?.seconds ?? 0) / 60), fps: m?.fps ?? null, low: m?.low ?? null, freezes: m?.freezes ?? 0, workMs: m?.workMs ?? null, gpuMs: m?.gpuMs ?? null, loadS, lost: this.lost, faults: this.faults,
    };
  }
  private save(end: Report['end']) { try { this.o.keep.setItem(KEY, JSON.stringify({ id: this.id, saved: ++this.saved, report: this.report(end, this.tally!.loadS) } satisfies Draft)); } catch { } }
  private read() { try { return this.o.keep.getItem(KEY); } catch { return null; } }
  private wipe() { try { this.o.keep.removeItem(KEY); } catch { } }
}

export function watchReports(battle: Battle, picture: Picture): Reporter {
  const { userAgent, maxTouchPoints } = navigator, canvas = picture.renderer.domElement;
  const r = new Reporter({ battle, picture, keep: localStorage, send: (text) => { if (import.meta.env.PROD) navigator.sendBeacon('/report', text); }, device: { card: cardOf(picture.adviser.card), browser: browserOf(userAgent), system: systemOf(userAgent, maxTouchPoints), phone: handheld() } });
  addEventListener('error', (e) => { if (e.error || e.message) r.fault(e.error ?? e.message); });
  addEventListener('unhandledrejection', (e) => r.fault(e.reason));
  canvas.addEventListener('webglcontextlost', () => { if (!document.hidden) r.loss(); });
  store.subscribe(() => r.turned(store.get().screen, performance.now()));
  document.addEventListener('visibilitychange', () => { if (document.hidden) r.hide(); else r.show(); });
  addEventListener('pagehide', () => r.leave(performance.now()));
  setInterval(() => r.look(), LOOK_MS);
  void r.recover();
  return r;
}
