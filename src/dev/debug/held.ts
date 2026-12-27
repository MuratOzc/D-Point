import type * as THREE from 'three';
import { Rng } from '../../core/math.ts';
import type { VehicleId } from '../../core/types/ids.ts';
import type { ControlInput } from '../../core/types/input.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { SimEvent } from '../../core/types/events.ts';
import { fielded, getDef } from '../../content/index.ts';
import type { Game } from '../../play/Game.ts';
import { store } from '../../play/store.ts';
import { getModel } from '../../view/vehicles/index.ts';
import type { Hangar } from '../../view/scenes/hangar.ts';
import { hush, whenIdle } from '../../view/xray/gpu.ts';
import { TICK } from '../../battle/match/index.ts';
import type { Core } from '../../battle/match/core.ts';
import type { SoloSession } from '../../battle/solo.ts';
import type { GameMap } from '../../world/map.ts';
import { PageClock } from '../clock.ts';
import { need } from './args.ts';

type Test = (v: VehicleState | null) => unknown;
const HUD_EVERY = 6, PROPS_EVERY = 4, CLOSE = 240, SETTLE = 45, TURNTABLE = 150, DRAWN = 4, HANGAR_MS = 10_000;

export class Held {
  readonly clock = new PageClock();
  readonly game: Game;
  film: ((cam: THREE.PerspectiveCamera) => void) | null = null;
  goal: (() => THREE.Vector3) | null = null;
  helm: ((v: VehicleState, c: ControlInput, dt: number) => void) | null = null;
  head: { yaw: number; pitch: number } | null = null;
  log: { at: number; e: SimEvent }[] = [];
  told = 0;
  dice = new Rng(1);
  seed = 0;
  turn = 0;
  simMs = 0;
  dark = false;
  still = true;
  fresh = true;
  awake = false;
  paged = false;
  pinned = false;
  private coarse = false;
  private readonly parked: IdleRequestCallback[] = [];
  private readonly idle = window.requestIdleCallback.bind(window);
  private dressed: unknown = null;
  private readonly debug: object;

  constructor(game: Game, debug: object) {
    this.game = game;
    this.debug = debug;
    this.park();
    game.battle.autoplay = game.picture.pace.off = true;
    game.picture.queue.on = false;
    Object.defineProperty(game.overlays, 'paused', { get: () => this.still });
    this.mute(game.audio, 'update', 'onEvent', 'collapse', 'ice', 'praise', 'ui');
    const { looking, commands, cameraman, station } = game, look = looking.look.bind(looking), build = commands.build.bind(commands), move = cameraman.move.bind(cameraman), hud = game.hudOverlay, draw = hud.draw.bind(hud);
    looking.look = (v, dt) => { if (v && this.goal) this.lay(v, this.goal()); look(v, dt); };
    commands.build = (v, dt) => { const c = build(v, dt); this.helm?.(v, c, dt); return c; };
    cameraman.move = (v, dt, flow) => {
      if (this.head) { const p = station.pilot; p['free'] = true; p['look'].yaw = this.head.yaw; p['look'].pitch = this.head.pitch; }
      move(v, dt, flow);
      this.film?.(game.camera);
    };
    for (const h of [game.hits, game.blindHits, game.replay]) { const update = h.update.bind(h); h.update = (dt) => update(this.stands && (h !== game.replay || this.pinned) ? 0 : dt); }
    const play = game.replay.play.bind(game.replay);
    game.replay.play = (hit) => { this.pinned = false; play(hit); };
    let owed = 0, turn = 0;
    hud.draw = (f) => { owed += this.stands ? 0 : f.dt; if (this.dark && ++turn % HUD_EVERY) return; draw({ ...f, dt: owed }); owed = 0; };
    game.picture.resize();
    requestAnimationFrame((t) => game['frame'](t));
  }

