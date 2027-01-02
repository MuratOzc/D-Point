import { PerspectiveCamera } from 'three';
import { AudioEngine } from '../sound/index.ts';
import { handheld } from '../core/handheld.ts';
import { clamp, damp } from '../core/math.ts';
import type { VehicleId, MapId, Team } from '../core/types/ids.ts';
import type { SpawnOptions } from '../core/types/input.ts';
import type { VehicleState } from '../core/types/state.ts';
import type { WeatherPlan } from '../core/types/weather.ts';
import { getDef } from '../content/index.ts';
import type { InviteLink, NewLobby } from '../net/client.ts';
import { quickest } from '../net/battles.ts';
import type { Wish } from '../net/sides.ts';
import { occlusion } from '../view/gpu/occlusion.ts';
import type { Graphics, Step } from '../view/gpu/quality.ts';
import type { PostParams } from '../view/post/index.ts';
import { ahead } from '../view/prepare/ahead.ts';
import { HitCam, type Use } from '../view/scenes/hitcam.ts';
import { Muster } from '../view/scenes/muster.ts';
import { shelterUnder } from '../view/env/sky/hulls.ts';
import { Overlook } from '../view/scenes/overlook.ts';
import { thermalUniform } from '../view/vehicles/kit.ts';
import { hush, whenIdle } from '../view/xray/gpu.ts';
import { HitClock } from '../view/xray/turn.ts';
import { Cameraman } from './camera/cameraman.ts';
import { Drop } from './camera/drop.ts';
import { Film } from './camera/film.ts';
import { guard } from './guard.ts';
import { Display } from './hud/display.ts';
import { HudOverlay } from './hud/index.ts';
import { Commands } from './input/commands.ts';
import { Input } from './input/Input.ts';
import { Looking } from './input/looking.ts';
import { Overlays } from './input/overlays.ts';
import { Pad } from './input/pad/Pad.ts';
import { Presses } from './input/presses.ts';
import { Life } from './life.ts';
import { autoplay } from './session/autoplay.ts';
import { foresee } from './session/foresee.ts';
import { Battle } from './session/battle.ts';
import { watchForClosing } from './session/closed.ts';
import { Launch } from './session/launch.ts';
import { News } from './session/news.ts';
import { Online } from './session/online.ts';
import { watchReports, type Reporter } from './report/index.ts';
import { Slowness, noteSlow } from './slowness.ts';
import { Picture } from './stage/picture.ts';
import { Rescue } from './stage/rescue.ts';
import type { Stage } from './stage/stage.ts';
import { APART, Station } from './station.ts';
import { store, type Settings } from './store.ts';
import { watchTouch } from './touch/gate.ts';
import { Tuning } from './tuning.ts';

export class Game {
  readonly audio = new AudioEngine();
  readonly battle = new Battle();
  readonly picture: Picture;
  readonly hudOverlay: HudOverlay;
  readonly hits: HitCam;
  readonly blindHits = new HitClock();
  readonly replay: HitCam;
  readonly input: Input;
  readonly muster: Muster;
  readonly overlook = new Overlook();
  readonly drop = new Drop();
  readonly station: Station;
  readonly commands: Commands;
  readonly overlays: Overlays;
  readonly life: Life;
  readonly looking: Looking;
  readonly cameraman: Cameraman;
  readonly display: Display;
  readonly presses: Presses;
  readonly pad: Pad;
  readonly launch: Launch;
  readonly online: Online;
  readonly news: News;
  readonly tuning: Tuning;
  readonly rescue: Rescue;
  private readonly slowness = new Slowness();
  private readonly reporter: Reporter;

