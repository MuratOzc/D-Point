import type { SimEvent } from '../../core/types/events.ts';
import { handheld } from '../../core/handheld.ts';
import type { AudioEngine } from '../../sound/index.ts';
import { lower } from '../../view/gpu/pace.ts';
import { phone } from '../../view/gpu/phone.ts';
import { preset, qualityOf, type Quality, type Step } from '../../view/gpu/quality.ts';
import { ahead } from '../../view/prepare/ahead.ts';
import { forgetCard, forgetWorkshop } from '../../view/prepare/forget.ts';
import type { HitCam } from '../../view/scenes/hitcam.ts';
import { hearGpu, restGpu } from '../../view/xray/gpu.ts';
import { guard, report } from '../guard.ts';
import type { HudOverlay } from '../hud/index.ts';
import type { Commands } from '../input/commands.ts';
import type { Input } from '../input/Input.ts';
import type { Overlays } from '../input/overlays.ts';
import type { Life } from '../life.ts';
import type { Battle } from '../session/battle.ts';
import type { Launch } from '../session/launch.ts';
import type { News } from '../session/news.ts';
import { store, type Screen } from '../store.ts';
import type { Tuning } from '../tuning.ts';
import { Losses } from './losses.ts';
import type { Picture } from './picture.ts';

const LOOK_MS = 250, LAND = new Set<SimEvent['t']>(['crater', 'ruins', 'prop']), HALLS = new Set<Screen>(['menu', 'solo', 'online', 'hangar']);
const NAMES: Record<Step, string> = { phone: 'Phone', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };
export function easier(q: Pick<Quality, 'phone' | 'tier'>, small: boolean): Step | null {
  if (q.phone) return null;
  return q.tier === 'low' ? (small ? 'phone' : null) : lower(q.tier);
}
const visible = () => new Promise<void>((r) => {
  const look = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', look); r(); };
  document.addEventListener('visibilitychange', look);
  look();
});

export interface RescueParts { battle: Battle; picture: Picture; launch: Launch; life: Life; commands: Commands; input: Input; overlays: Overlays; news: News; tuning: Tuning; audio: AudioEngine; hud: HudOverlay; xrays: readonly HitCam[]; }

/** Brings the picture back after the browser has taken the graphics card away. The battle and the workshop (hangar and X-ray) each have a context, and either can go alone. */
export class Rescue {
  private readonly parts: RescueParts;
  private readonly battle = new Losses();
  private readonly workshop = new Losses();
  private readonly timers = { battle: 0, workshop: 0 };
  private run = 0;
  private kept: SimEvent[] = [];

  constructor(parts: RescueParts) {
    this.parts = parts;
    const canvas = parts.picture.renderer.domElement;
    canvas.addEventListener('webglcontextlost', () => this.lost());
    canvas.addEventListener('webglcontextrestored', () => { this.back().catch(report); });
    hearGpu((back) => { if (back) this.workshopBack().catch(report); else this.workshopLost(); });
  }

  private wait(who: 'battle' | 'workshop', late: () => void) {
    clearInterval(this.timers[who]);
    this.timers[who] = window.setInterval(() => { if (this[who].overdue(Date.now(), !document.hidden)) { clearInterval(this.timers[who]); late(); } }, LOOK_MS);
  }

  private lost() {
    const { launch, life, input } = this.parts;
    this.run++;
    this.kept = [];
    this.battle.lost(Date.now());
    guard(() => { life.dropFilm(); });
    launch.halt();
    input.release();
    if (this.battle.spent) this.giveUp();
    else { store.set({ mending: true }); this.wait('battle', () => this.giveUp()); }
  }
  private giveUp() {
    store.set({ mending: false, pictureLost: true });
    this.parts.overlays.openMenu();
  }
  private async back() {
    const { picture, launch, tuning, battle } = this.parts, run = this.run, { spent, again } = this.battle, mine = () => run === this.run;
    clearInterval(this.timers.battle);
    await visible();
    if (!mine()) return;
    picture.renew();
    tuning.apply();
    const toast = !spent && again ? this.ease() : null;
    forgetCard(picture.renderer);
    launch.free();
    if (spent) return;
    store.set({ mending: true, pictureLost: false });
    if (battle.session || launch.opening) await launch.resume();
    else ahead(picture.renderer, picture.quality, store.get().solo.era);
    if (mine()) store.set({ mending: false, ...(toast && { toast }) });
  }
  private ease(): string | null {
    const { picture } = this.parts, { settings } = store.get(), { graphics } = settings, step = easier(picture.quality, handheld());
    if (!step) return null;
    const less = { ...preset(step, picture.large), preset: graphics.preset === 'auto' ? 'auto' as const : step, brightness: graphics.brightness, cap: graphics.cap };
    picture.quality = qualityOf(less);
    phone.on = picture.quality.phone;
    store.set({ settings: { ...settings, graphics: less } });
    return `The graphics are now on ${NAMES[step]}, which is easier on the graphics card.`;
  }

  private workshopLost() {
    this.workshop.lost(Date.now());
    for (const x of this.parts.xrays) x.stop();
    if (this.workshop.spent) { restGpu(true); this.closed(); } else { store.set({ hangarOut: true }); this.wait('workshop', () => this.closed()); }
  }
  private closed() { store.set({ hangarOut: false, ...(HALLS.has(store.get().screen) && { pictureLost: true }) }); }
  private async workshopBack() {
    clearInterval(this.timers.workshop);
    if (this.workshop.spent) return;
    const { xrays } = this.parts, n = this.workshop.count;
    await visible();
    if (n !== this.workshop.count) return;
    for (const x of xrays) x.stop();
    forgetWorkshop();
    xrays[0]?.prepare();
    store.set({ hangarOut: false, hangars: store.get().hangars + 1, ...(!store.get().mending && HALLS.has(store.get().screen) && { pictureLost: false }) });
  }

  /** One frame of a battle on a server while there is no stage: it goes on, and what changes the land is told once there is one. */
  carry(dt: number) {
    const { battle, life, commands, audio, hud, picture } = this.parts, s = battle.session, me = battle.me?.vehicleId ?? null;
    if (s?.mode !== 'online') return;
    guard(() => { s.setInput(commands.next(battle.vehicle, dt, life.filming)); s.update(Math.min(dt, 0.5)); });
    if (!battle.stage) this.kept = this.kept.filter((e) => e.t === 'ruins' && e.redraw);
    for (const e of s.drainEvents()) {
      if (LAND.has(e.t)) { this.kept.push(e); continue; }
      guard(() => { audio.onEvent(e, s.world, me); });
      guard(() => { hud.onEvent(e, s); });
    }
    guard(() => { audio.update(dt, picture.camera, s.world, me, false); });
  }
  catchUp() { for (const e of this.kept.splice(0)) this.parts.news.tell(e); }
}