  /** A vehicle's paint must not depend on whether its model was built before. */
  model(id: VehicleId) { getModel(fielded(id, this.map.climate)); this.roll(); }
  roll() { this.dice = new Rng(this.seed ^ Math.imul(this.turn, 0x9e3779b1)); }
  get solo(): SoloSession { return need(this.game.session as SoloSession | null, 'the first order must be map'); }
  private get stands(): boolean { return this.clock.held && this.still; }
  get core(): Core { return this.solo.sim['c']; }
  get map(): GameMap { return this.solo.map; }
  get me(): VehicleState | null { return this.game.vehicle; }
  get mine(): VehicleState { return need(this.me, 'you have no vehicle: veh <id>'); }
  /** What the game prepares in spare moments waits here while a map loads. */
  park() { window.requestIdleCallback = (f) => this.parked.push(f); }
  unpark() { window.requestIdleCallback = this.idle; for (const f of this.parked.splice(0)) this.idle(f); }
  async prepared() { this.unpark(); hush(false); await new Promise<void>((r) => { whenIdle(r); }); }
  private mute<T extends object>(o: T, ...names: (keyof T)[]) {
    for (const n of names) { const f = (o[n] as (...a: unknown[]) => unknown).bind(o); o[n] = ((...a: unknown[]) => (this.dark ? undefined : f(...a))) as T[typeof n]; }
  }
  private lay(v: VehicleState, at: THREE.Vector3) {
    const { game } = this;
    if (getDef(v.defId).kind === 'air') game.station.pilot['path'].reset(game.station.aimDir.copy(at).sub(v.pos).normalize()); else game.station.lookDir.copy(at).sub(game.camera.position).normalize();
  }
  step(ms?: number) {
    const st = this.game.battle.stage;
    if (st && st !== this.dressed) {
      this.dressed = st;
      this.mute(st.post, 'render');
      this.mute(st.sky, 'update');
      this.mute(st.terrain, 'update');
      const { fleet, props } = st, sync = fleet.sync.bind(fleet), update = props.update.bind(props);
      let owed = 0, turn = 0;
      fleet.sync = (s, cam, q, view, mine, told, dt) => sync(s, cam, q, view, mine, told, this.awake ? TICK : dt);
      props.update = (cam, dt, r, v) => {
        if (this.dark && this.still) return;
        owed += dt;
        if (this.coarse && ++turn % PROPS_EVERY) return;
        update(cam, owed, r, v);
        owed = 0;
      };
    }
    this.clock.step(ms);
  }
  async run(secs: number, until: Test | null = null) {
    if (!this.clock.held) return this.live(secs, until);
    const n = Math.round(secs / TICK), { clock } = this, w = this.solo.world, from = w.time;
    let i = 0, met = false, t = clock.wall(), told = false;
    const leave = store.subscribe(() => { told = true; });
    this.dark = true;
    this.still = false;
    try {
      for (; i < n && !(until && (met = !!until(this.me))); i++) {
        this.coarse = i < n - CLOSE;
        this.step();
        if (told || clock.wall() - t > 150) { told = false; await new Promise((r) => { setTimeout(r); }); t = clock.wall(); }
      }
    } finally { leave(); this.dark = this.coarse = false; this.still = true; }
    if (i && w.time === from && this.game.session?.world === w) throw new Error(`the battle did not move in ${i} frames${this.lost}`);
    this.solo['smoother']?.restore();
    return { ran: Math.round(i * TICK * 1000) / 1000, met };
  }
  /** Frames for what a hand does: the battle moves with them, a menu only draws. */
  async beat(ticks: number) {
    const { screen, escOpen } = store.get(), battle = screen === 'battle' && !escOpen && !!this.game.session;
    if (!this.clock.held) { for (let i = 0; i < ticks; i++) await this.clock.breathe(); return; }
    this.dark = true;
    this.still = !battle;
    try { for (let i = 0; i < ticks; i++) { this.step(); await new Promise((r) => { setTimeout(r); }); } } finally { this.dark = false; this.still = this.fresh = true; }
    if (battle) this.solo['smoother']?.restore();
  }
  /** A battle on a server goes on by itself: here seconds are seconds. */
  private async live(secs: number, until: Test | null) {
    const from = this.clock.wall();
    let met = false;
    while (this.clock.wall() - from < secs * 1000 && !(until && (met = !!until(this.me)))) await this.clock.breathe();
    return { ran: Math.round(this.clock.wall() - from) / 1000, met };
  }
  /** Lets go of the clock for a battle that a server runs. */
  online() { this.unpark(); this.clock.go(); this.still = false; this.dark = false; this.paged = false; }
  private get lost(): string { return this.game.picture.renderer.getContext().isContextLost() ? ': the graphics card has dropped the page, order reload' : ''; }
  /** Props near the edge of two levels of detail keep the one they came with; a picture shall not depend on the way the camera came. */
  private level() { const s = this.game.battle.stage!.props['structures']; for (const it of s['items']) { it.step = -1; it.dim = false; } s['due'].fill(0); }
  async picture() {
    const st = this.game.battle.stage, { fresh } = this, { screen } = store.get();
    if (screen === 'loading' && !this.paged) throw new Error('only the loading screen is up: map or page first, or the last map failed');
    if (st && !this.clock.held) { for (let i = 0; i < DRAWN; i++) await this.clock.breathe(); return; }
    if (!st) { if (!this.paged) throw new Error('no battle and no page: map or page first'); await this.hangar(); await this.settle(); return; }
    if (fresh) { this.dark = true; const n = screen === 'deploy' || screen === 'results' ? TURNTABLE : SETTLE; for (let i = 0; i < n; i++) this.step(); this.dark = false; this.level(); }
    for (let i = 0; i < 90; i++) {
      this.step(fresh ? undefined : 0);
      await this.clock.breathe();
      if (i >= (fresh ? DRAWN : 0) && !st.props['houses']['waiting'] && !st.sky['reader'].busy) break;
    }
    this.fresh = false;
    await this.settle();
  }
  blank() {
    const { game } = this, cv = new OffscreenCanvas(48, 27), c = cv.getContext('2d', { willReadFrequently: true })!;
    if (!game.battle.stage || !this.clock.held) return null;
    this.step(0);
    c.drawImage(game.picture.renderer.domElement, 0, 0, 48, 27);
    const { data } = c.getImageData(0, 0, 48, 27);
    for (let i = 4; i < data.length; i++) if (Math.abs(data[i] - data[i % 4]) > 2) return null;
    return `the 3D picture is one flat colour (${data.slice(0, 3).join()})${this.lost}`;
  }
  async settle() {
    const late = [...document.images].filter((i) => !i.complete && i.loading !== 'lazy').map((i) => i.decode().catch(() => {}));
    await Promise.race([Promise.all([document.fonts.ready, ...late]), new Promise((r) => { setTimeout(r, 5000); })]);
    for (let i = 0; i < 6; i++) {
      await this.clock.breathe();
      const list = document.getAnimations().filter((a) => a.playState !== 'finished' && Number.isFinite(a.effect?.getComputedTiming().endTime));
      if (!list.length) return;
      for (const a of list) a.finish();
    }
  }
  async filmed(ticks: number) {
    this.solo;
    this.still = false;
    try { for (let i = 1; i <= ticks; i++) { this.dark = i < ticks; this.step(); } } finally { this.dark = false; this.still = true; }
    for (const a of document.getAnimations()) { a.pause(); a.currentTime = Number(a.currentTime ?? 0) + ticks * TICK * 1000; }
    await this.clock.breathe();
  }
  nap(ms: number) { return new Promise<void>((r) => { setTimeout(r, ms); }); }
  redraw() { if (this.clock.held && this.game.battle.stage && store.get().screen === 'battle') this.step(0); }
  private async hangar() {
    const h = (this.game.pad.menu as { hangar?: Hangar | null } | null)?.hangar, t0 = this.clock.wall();
    if (!h) return;
    await this.nap(30);
    const busy = () => { const { orbit: o, offset: f } = h['orbit'] as unknown as { orbit: Record<string, number>; offset: Record<string, number> }; return h['raf'] && h['goal'].id && (h['goal'].id !== h['def']?.id || h['goal'].mode !== h['mode'] || h['next'] || h['fade'] > 0 || h['reveal'] < 1 || Math.abs(o.vZoom! - o.zoom!) + Math.abs(o.vPitch! - o.pitch!) + Math.abs(f.vx! - f.x!) + Math.abs(f.vy! - f.y!) > 0.004); };
    while (busy() && this.clock.wall() - t0 < HANGAR_MS) { for (let i = 0; i < 4; i++) h['frame'](0.05, 17); await this.clock.breathe(); }
  }
  stop() {
    this.game.picture['last'] = this.clock.hold();
    this.still = true;
    this.solo['acc'] = 0;
    this.solo['smoother']?.restore();
  }
  expression(text: string): (v: VehicleState | null) => unknown {
    const f = new Function('d', 'g', 's', 'w', 'v', `return (${text})`) as (...a: unknown[]) => unknown;
    return (v) => f(this.debug, this.game, this.game.session, this.game.session?.world, v);
  }
}