  constructor(canvas: HTMLCanvasElement, hudCanvas: HTMLCanvasElement) {
    watchForClosing(canvas);
    const { audio, battle, blindHits } = this;
    const picture = this.picture = new Picture(canvas, battle), { camera } = picture;
    const hud = this.hudOverlay = new HudOverlay(hudCanvas);
    hud.onPraise = (level) => audio.praise(level);
    hud.onPress = (how) => audio.ui(how);
    whenIdle(() => { hud.rehearse(); });
    const xray = (use: Use) => { const c = document.createElement('canvas'); document.body.append(c); return new HitCam(c, use); };
    const hits = this.hits = xray('hit');
    hits.listener = blindHits.listener = hud.losses;
    this.replay = xray('replay');
    const filmed = xray('film'), film = new Film(filmed, audio, new PerspectiveCamera());
    const input = this.input = new Input(canvas), muster = this.muster = new Muster(canvas);
    const station = this.station = new Station(battle, input), commands = this.commands = new Commands(battle, station, input);
    const overlays = this.overlays = new Overlays(input, battle, hits, hud);
    const life = this.life = new Life({ battle, station, commands, input, overlays, picture, muster, hud, audio, film, overlook: this.overlook, drop: this.drop });
    const looking = this.looking = new Looking(battle, station, input, overlays, life, camera);
    const cameraman = this.cameraman = new Cameraman(camera, { battle, station, commands, life, input, muster, overlook: this.overlook, drop: this.drop });
    const display = this.display = new Display({ battle, station, life, input, camera, hud, hits, blindHits, drop: this.drop });
    this.presses = new Presses({ battle, station, commands, input, overlays, looking, life, display, camera, drop: this.drop });
    const pad = this.pad = new Pad({ battle, station, input, overlays, camera, audio, isMine: (id) => life.isMine(id) });
    const launch = this.launch = new Launch({ battle, picture, audio, hud, display, station, life, muster, input });
    this.online = new Online(launch);
    const news = this.news = new News({ battle, station, life, cameraman, launch, audio, hud, hits, blindHits, pad });
    const tuning = this.tuning = new Tuning({ battle, picture, launch, audio, input });
    this.rescue = new Rescue({ battle, picture, launch, life, commands, input, overlays, news, tuning, audio, hud, xrays: [hits, this.replay, filmed] });
    this.reporter = watchReports(battle, picture);
    addEventListener('resize', () => picture.refit());
    addEventListener('pointerdown', () => audio.resume());
    this.tuning.apply();
    watchTouch(this);
  }

  async boot() {
    const { picture, tuning } = this, p = new URLSearchParams(location.search);
    picture.resize();
    requestAnimationFrame((t) => this.frame(t));
    if (p.get('auto') === 'solo') await autoplay(p, this);
    else whenIdle(() => { void tuning.start().then(() => { const { era, map } = store.get().solo; ahead(picture.renderer, picture.quality, era, map); foresee(picture, this.battle); }); });
    (window as unknown as { ready: boolean }).ready = true;
  }

  get session() { return this.battle.session; }
  get vehicle() { return this.battle.vehicle; }
  get camera() { return this.picture.camera; }
  get hudFrame() { return this.display.frame; }
  get lobby() { return this.online.lobby; }
  setSettings(patch: Partial<Settings>) { this.tuning.set(patch); }
  setPreset(p: 'auto' | Step) { this.tuning.setPreset(p); }
  setGraphics(patch: Partial<Graphics>) { this.tuning.setGraphics(patch); }
  startSolo(id?: MapId, weather?: WeatherPlan) { return this.launch.startSolo(id, weather); }
  startDrill(id: VehicleId) { return this.launch.startDrill(id); }
  leave(toMenu = true) { this.launch.leave(toMenu); }
  goOnline() { this.online.connect(); }
  joinLobby(id: string, side?: Wish) { return this.online.join(id, side); }
  createLobby(o: NewLobby) { return this.online.create(o); }
  quickJoin() { const b = quickest(store.get().lobbies); return b ? this.online.join(b.id) : Promise.resolve(); }
  joinInvite(link: InviteLink) { return this.online.accept(link); }
  chooseTeam(side: Team) { return this.session?.chooseSide(side) ?? null; }
  kick(playerId: string) { this.online.kick(playerId); }
  vote(map: MapId) { this.session?.vote(map); }
  spawn(id: VehicleId, opts: SpawnOptions) { return this.life.spawn(id, opts); }
  takeOver(vehicleId: number) { return this.life.takeOver(vehicleId); }
  resume() { this.overlays.resume(); }
  bail() { this.session?.act({ type: 'bail' }); store.set({ escOpen: false }); }
  rideAlong() { this.life.rideAlong(); }
  playKillCam() { this.life.playKillCam(); }
  playDeathReplay() {
    const r = store.get().lastDeath;
    if (r) this.replay.play(r);
  }

  private frame(now: number) {
    requestAnimationFrame((t) => this.frame(t));
    const { battle, picture, station, life, audio, launch, rescue } = this, { camera, pace, quality } = picture, passed = picture.secondsSinceLast(now);
    if (passed === null) return;
    const began = performance.now();
    const dt = clamp(passed, 0, 0.1);
    hush(store.get().screen === 'battle' && !store.get().mending);
    // Before the battle is read: a button can leave it.
    this.pad.update(dt);
    const s = battle.session, st = battle.stage;
    if (!s) return;
    if (!st?.linked || picture.lost) { if (launch.stageless) rescue.carry(passed); return; }
    rescue.catchUp();
    const { paused } = this.overlays, v = battle.vehicle, flow = paused ? 0 : dt;
    guard(() => this.looking.look(v, dt));
    if (!paused) guard(() => {
      s.setInput(this.commands.next(v, dt, life.filming));
      s.update(s.mode === 'online' ? clamp(passed, 0, 0.5) : dt);
    });
    guard(() => audio.setPaused(paused));
    guard(() => st.fleet.sync(s, camera, quality, station.view, battle.me?.vehicleId ?? -1, this.hudOverlay.feeds, flow));
    for (const e of s.drainEvents()) {
      this.news.tell(e);
      if (e.t === 'phase' && e.phase === 'warmup' && s.mode === 'solo') { void this.launch.restage(); return; }
    }
    this.filmed(() => { life.track(); life.advanceFilm(flow); });
    const live = battle.vehicle;
    pace.tick(now);
    if (!battle.autoplay) this.watchPace(now, paused);
    picture.resize();
    this.filmed(() => this.cameraman.move(live, dt, flow));
    guard(() => { occlusion.update(camera); st.fleet.hide(s.world, battle.me?.vehicleId ?? -1); });
    this.draw(st, live, dt, flow);
    guard(() => this.drawInsets(dt));
    this.filmed(() => this.display.draw(live, dt, quality.tier === 'low' && !handheld()));
    picture.queue.mark();
    this.reporter.frame(now, performance.now() - began, pace.gpuMs, this.fighting(paused));
  }
  private filmed(job: () => void) { guard(job, () => this.life.dropFilm()); }

  private fighting(paused: boolean) { const { screen, changing } = store.get(); return screen === 'battle' && !paused && !changing && !document.hidden; }
  private watchPace(now: number, paused: boolean) {
    const { graphics } = store.get().settings, { programs } = this.picture.renderer.info;
    const fps = this.slowness.tick(now, { cap: graphics.cap, programs: programs?.length ?? 0, fighting: this.fighting(paused) });
    if (fps !== null) noteSlow(fps);
  }
  private draw(st: Stage, live: VehicleState | null, dt: number, flow: number) {
    const { picture, station, life, audio } = this, { camera, renderer, pace, queue } = picture, { view } = station, { film } = life, { world } = this.session!;
    const def = live && getDef(live.defId), thermal = station.thermal && view === 'sight' && def?.kind === 'ground' ? def.optics.thermal : 0;
    thermalUniform.value = thermal ? 1 : 0;
    st.sky.indoors = view === 'cockpit';
    st.sky.haze = view === 'bombsight' ? 0.3 : 1;
    st.sky.pace = film.pace;
    const rider = APART.has(view) ? null : (live ?? (view === 'ride' ? life.seen : null));
    if (rider) st.sky.velocity.copy(rider.vel); else st.sky.velocity.set(0, 0, 0);
    guard(() => {
      shelterUnder(world.vehicles.values(), camera.position);
      st.sky.update(camera, dt, queue.depth);
      st.terrain.update(camera, dt);
      st.terrain.ice?.update(camera, flow, world.vehicles.values());
      life.foresee(camera);
      st.props.update(camera, dt, renderer, world.vehicles.values());
    });
    this.filmed(() => st.fx.update(flow * film.pace, camera, film.world(world), st.rigs, st.sky.sunDir, live));
    guard(() => audio.update(dt, camera, world, live?.id ?? null, view === 'cockpit' || view === 'sight' || view === 'bombsight'));
    life.hurt = damp(life.hurt, 0, 1.4, dt);
    const inSight = view === 'sight' || view === 'binocular', body = APART.has(view) ? null : live, g = body?.gEffect ?? 0;
    const post: PostParams = { thermal, scope: !inSight ? 0 : view === 'sight' && def?.era === 'modern' ? 0.4 : 1, g: Math.sign(g) * Math.abs(g) ** 1.7 * 0.85, hurt: body ? life.hurt : 0, flash: st.fx.flash, speed: body?.vel.length() ?? 0, glass: inSight || view === 'cockpit' ? st.sky.glass : 0, cabin: view === 'cockpit' };
    pace.begin();
    this.filmed(() => st.post.render(dt, post));
    pace.end();
    this.filmed(() => film.draw(camera));
  }

  private drawInsets(dt: number) {
    const { hits, blindHits, life } = this;
    if (life.inBattle) { hits.update(dt); blindHits.update(dt); } else { hits.stop(); blindHits.stop(); }
    this.replay.update(dt);
  }
}
