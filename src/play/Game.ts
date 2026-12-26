import * as THREE from 'three';
import { AudioEngine } from '../sound/index.ts';
import { DEG, clamp, damp, lerp, smooth, v3 } from '../core/math.ts';
import type { AirDef, GroundDef, VehicleDef } from '../core/types/vehicles.ts';
import type { ControlInput, SpawnOptions, Spam } from '../core/types/input.ts';
import type { Era, VehicleId, MapId } from '../core/types/ids.ts';
import type { GameSession } from '../battle/session.ts';
import type { HitReport } from '../core/types/hits.ts';
import type { ShellDef } from '../core/types/weapons.ts';
import type { SimEvent } from '../core/types/events.ts';
import type { VehicleState } from '../core/types/state.ts';
import type { WeatherPlan } from '../core/types/weather.ts';
import { fielded, getDef, roster, startsForward } from '../content/index.ts';
import { footing, rise } from '../battle/ground/footing.ts';
import { DECALS, cleanLook } from '../content/looks.ts';
import { LobbyClient, inviteQuery, type InviteLink, type NetSession, type NewLobby } from '../net/client.ts';
import type { Wish } from '../net/sides.ts';
import { ahead, buildRoster } from '../view/prepare/ahead.ts';
import { PropsView } from '../view/env/props/index.ts';
import { SkyView } from '../view/env/sky/index.ts';
import { registerDynamicShadow, unregisterDynamicShadow } from '../view/env/sky/csm.ts';
import { loadLook } from '../view/env/maps/index.ts';
import { TerrainView } from '../view/env/terrain/index.ts';
import { followTargets } from '../view/gpu/depth.ts';
import { FxSystem } from '../view/fx/index.ts';
import { HitCam, prepareDrawings, type Use } from '../view/scenes/hitcam.ts';
import { HitClock } from '../view/xray/turn.ts';
import { Muster } from '../view/scenes/muster.ts';
import { occlusion } from '../view/gpu/occlusion.ts';
import { Pace, lower, suggest } from '../view/gpu/pace.ts';
import { Queue } from '../view/prepare/queue.ts';
import { PostFX, type PostParams } from '../view/post/index.ts';
import { early, hold, link, prime, ready, type Drawn } from '../view/prepare/programs.ts';
import { QUALITY, isLarge, preset, qualityOf, type Graphics, type Quality, type QualityTier } from '../view/gpu/quality.ts';
import { around } from '../view/vehicles/air/pages.ts';
import { createRig, getModel } from '../view/vehicles/index.ts';
import { thermalUniform, type VehicleRig } from '../view/vehicles/kit.ts';
import { artTexture } from '../view/vehicles/look/decal.ts';
import { loadLeaves, sightline } from '../view/vehicles/look/leaves.ts';
import { loadSkin } from '../view/vehicles/skin.ts';
import { loadMen } from '../view/men/stock.ts';
import { hush, whenIdle } from '../view/xray/gpu.ts';
import { leadPoint } from '../battle/ballistics.ts';
import { sweepVehicle } from '../battle/damage/index.ts';
import { neutralInput, salvoOf } from '../battle/match/index.ts';
import { NUKE, RESTART_S, lastStand } from '../battle/match/consts.ts';
import { SoloSession } from '../battle/solo.ts';
import { isMapId, mapInfo } from '../world/maps/list.ts';
import { canSnow, chosenWeather, weatherFrom } from '../world/weather.ts';
import { createMap, type GameMap } from '../world/map.ts';
import { HudOverlay, type HudFrame, type ScreenPoint, type ViewMode } from './hud/index.ts';
import { AirSight, impactPoint } from './sights/airSight.ts';
import { BombCam } from './camera/bombCam.ts';
import { Bombsight, fallTime } from './sights/bombsight.ts';
import { Feel } from './camera/feel.ts';
import { AGAIN_S, Film, NO_WORDS, plainWords, WRECK_S, type Death, type FilmWords } from './camera/film.ts';
import { FlightView, eyePoint } from './camera/flightView.ts';
import { GLASSES_ZOOM, GroundView, gunPose, type Seat } from './camera/groundView.ts';
import { holdCourse } from './input/holdCourse.ts';
import { RotorHands } from './input/rotorHands.ts';
import { Input } from './input/Input.ts';
import { graspOf, hits, type ActionId } from './input/keys.ts';
import { NukeView } from './camera/nukeView.ts';
import { roundSlots, storeSlots } from './hud/slots.ts';
import { Steering } from './input/steering.ts';
import { store, type ClientState, type Settings } from './store.ts';
import { fetchNeeds } from '../view/prepare/needs.ts';
import { Progress } from './progress.ts';

interface Stage { sky: SkyView; terrain: TerrainView; props: PropsView; fx: FxSystem; post: PostFX; scene: THREE.Scene; rigs: Map<number, VehicleRig>; spares: VehicleRig[]; pool: Map<VehicleId, VehicleRig[]>; }

const UP = new THREE.Vector3(0, 1, 0);
const APART: ReadonlySet<ViewMode> = new Set(['bombsight', 'bombcam', 'nuke', 'killcam']);
const BOMBSIGHT_MIN_M = 90;
const QUEUE_MS = 500, SKIP_S = 1.5, OUT_S = 0.35, DUSK_S = 0.7, LAST_DUSK_S = 0.5;
const FILM_PIXELS: Record<QualityTier, number> = { low: 0.8e6, medium: 1.3e6, high: 2.1e6, ultra: 3.2e6 };
const OUTSIDE_ZOOM = 2.8;
const CRUISE = [-1, 0, 0.25, 0.5, 0.75, 1] as const;
const GONE_S = 20, ASLEEP_S = 60;
const USED_S = 3, EASE_MS = 3000;
const LASER_MS = 900;
const ROUNDS = ['round1', 'round2', 'round3', 'round4'] as const, STORES = ['store1', 'store2', 'store3', 'store4', 'store5'] as const;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3();

export class Game {
  readonly hudOverlay: HudOverlay;
  readonly audio = new AudioEngine();
  readonly lobby = new LobbyClient();
  readonly input: Input;
  readonly hits: HitCam;
  readonly blindHits = new HitClock();
  readonly replay: HitCam;
  readonly muster: Muster;
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.25, 30000);
  private readonly ahead = new THREE.PerspectiveCamera();
  session: GameSession | null = null;
  hudFrame: HudFrame | null = null;
  view: ViewMode = 'orbit';

  private readonly renderer: THREE.WebGLRenderer;
  private stage: Stage | null = null;
  private readonly aimDir = new THREE.Vector3(0, 0, 1);
  private readonly rotor = new RotorHands();
  private readonly pilot = new FlightView();
  private readonly guns = new AirSight();
  private readonly control: ControlInput = neutralInput();
  private readonly lookDir = new THREE.Vector3(0, 0, 1);
  private readonly seat = new GroundView(this.lookDir, this.aimDir, {
    cast: (from, dir, max) => this.rayHit(from, dir, max, this.vehicle?.id ?? -1).dist,
    height: (x, z, y) => this.session!.map.height(x, z, y),
    wall: (from, dir, max) => {
      const hit = this.session!.map.raycastProps(from, dir, max, this.session!.world.destroyed, true);
      return hit && hit.prop.half[1] > 0.9 ? hit.dist : max;
    },
  });
  private readonly bombsight = new Bombsight();
  private readonly bombcam = new BombCam();
  private readonly nuke = new NukeView();
  private readonly film: Film;
  private death: Death | null = null;
  private wound: HitReport | null = null;
  private readonly feel = new Feel();
  private readonly strike = { hit: new THREE.Vector3(), shell: null as ShellDef | null, armed: 0 };
  private before: ViewMode = 'chase';
  private watched = false;
  private shown: ViewMode = 'orbit';
  private flightDist = 30;
  private zoomed = false;
  private near = 1;
  private wide = 62;
  private cruise: NonNullable<HudFrame['cruise']> = 0;
  private readonly steering = new Steering();
  private peering = false;
  private lased: { at: number; was: number | null } | null = null;
  private magnified = 0;
  private thermal = false;
  private throttle = 0.8;
  private easing: { until: number; aim: THREE.Vector3 } | null = null;
  private bailHold = 0;
  private hurt = 0;
  private lastVehicleId: number | null = null;
  private diedAt: number | null = null;
  private remains: VehicleState | null = null;
  private skipFrom = 0;
  private skippedAt: number | null = null;
  private last = 0;
  private frames = 0;
  private fpsAt = 0;
  private quality: Quality;
  private readonly pace: Pace;
  private readonly queue: Queue;
  private readonly noInput = neutralInput();
  private startView: ViewMode | null = null;
  private restaging = false;
  private linked = false;

  constructor(stage: HTMLCanvasElement, hud: HTMLCanvasElement) {
    this.quality = qualityOf(store.get().settings.graphics);
    this.renderer = new THREE.WebGLRenderer({ canvas: stage, antialias: false, powerPreference: 'high-performance', stencil: false, reverseDepthBuffer: true });
    followTargets(this.renderer);
    const corner = this.renderer.getContext().getExtension('WEBGL_provoking_vertex') as { FIRST_VERTEX_CONVENTION_WEBGL: number; provokingVertexWEBGL(mode: number): void } | null;
    corner?.provokingVertexWEBGL(corner.FIRST_VERTEX_CONVENTION_WEBGL);
    this.pace = new Pace(this.renderer);
    this.queue = new Queue(this.renderer.getContext() as WebGL2RenderingContext);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.hudOverlay = new HudOverlay(hud);
    this.hudOverlay.onPraise = (level) => this.audio.praise(level);
    this.hudOverlay.onPress = (how) => this.audio.ui(how);
    whenIdle(() => { this.hudOverlay.rehearse(); });
    const xray = (use: Use) => { const c = document.createElement('canvas'); document.body.append(c); return new HitCam(c, use); };
    this.hits = xray('hit');
    this.hits.listener = this.blindHits.listener = this.hudOverlay.losses;
    this.replay = xray('replay');
    this.film = new Film(xray('film'), this.audio, new THREE.PerspectiveCamera());
    this.input = new Input(stage);
    this.muster = new Muster(stage);
    this.input.onPress = (code, again) => this.press(code, again);
    this.input.onRelease = () => this.setMap('off');
    this.input.grip.onState = (mouse) => store.set({ mouse });
    this.input.grip.onLost = () => {
      if (this.hudOverlay.chatOpen && document.hasFocus()) (document.activeElement as HTMLElement | null)?.blur();
      else if (document.hasFocus() && (store.get().mapMode !== 'off' || performance.now() - this.escaped < 400)) this.setMap('off');
      else this.openMenu();
    };
    this.input.grip.onLeftFull = () => this.setSettings({ fullScreen: false });
    addEventListener('click', () => { if (store.get().settings.fullScreen) void this.input.grip.setFull(true).catch(() => {}); });
    this.lobby.onStatus = (netStatus) => store.set({ netStatus });
    this.lobby.onLobbies = (lobbies) => store.set({ lobbies });
    this.lobby.onBallot = (ballot) => store.set({ ballot });
    this.lobby.onWait = (what, s) => this.wait(what, s);
    this.lobby.onLobby = (l) => {
      const was = store.get().lobby;
      store.set({ lobby: l && { id: l.id, name: l.name, host: l.host, private: l.private, invite: `${l.origin ?? location.origin}${inviteQuery({ lobby: l.id, by: l.me })}`, team: l.side, max: l.max, bots: l.bots }, ...(l?.note && { toast: l.note }) });
      if (l || was) history.replaceState(null, '', l ? `/?join=${l.id}` : '/');
    };
    addEventListener('resize', () => this.refit());
    addEventListener('pointerdown', () => this.audio.resume(), { once: true });
    this.applySettings(store.get().settings);
  }

  private autoplay = false;
  async boot() {
    this.resize();
    requestAnimationFrame((t) => this.frame(t));
    const p = new URLSearchParams(location.search);
    if (p.get('auto') === 'solo') {
      this.autoplay = this.pace.off = true;
      if (p.has('q')) this.quality = QUALITY[p.get('q') as keyof typeof QUALITY];
      const id = isMapId(p.get('map')) ? p.get('map') as MapId : 'valley', seed = Number(p.get('seed') ?? 7);
      store.set({
        callsign: store.get().callsign || 'Commander',
        solo: { map: id, era: (p.get('era') as Era) ?? 'ww2', sleds: p.has('sleds'), countries: p.has('countries'), difficulty: 'regular', own: Math.max(1, Number(p.get('bots') ?? 8)), foes: Number(p.get('foes') ?? p.get('bots') ?? 8), weather: 'changing', daytime: 'afternoon' },
      });
      await this.startSolo(id, seed, weatherFrom(p.get('weather') ?? 'golden', mapInfo(id).climate, seed));
      const veh = p.get('veh') as VehicleId | null;
      if (veh) {
        this.startView = p.get('view') as ViewMode | null;
        const s = this.session!;
        s.world.players.get(s.localPlayerId)!.sp = 3000;
        const err = this.spawn(veh, { point: startsForward(getDef(veh)) ? Number(p.get('point') ?? 1) : 'air', look: cleanLook({ foliage: p.get('foliage'), decal: p.get('decal') }, getDef(veh).kind) });
        if (err) console.warn(`[auto] ${err}`);
      }
    } else whenIdle(() => {
      const { preset } = store.get().settings.graphics;
      if (preset !== 'custom') this.setPreset(preset);
      ahead(this.renderer, this.quality, store.get().solo.era);
    });
    (window as unknown as { ready: boolean }).ready = true;
  }

  applySettings(s: Settings) {
    this.audio.setVolumes({ master: s.master, engines: s.engines, combat: s.combat, ui: s.ui });
    this.audio.setRadio(s.radioVoices);
    const q = qualityOf(s.graphics);
    if (q !== this.quality && !this.autoplay) {
      this.quality = q;
      clearTimeout(this.styling);
      this.styling = window.setTimeout(() => { if (this.session) void this.restyle(this.session); else prime(this.renderer, this.quality, false); }, 350);
    }
    if (!this.autoplay) this.pace.hold(s.graphics.floor, s.graphics.cap);
    this.refit();
  }
  private styling = 0;
  private async restyle(s: GameSession) {
    const q = this.quality;
    prime(this.renderer, q, canSnow(s.map.climate));
    await Promise.all([ready(this.renderer), PropsView.load(s.map as GameMap, q), FxSystem.load(this.renderer, q)]);
    if (this.session !== s || this.quality !== q) return;
    this.buildStage(s);
    if (this.stage) await this.warm(this.stage, s.world.era);
  }
  private get large(): boolean { const ratio = Math.min(devicePixelRatio, 2); return ratio >= 1.3 || isLarge(innerWidth * innerHeight * ratio * ratio); }
  setPreset(p: 'auto' | QualityTier) {
    const { graphics } = store.get().settings, tier = p === 'auto' ? suggest(this.renderer) : p;
    this.pace.reset();
    this.setSettings({ graphics: { ...preset(tier, this.large), preset: p, brightness: graphics.brightness, cap: graphics.cap } });
  }
  setGraphics(patch: Partial<Graphics>) {
    if ('scale' in patch || 'floor' in patch) this.pace.reset();
    this.setSettings({ graphics: { ...store.get().settings.graphics, preset: 'custom', ...patch } });
  }
  get picture(): { drawn: [number, number]; window: [number, number]; fps: number } {
    const c = this.renderer.domElement, ratio = Math.min(devicePixelRatio, 2);
    return { drawn: [c.width, c.height], window: [Math.round(innerWidth * ratio), Math.round(innerHeight * ratio)], fps: this.fps };
  }
  setSettings(patch: Partial<Settings>): void {
    store.set({ settings: { ...store.get().settings, ...patch } });
    if (patch.fullScreen !== undefined) void this.input.grip.setFull(patch.fullScreen).catch(() => {});
    this.applySettings(store.get().settings);
  }
  private readonly progress = new Progress();
  private readonly loadMap = async (id: MapId, seed: number, era: Era) => {
    void fetchNeeds(id, era);
    this.progress.begin();
    store.set({ screen: 'loading', battlefield: id });
    const map = await createMap(id, seed, (label, f) => this.progress.map(label, f));
    this.progress.set('map', 1);
    return map;
  };
  async startSolo(id: MapId = store.get().solo.map, seed = Math.floor(Math.random() * 1e6), weather?: WeatherPlan): Promise<void> {
    this.leave(false);
    const { solo, callsign } = store.get();
    prime(this.renderer, this.quality, canSnow(mapInfo(id).climate));
    const map = await this.loadMap(id, seed, solo.sleds ? 'ww2' : solo.era);
    await this.begin(new SoloSession({ map, era: solo.sleds ? 'ww2' : solo.era, weather: weather ?? chosenWeather(solo.weather, solo.daytime, map.climate, seed), callsign: callsign || 'Commander', own: solo.own, foes: solo.foes, difficulty: solo.difficulty, seed, sleds: solo.sleds, countries: solo.countries }));
  }
  goOnline(): void { void fetchNeeds(); store.set({ screen: 'online' }); this.lobby.connect(store.get().callsign || 'Commander'); }
  async joinLobby(id: string, side: Wish = 'auto') { await this.enter(this.lobby.join(id, this.loadMap, side)); }
  async createLobby(o: NewLobby) { await this.enter(this.lobby.create(o, this.loadMap)); }
  async joinInvite({ lobby, by }: InviteLink) { this.goOnline(); await this.enter(this.lobby.whenOnline().then(() => this.lobby.join(lobby, this.loadMap, 'auto', by))); }
  chooseTeam(side: Wish) { this.lobby.chooseSide(side); }
  kick(playerId: string) { this.lobby.kick(playerId); }
  vote(map: MapId) { this.lobby.vote(map); }
  private async enter(p: Promise<NetSession>) {
    try {
      const s = await p;
      s.onRestart = (next) => { void this.enter(next); };
      s.onLost = (reason) => { this.leave(); store.set({ screen: 'online', toast: reason }); };
      await this.begin(s);
    } catch (e) {
      this.leave();
      store.set({ screen: 'online', loading: null, toast: e instanceof Error ? e.message : 'Could not join' });
    }
  }
  private async begin(session: GameSession): Promise<void> {
    const { graphics } = store.get().settings;
    if (this.pace.strain > 6 && graphics.preset === 'auto') {
      const less: Graphics = { ...preset(lower(this.quality.tier), this.large), preset: 'auto', brightness: graphics.brightness, cap: graphics.cap };
      this.quality = qualityOf(less);
      this.pace.reset();
      store.set({ settings: { ...store.get().settings, graphics: less } });
    }
    if (this.session && this.session !== session) this.session.dispose();
    this.session = session;
    this.audio.setMap(session.map, session.localPlayerId);
    await new Promise((r) => setTimeout(r));
    await Promise.all([loadLook(session.map.id), PropsView.load(session.map as GameMap, this.quality)]);
    this.buildStage(session);
    early(this.renderer, this.stage!.scene);
    for (const d of DECALS) artTexture(d.id);
    await Promise.all([FxSystem.load(this.renderer, this.quality), loadLeaves(), loadSkin(), loadMen(this.quality.levels.textures === 'low'), buildRoster(session.world.era, this.quality, session.map.climate, (f) => this.progress.set('vehicles', f))]);
    if (this.stage) await this.warm(this.stage, session.world.era);
    this.progress.set('graphics', 1);
    prepareDrawings(roster(session.world.era).map((d) => fielded(d.id, session.map.climate)));
    if (this.session !== session) return;
    this.lastVehicleId = this.diedAt = this.death = this.remains = null;
    this.film.stop();
    this.nuke.stop();
    this.hudOverlay.feeds.reset();
    this.view = 'orbit';
    store.set({ lastDeath: null, filmed: false, escOpen: false, rehearsal: !this.vehicle });
    for (let i = 0; i < 6 && !this.vehicle && !document.hidden; i++) await new Promise((r) => { requestAnimationFrame(r); setTimeout(r, 600); });
    if (this.session === session) { this.progress.end(); store.set({ screen: 'deploy', loading: null, rehearsal: false }); }
    else store.set({ rehearsal: false });
  }
  private buildStage(s: GameSession) {
    this.dropStage();
    const scene = new THREE.Scene(), q = this.quality, map = s.map as GameMap;
    const sky = new SkyView(scene, this.renderer, this.camera, s.world, q, map);
    const terrain = new TerrainView(map, q), props = new PropsView(map, q), fx = new FxSystem(map, q);
    scene.add(terrain.group, props.group, fx.group);
    const post = new PostFX(this.renderer, scene, this.camera, q, sky.sunDir);
    this.stage = { sky, terrain, props, fx, post, scene, rigs: new Map(), spares: [], pool: new Map() };
    this.linked = false;
    props.sync(s.world.destroyed, s.world.craters);
    props.onLanded = (at, surface, tonnes) => this.audio.collapse(at, surface, tonnes);
    if (terrain.ice) terrain.ice.onSound = (at, stage, power) => this.audio.ice(at, stage, power);
    for (const c of s.world.craters) terrain.applyCrater(c);
    for (const o of [terrain.group, props.group]) this.adopt(o);
    this.muster.attach({ scene, map, sun: sky.sunDir, destroyed: s.world.destroyed, adopt: (o) => this.adopt(o) });
    this.resize();
  }
  private async warm(st: Stage, era: Era) {
    await Promise.all([st.terrain.ready, st.props.ready]);
    if (this.stage !== st) return;
    const list = roster(era);
    for (const [kind, wreck] of [['ground', false], ['air', false], ['ground', true], ['air', true]] as const) {
      const d = list.find((x) => x.kind === kind);
      if (!d) continue;
      const r = createRig(d.id, { foliage: kind === 'ground' ? 3 : 0, decal: DECALS[0].id });
      if (wreck) r.setWreck('crew');
      this.adopt(r.root);
      st.spares.push(r);
    }
    for (const r of st.spares) {
      r.root.position.copy(this.camera.position).addScaledVector(this.camera.getWorldDirection(_a), 30);
      r.root.scale.setScalar(1e-4);
      st.scene.add(r.root);
    }
    const drawn: Drawn = { scene: st.scene, bare: [...st.post.passes, st.sky, st.fx.nested] };
    await link(this.renderer, drawn, (f) => this.progress.set('graphics', f * 0.8));
    if (this.stage !== st) return;
    this.linked = true;
    st.fx.rehearse();
    this.hudOverlay.unroll(this.session!);
    await new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); setTimeout(r, 600); });
    if (this.stage !== st) return;
    hold(this.renderer, drawn, this.quality, canSnow(this.session!.map.climate));
    for (const r of st.spares) st.scene.remove(r.root);
  }
  private async restage() {
    const s = this.session;
    if (!s || this.restaging) return;
    this.restaging = true;
    this.progress.begin();
    this.progress.set('map', 1);
    store.set({ screen: 'loading', escOpen: false });
    this.input.grip.drop();
    await new Promise((r) => setTimeout(r, 50));
    if (this.session === s) await this.begin(s);
    this.restaging = false;
  }
  private adopt(o: THREE.Object3D) {
    o.traverse((c) => {
      const m = (c as THREE.Mesh).material;
      for (const x of Array.isArray(m) ? m : m ? [m] : []) this.stage!.sky.setupMaterial(x);
    });
  }
  private dropStage() {
    const s = this.stage;
    if (!s) return;
    this.film.stop();
    this.muster.detach();
    for (const r of [...s.rigs.values(), ...s.spares]) r.dispose();
    for (const bin of s.pool.values()) for (const r of bin) r.dispose();
    s.pool.clear();
    for (const d of [s.fx, s.props, s.terrain, s.sky, s.post]) d.dispose();
    this.stage = null;
  }
  leave(toMenu = true) {
    this.input.grip.drop();
    this.session?.dispose();
    this.session = null;
    store.set({ dusk: false });
    this.audio.setMap(null);
    this.hudFrame = null;
    this.dropStage();
    this.hudOverlay.clear();
    this.hits.stop();
    this.blindHits.stop();
    this.progress.end();
    if (toMenu) store.set({ screen: 'menu', escOpen: false, loading: null });
  }
  spawn(id: VehicleId, opts: SpawnOptions) {
    if (!this.session) return 'No battle';
    getModel(id);
    const err = this.session.spawn(id, opts);
    if (err) return err;
    this.deployed();
    return null;
  }
  takeOver(vehicleId: number) {
    const s = this.session, v = s?.world.vehicles.get(vehicleId);
    if (!v || s?.mode !== 'online') return 'That vehicle has just been lost. Choose another';
    getModel(v.defId);
    const err = (s as NetSession).take(vehicleId);
    if (!err) this.deployed();
    return err;
  }
  private deployed() {
    this.audio.ui('deploy');
    store.set({ screen: 'battle', escOpen: false });
    this.takeMouse();
  }
  private takeMouse() { if (!this.autoplay) this.input.grip.want(); }
  private openMenu() {
    this.input.release();
    this.input.grip.drop();
    if (store.get().screen === 'battle') store.set({ escOpen: true });
  }
  resume() { store.set({ escOpen: false }); this.takeMouse(); }
  private get paused(): boolean {
    const { screen, escOpen } = store.get();
    return this.session?.mode === 'solo' && (escOpen || (screen === 'battle' && this.input.grip.waiting && this.vehicle !== null));
  }
  bail() { this.session?.act({ type: 'bail' }); store.set({ escOpen: false }); }
  private get inBattle(): boolean { return store.get().screen === 'battle' && !this.film.rolling && !this.nuke.on; }
  playKillCam() {
    if (!this.death || !this.stage || this.film.on) return;
    this.input.release();
    store.set({ screen: 'battle' });
    this.skipFrom = this.session!.world.time;
    this.skippedAt = null;
    this.roll(AGAIN_S);
  }
  private premiere() {
    if (this.diedAt === null || !this.death || this.nuke.on || store.get().screen !== 'battle' || !store.get().settings.killCam) return;
    this.roll(Math.max(AGAIN_S, WRECK_S - (this.session!.world.time - this.diedAt)));
  }
  private roll(wreck: number) {
    const st = this.stage!, s = this.session!, { levels, tier } = this.quality;
    this.film.start(this.death!, { scene: st.scene, fx: st.fx, map: s.map, rigs: st.rigs, world: s.world, adopt: (o) => this.adopt(o), crisp: levels.shadows === 'high' || levels.shadows === 'ultra', pixels: FILM_PIXELS[tier] }, wreck);
  }
  playDeathReplay() {
    const r = store.get().lastDeath;
    if (!r) return;
    this.replay.play(r);
  }

  private get me() { return this.session?.world.players.get(this.session.localPlayerId) ?? null; }
  private get vehicle(): VehicleState | null {
    const id = this.me?.vehicleId;
    const v = id === null || id === undefined ? undefined : this.session!.world.vehicles.get(id);
    return v?.alive ? v : null;
  }
  private press(code: string, again: boolean) {
    const s = this.session, v = this.vehicle, { screen, escOpen, mapMode, scoreboard } = store.get();
    if (!s) return;
    if (!again && hits(code, 'scores') && !this.input.held.has('AltLeft') && !this.input.held.has('ControlLeft')) store.set({ scoreboard: !scoreboard });
    if (code === 'Escape' && !again && screen === 'battle' && !escOpen) {
      if (mapMode === 'off') this.openMenu(); else { this.escaped = performance.now(); this.setMap('off'); }
      return;
    }
    if (escOpen || this.nuke.on) return;
    if (!v) {
      if (code === 'Space' && !again && screen === 'battle' && this.diedAt !== null && s.world.time >= this.skipFrom && (this.film.on || !lastStand(s.world))) this.skippedAt ??= s.world.time;
      return;
    }
    if (this.paused) return;
    const def = getDef(v.defId), on = (id: ActionId) => hits(code, id, def.kind);
    if (def.kind === 'ground' && this.view === 'sight') { if (on('zeroUp')) this.setZero(1); if (on('zeroDown')) this.setZero(-1); }
    else if (def.kind === 'air' || this.view === 'chase') { if (on('camNear')) this.steps--; if (on('camFar')) this.steps++; }
    if (again) return;
    this.input.flip(code);
    if (mapMode !== 'off' && code === 'Mouse2') { this.setMap('off'); return; }
    if (on('map')) this.setMap(mapMode === 'map' && graspOf('map') === 'toggle' ? 'off' : 'map');
    if (on('ping')) this.ping();
    if (on('switchWeapon')) this.cycleWeapon(v, def, (k) => k !== 'mg' && (def.kind === 'ground' || k !== 'autocannon'));
    if (def.kind === 'ground') {
      roundSlots(def).slice(0, ROUNDS.length).forEach(({ weapon, ammo }, i) => {
        if (!on(ROUNDS[i])) return;
        if (weapon !== v.activeWeapon) s.act({ type: 'selectWeapon', weapon });
        s.act({ type: 'selectAmmo', weapon, ammo });
      });
      if (on('forward') || on('back')) this.cruise = 0;
      if (on('gearUp')) this.shift(1);
      if (on('gearDown')) this.shift(-1);
      if (on('artillery')) this.setMap(mapMode === 'artillery' ? 'off' : 'artillery');
      if (on('sight') && this.sitting && graspOf('sight') === 'toggle') this.view = this.seat.toggleSight(this.sitting, v, def);
      if (on('magnify') && this.view === 'sight') this.zoomed = !this.zoomed;
      if (on('thermal') && def.optics.thermal) this.thermal = !this.thermal;
      if (on('range')) { s.act({ type: 'range' }); if (def.optics.lrf) this.lased = { at: performance.now(), was: v.rangeM }; }
      if (on('repair')) s.act({ type: v.fire > 0 ? 'extinguish' : 'repair' });
      if (on('extinguish')) s.act({ type: 'extinguish' });
      if (on('smoke')) s.act({ type: 'smoke' });
      if (on('tow')) s.act({ type: 'tow' });
      if (on('scout')) { const t = this.hudFrame?.hovered; if (t) s.act({ type: 'scout', targetId: t.id }); }
    } else {
      storeSlots(def).slice(0, STORES.length).forEach((weapon, i) => { if (on(STORES[i])) s.act({ type: 'selectWeapon', weapon }); });
      if (on('sight')) this.toggleBombsight(v, def);
      if (on('cockpit')) { if (this.view === 'bombsight') this.takeStick(v, 'cockpit'); else if (this.view !== 'bombcam') this.view = this.view === 'cockpit' ? 'chase' : 'cockpit'; }
      if (on('lock')) s.act({ type: 'lock' });
      if (on('flares')) s.act({ type: 'flares' });
      if (on('landingGear')) s.act({ type: 'gear' });
      if (on('flaps')) { if (def.rotor) this.rotor.hover = !this.rotor.hover; else s.act({ type: 'flaps' }); }
      if (on('salvo')) {
        const w = def.weapons[v.activeWeapon], st = v.weapons[v.activeWeapon], list = w?.salvos;
        if (list && st) s.act({ type: 'salvo', weapon: v.activeWeapon, count: list[(list.indexOf(salvoOf(w, st)) + 1) % list.length] });
      }
    }
  }
  private shift(by: 1 | -1) { this.cruise = clamp(this.cruise + by, -1, 4) as typeof this.cruise; }
  private coast(limitS: number): number {
    if (performance.now() - this.input.touched > limitS * 1000) this.cruise = 0;
    return CRUISE[this.cruise + 1];
  }
  private steps = 0;
  /** When Escape last closed the map: the browser may take the mouse for the same press, and that must not open the menu. */
  private escaped = -Infinity;
  private setMap(mapMode: ClientState['mapMode']) {
    if (store.get().mapMode === mapMode) return;
    store.set({ mapMode });
    this.hits.canvas.style.visibility = mapMode === 'off' ? '' : 'hidden';
  }
  private cycleWeapon(v: VehicleState, def: VehicleDef, ok: (kind: string) => boolean) {
    const list = def.weapons.map((w, i) => (ok(w.kind) ? i : -1)).filter((i) => i >= 0);
    if (list.length) this.session!.act({ type: 'selectWeapon', weapon: list[(list.indexOf(v.activeWeapon) + 1) % list.length] });
  }
  private toggleBombsight(v: VehicleState, def: AirDef) {
    if (this.view === 'bombsight') { this.takeStick(v, 'chase'); return; }
    const ground = this.session!.map.height(v.pos.x, v.pos.z), bomb = (i: number) => def.weapons[i]?.kind === 'bombs' || def.weapons[i]?.kind === 'nuke', full = (i: number) => bomb(i) && v.weapons[i].ammo.some((n) => n > 0);
    if (def.cls !== 'bomber' || this.view === 'bombcam' || v.grounded || v.pos.y - ground < BOMBSIGHT_MIN_M) return;
    const list = def.weapons.map((_, i) => i), pick = full(v.activeWeapon) ? v.activeWeapon : list.find(full) ?? list.find(bomb) ?? v.activeWeapon;
    if (pick !== v.activeWeapon) this.session!.act({ type: 'selectWeapon', weapon: pick });
    this.view = 'bombsight';
    this.bombsight.open(v, ground);
  }
  private takeStick(v: VehicleState, view: ViewMode) {
    this.view = view;
    if (APART.has(view)) return;
    this.aimDir.set(v.vel.x, 0, v.vel.z).normalize();
    this.pilot.reset(v);
  }
  private stepOut(v: VehicleState) {
    this.remains = v;
    this.stage!.rigs.get(v.id)?.setFirstPerson(false);
    if (getDef(v.defId).kind === 'ground') this.seat.stepOut(); else if (APART.has(this.view)) this.takeStick(v, 'chase');
    this.view = 'spectate';
  }
  private ping() {
    const p = this.lookHit(4000);
    if (p) this.session!.act({ type: 'ping', x: p.x, z: p.z });
  }
  private laying = false;
  private setZero(steps: 1 | -1) {
    const n = this.seat.zeroM / 50;
    this.lased = null;
    this.seat.zeroM = clamp((steps > 0 ? Math.floor(n) + 1 : Math.ceil(n) - 1) * 50, 0, 4000);
  }
  private takeRange(v: VehicleState) {
    const { lased } = this;
    if (!lased || (v.rangeM === lased.was && performance.now() - lased.at < LASER_MS)) return;
    this.lased = null;
    if (v.rangeM !== null) this.seat.zeroM = clamp(v.rangeM, 0, 4000);
  }
  private get sitting(): Seat | null { return this.view === 'chase' || this.view === 'sight' || this.view === 'binocular' ? this.view : null; }

  private sized: { key: string; post: PostFX | undefined } = { key: '', post: undefined };
  private resize() {
    const w = innerWidth, h = innerHeight;
    if (!w || !h) return;
    const { graphics } = store.get().settings, full = Math.min(devicePixelRatio, 2) * (this.autoplay ? this.quality.pixelRatio : graphics.scale), ratio = full * this.pace.scale, key = `${w}x${h}@${ratio}`, post = this.stage?.post;
    this.pace.lines = h * full;
    if (post) post.tune = graphics;
    const same = key === this.sized.key;
    if (same && post === this.sized.post) return;
    this.sized = { key, post };
    if (!same) {
      this.renderer.setPixelRatio(ratio);
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    post?.setSize(w, h);
  }
  private refit() { if (!this.stage) this.resize(); }
  private hudTick = 0;
  private fps = 0;
  private due = 0;
  private frame(now: number) {
    requestAnimationFrame((t) => this.frame(t));
    // While something covers the whole canvas the card may never report a frame as finished.
    if (this.queue.full && now - this.last < QUEUE_MS) return;
    const { cap } = store.get().settings.graphics;
    if (cap && !this.autoplay) {
      if (now < this.due - 1.5) return;
      this.due = Math.max(this.due + 1000 / cap, now);
    }
    const passed = (now - this.last) / 1000, dt = clamp(passed, 0, 0.1);
    this.last = now;
    if (++this.frames && now - this.fpsAt > 500) {
      this.fps = Math.round((this.frames * 1000) / (now - this.fpsAt));
      if (store.get().settings.showFps) store.set({ fps: this.fps });
      this.frames = 0;
      this.fpsAt = now;
    }
    const s = this.session, st = this.stage;
    hush(store.get().screen === 'battle');
    if (!s || !st || !this.linked) return;
    const paused = this.paused;
    const v = this.vehicle;
    this.look(v, dt);
    if (!paused) {
      s.setInput(!v ? this.noInput : store.get().escOpen || this.filming ? this.handsOff(v) : this.buildInput(v, dt));
      s.update(s.mode === 'online' ? clamp(passed, 0, 0.5) : dt);
    }
    this.audio.setPaused(paused);
    this.syncRigs(paused ? 0 : dt);
    for (const e of s.drainEvents()) {
      this.event(e);
      if (e.t === 'phase' && e.phase === 'warmup' && s.mode === 'solo') { void this.restage(); return; }
    }
    this.trackLife();
    if (this.film.on && store.get().screen !== 'battle') this.film.stop();
    this.film.update(paused ? 0 : dt);
    if (this.film.rolling) this.view = 'killcam'; else if (this.view === 'killcam') this.view = 'spectate';
    const live = this.vehicle;
    this.pace.tick(now);
    this.resize();
    this.moveCamera(live, dt, paused ? 0 : dt);
    occlusion.update(this.camera);
    const mineId = this.me?.vehicleId ?? -1;
    for (const [id, r] of st.rigs) {
      if (id === mineId || !occlusion.active) { r.setOccluded(false); continue; }
      const vs = s.world.vehicles.get(id);
      if (!vs) { r.setOccluded(false); continue; }
      const d = r.def.dims;
      if (r.def.kind === 'ground') {
        const hr = Math.hypot(d[0], d[2]) * 0.5 + 0.6;
        r.setOccluded(occlusion.isBoxHidden(vs.pos.x - hr, vs.pos.y - 0.5, vs.pos.z - hr, vs.pos.x + hr, vs.pos.y + d[1] + 0.8, vs.pos.z + hr));
      } else {
        const rad = Math.max(d[0], d[1], d[2]) * 0.75 + 2.5;
        r.setOccluded(occlusion.isHidden(vs.pos.x, vs.pos.y + d[1] * 0.5, vs.pos.z, rad));
      }
    }
    const seer = live && getDef(live.defId), thermal = this.thermal && this.view === 'sight' && seer?.kind === 'ground' ? seer.optics.thermal : 0;
    thermalUniform.value = thermal ? 1 : 0;
    st.sky.indoors = this.view === 'cockpit';
    st.sky.haze = this.view === 'bombsight' ? 0.3 : 1;
    st.sky.pace = this.film.pace;
    st.sky.update(this.camera, dt, this.queue.depth);
    st.terrain.update(this.camera, dt);
    st.terrain.ice?.update(this.camera, paused ? 0 : dt, s.world.vehicles.values());
    this.foresee(st);
    st.props.update(this.camera, dt, this.renderer, s.world.vehicles.values());
    st.fx.update(paused ? 0 : dt * this.film.pace, this.camera, this.film.world(s.world), st.rigs, st.sky.sunDir, live);
    this.audio.update(dt, this.camera, s.world, live?.id ?? null, this.view === 'cockpit' || this.view === 'sight' || this.view === 'bombsight');
    this.hurt = damp(this.hurt, 0, 1.4, dt);
    const inSight = this.view === 'sight' || this.view === 'binocular';
    const body = APART.has(this.view) ? null : live;
    const post: PostParams = { thermal, scope: !inSight ? 0 : this.view === 'sight' && live && getDef(live.defId).era === 'modern' ? 0.4 : 1, g: Math.sign(body?.gEffect ?? 0) * Math.abs(body?.gEffect ?? 0) ** 1.7 * 0.85, hurt: body ? this.hurt : 0, flash: st.fx.flash, speed: body?.vel.length() ?? 0, glass: inSight || this.view === 'cockpit' ? st.sky.glass : 0, cabin: this.view === 'cockpit' };
    this.pace.begin();
    st.post.render(dt, post);
    if (store.get().screen === 'deploy') this.muster.photograph(this.renderer, this.camera);
    this.pace.end();
    this.film.draw(this.camera);
    for (const x of [this.hits, this.blindHits]) if (this.inBattle) x.update(dt); else x.stop();
    this.replay.update(dt);
    if (store.get().screen === 'battle' || store.get().screen === 'deploy' || store.get().screen === 'results') {
      this.hudOverlay.lowDpr = this.quality.tier === 'low';
      this.hudFrame = this.buildHud(live, dt);
      if (store.get().screen === 'battle') this.hudOverlay.draw(this.hudFrame);
      else this.hudOverlay.clear();
    }
    this.queue.mark();
  }
  private rigTick = 0;
  private syncRigs(dt: number) {
    const { rigs, scene, pool } = this.stage!, w = this.session!.world, low = this.quality.tier === 'low', tick = this.rigTick++, mine = this.me?.vehicleId ?? -1;
    Object.assign(around, { world: w, map: this.session!.map, told: this.hudOverlay.feeds });
    let level = 0;
    const { map } = this.session!, bare = (x: number, z: number) => map.height(x, z, level), heaped = (x: number, z: number) => map.height(x, z, level) + rise(x, z);
    for (const v of w.vehicles.values()) {
      level = v.pos.y;
      let r = rigs.get(v.id);
      if (!r) {
        const bin = pool.get(v.defId), reused = bin?.pop();
        if (reused && reused.reset(v.look)) {
          r = reused;
        } else {
          reused?.dispose();
          r = createRig(v.defId, v.look);
          r.enlist(this.quality.levels.shadows === 'high' || this.quality.levels.shadows === 'ultra');
        }
        rigs.set(v.id, r);
        this.adopt(r.root);
        registerDynamicShadow(r.root);
        scene.add(r.root);
      }
      if (!v.alive && r.setWreck(v.deathCause ?? 'crew', w.time - v.diedAt)) this.adopt(r.root);
      const def = getDef(v.defId), d2 = v.pos.distanceToSquared(this.camera.position);
      const stagger = low && dt > 0 && def.kind === 'ground' && v.id !== mine && this.camera.fov >= 45 && this.view !== 'sight' && this.view !== 'binocular' && d2 > 40000;
      if (stagger && ((v.id + tick) & 1) === 1) continue;
      r.update(v, stagger ? dt * 2 : dt, def.kind === 'ground' && d2 < (low ? 10000 : 90000) && footing(v, 5, map, w.destroyed) ? heaped : bare);
    }
    for (const [id, r] of rigs) {
      if (w.vehicles.has(id)) continue;
      rigs.delete(id);
      unregisterDynamicShadow(r.root);
      r.root.removeFromParent();
      const bin = pool.get(r.def.id);
      if ((bin?.length ?? 0) < 6) {
        if (bin) bin.push(r); else pool.set(r.def.id, [r]);
      } else {
        r.dispose();
      }
    }
  }
  private event(e: SimEvent) {
    const s = this.session!, st = this.stage!, mine = this.me?.vehicleId ?? null;
    if (e.t === 'shot') {
      st.rigs.get(e.vehicleId)?.recoil(e.weapon);
      if (e.vehicleId === mine) this.feel.shot(e.shell, e.dir);
    }
    if (e.t === 'nuke') this.nukeNews(e);
    if (e.t === 'lightning') st.sky.strike(e.pos, e.power);
    this.bombcam.onEvent(e);
    if (e.t === 'crater') st.terrain.applyCrater(e.crater);
    if (e.t === 'ruins') { if (e.redraw) void this.restyle(s); else for (const c of e.craters) st.terrain.applyCrater(c); }
    if (e.t === 'hit') {
      const r = e.report;
      if (r.victimId === mine || r.victimId === this.lastVehicleId) {
        this.hurt = Math.min(1, this.hurt + (r.outcome === 'ricochet' || r.outcome === 'nopen' ? 0.25 : 0.7));
        this.wound = r;
        if (r.outcome === 'kill') store.set({ lastDeath: r });
      } else if (r.shooterId === mine && r.outcome !== 'splash') {
        if (this.inBattle) {
          const [on, off] = store.get().settings.hitcam ? [this.hits, this.blindHits] : [this.blindHits, this.hits];
          off.stop();
          on.play(r);
        }
      }
    }
    if (e.t === 'film') {
      const { film } = e, report = typeof film.report === 'number' ? (this.wound?.id === film.report ? this.wound : null) : film.report, v = s.world.vehicles.get(mine ?? this.lastVehicleId ?? -1);
      this.death = v ? { film, shell: e.shell ?? null, report, victim: v.defId, look: v.look, team: v.team, wreckId: v.id } : null;
      store.set({ filmed: this.death !== null, ...(report && { lastDeath: report }) });
      this.premiere();
    }
    st.fx.onEvent(e, s.world, st.rigs);
    st.props.onEvent(e);
    this.audio.onEvent(e, s.world, mine);
    this.hudOverlay.onEvent(e, s);
    if (e.t === 'wait') this.wait(e.what, e.s);
  }
  private wait(what: Spam, s: number) { store.set({ waits: { ...store.get().waits, [what]: performance.now() + s * 1000 } }); }
  private nukeNews(e: Extract<SimEvent, { t: 'nuke' }>) {
    const { screen, escOpen } = store.get();
    if (e.stage === 'released' && (screen === 'deploy' || escOpen)) store.set({ toast: `${e.team === this.me?.team ? 'Your team has' : 'The enemy has'} dropped the nuclear bomb. It goes off in ${NUKE.fallS} seconds.` });
    if (e.stage !== 'detonated' || !e.pos) return;
    this.film.stop();
    this.nuke.start(e.pos, this.session!.map, this.stage!.sky.sunDir);
    this.view = 'nuke';
    this.input.release();
    this.input.grip.drop();
    store.set({ screen: 'battle', escOpen: false, scoreboard: false, toast: null });
  }
  private get filming(): boolean {
    const w = this.session!.world;
    return this.nuke.on && w.endReason === 'nuke' && w.clock > RESTART_S;
  }
  private foresee(st: Stage) {
    const { ahead, film } = this;
    if (this.diedAt === null || store.get().screen !== 'battle') return;
    if (film.on && !film.rolling) ahead.fov = film.place(ahead, 0); else if (!this.muster.last(ahead)) return;
    ahead.aspect = this.camera.aspect;
    st.props.expect(ahead);
  }
  private trackLife() {
    const s = this.session!, v = this.vehicle, screen = store.get().screen;
    if (this.filming) return;
    if (v && v.id !== this.lastVehicleId) {
      this.film.stop();
      this.death = this.wound = null;
      store.set({ filmed: false });
      this.lastVehicleId = v.id;
      this.diedAt = this.remains = null;
      this.view = 'chase';
      this.thermal = this.zoomed = this.peering = false;
      this.near = 1;
      this.cruise = 0;
      this.lased = null;
      this.steering.reset();
      this.magnified = 0;
      this.throttle = v.throttle || 0.8;
      this.lookDir.set(0, 0, 1).applyQuaternion(v.quat);
      const def = getDef(v.defId), used = s.mode === 'online' && s.world.time - v.bornAt > USED_S;
      if (used && def.kind === 'ground') {
        const share = _a.set(0, 0, 1).applyQuaternion(v.quat).dot(v.vel) / (def.topKmh / 3.6);
        this.cruise = share < 0.08 ? 0 : (clamp(Math.round(share * 4), 1, 4) as typeof this.cruise);
      }
      this.easing = used && def.kind === 'air' && !def.rotor && !v.grounded ? { until: performance.now() + EASE_MS, aim: this.lookDir.setY(0).normalize().clone() } : null;
      this.aimDir.copy(this.lookDir);
      this.rotor.reset();
      if (def.kind === 'air' && def.rotor) this.aimDir.setY(0).normalize();
      if (def.kind === 'ground') this.seat.reset(v, def, used); else { this.pilot.reset(v); this.flightDist = Math.max(...def.dims) * 1.6; }
      if (this.startView) { this.view = this.startView; this.startView = null; }
    }
    if (v && screen === 'deploy') store.set({ screen: 'battle', lastDeath: null, escOpen: false });
    if (v && store.get().screen === 'battle' && !store.get().escOpen && this.input.grip.state === 'free') this.takeMouse();
    if (!v && this.lastVehicleId !== null && this.diedAt === null) {
      this.diedAt = s.world.time;
      this.skipFrom = s.world.time + SKIP_S;
      this.skippedAt = null;
      const lost = s.world.vehicles.get(this.lastVehicleId);
      if (lost && !this.nuke.on) this.stepOut(lost);
      this.premiere();
    }
    const waiting = (s as Partial<NetSession>).spawning === true, last = lastStand(s.world), left = s.world.clock - RESTART_S, dusk = last && left < LAST_DUSK_S;
    if (dusk !== store.get().dusk) store.set({ dusk });
    if (last && this.film.on && this.film.t < -AGAIN_S && this.film.hitIn > left) this.film.stop();
    if (screen === 'battle' && !v && !waiting && this.diedAt === null) { this.input.grip.drop(); store.set({ screen: 'deploy' }); }
    if (screen === 'battle' && !waiting && this.diedAt !== null && ((this.skippedAt !== null && s.world.time - this.skippedAt > OUT_S) || (this.film.on ? this.film.over : s.world.time - this.diedAt > WRECK_S))) {
      this.film.stop();
      this.view = 'spectate';
      if (last) this.skippedAt = null;
      else { this.input.grip.drop(); store.set({ screen: s.world.phase === 'ended' ? 'results' : 'deploy', escOpen: false }); }
    }
    if (s.world.phase === 'ended' && (!last || screen === 'deploy') && screen !== 'results' && screen !== 'loading') { this.input.grip.drop(); store.set({ screen: 'results', escOpen: false }); }
    if (s.world.phase !== 'ended' && screen === 'results') store.set({ screen: 'deploy', lastDeath: null });
  }

  private look(v: VehicleState | null, dt: number) {
    const m = this.input.consume(), cfg = store.get().settings, { steps } = this;
    this.steps = 0;
    if (!v) this.setMap('off');
    if (store.get().escOpen || this.paused || this.nuke.on) return;
    if (!v) { if (this.remains && this.view === 'spectate' && store.get().screen === 'battle') this.lookOver(this.remains, m, dt); return; }
    const def = getDef(v.defId), zoom = this.zoomOf(def);
    this.input.realm = def.kind;
    if (store.get().mapMode === 'map' && graspOf('map') === 'hold' && !this.input.down('map')) this.setMap('off');
    const k = 0.0021 * (this.scoped ? cfg.sightSensitivity : cfg.sensitivity) / zoom;
    const dx = -m.dx * k, dy = -m.dy * k, around = this.input.on('freeLook');
    if (def.kind === 'ground') {
      this.takeRange(v);
      if (this.sitting && graspOf('sight') === 'hold') this.view = this.peer(this.input.down('sight'), this.sitting, v, def);
      if (this.sitting) this.view = this.seat.raise(this.input.on('binoculars'), this.sitting, v, def);
      if (this.sitting) this.view = this.seat.peek(around, this.sitting, v, def);
      if (this.sitting) this.seat.turn(this.sitting, dx, dy, zoom, v, def, dt, around);
      if (steps) this.seat.slide(steps, def);
    } else {
      const watch = this.input.on('follow');
      if (!watch) this.watched = false;
      if (this.view === 'bombcam') { if (!watch) this.takeStick(v, this.before); return; }
      if (watch && !this.watched && this.bombcam.open(this.session!.world, v, this.session!.map, this.aimDir)) { this.before = this.view; this.view = 'bombcam'; return; }
      if (this.view === 'bombsight') { this.bombsight.steer(m.dx * cfg.sightSensitivity, -m.dy * cfg.sightSensitivity, steps, innerHeight, v, this.session!.map); return; }
      this.pilot.steer(this.aimDir, v, def, this.camera.quaternion, -dx, dy, around, this.view === 'cockpit', cfg.invertPitch, dt);
      if (steps) this.flightDist = clamp(this.flightDist * (1 + steps * 0.1), 12, 70);
    }
  }
  private lookOver(v: VehicleState, m: { dx: number; dy: number }, dt: number) {
    const def = getDef(v.defId), cfg = store.get().settings, k = 0.0021 * cfg.sensitivity / this.near;
    if (def.kind === 'ground') this.seat.turn('chase', -m.dx * k, -m.dy * k, 1, v, def, dt);
    else this.pilot.steer(this.aimDir, v, def, this.camera.quaternion, m.dx * k, -m.dy * k, false, false, cfg.invertPitch, dt);
  }
  private peer(down: boolean, seat: Seat, v: VehicleState, def: GroundDef) {
    if (down === this.peering) return seat;
    this.peering = down;
    if (!down) this.seat.leaveSight();
    return down === (seat === 'sight') ? seat : this.seat.toggleSight(seat, v, def);
  }
  private get scoped(): boolean { return this.view === 'sight' || this.view === 'binocular' || this.view === 'bombsight'; }
  private zoomOf(def: VehicleDef | null) {
    return this.view === 'chase' || this.view === 'cockpit' || this.view === 'spectate' ? this.near : this.view === 'binocular' ? GLASSES_ZOOM : this.view === 'bombsight' ? this.bombsight.zoom : this.view === 'sight' && def?.kind === 'ground' ? def.optics.zooms[this.zoomed !== this.input.on('zoom') ? 1 : 0] : 1;
  }
  private handsOff(v: VehicleState) {
    const c = this.control, def = getDef(v.defId);
    this.bailHold = 0;
    if (def.kind === 'air') { holdCourse(v, def, this.session!.map, this.throttle, c); return c; }
    c.fire = c.fireSecondary = false;
    c.throttle = this.filming ? 0 : this.coast(GONE_S);
    c.steer = 0;
    c.aim.copy(this.aimDir);
    return c;
  }
  private buildInput(v: VehicleState, dt: number) {
    const i = this.input, c = this.control, def = getDef(v.defId);
    const click = i.on('fire');
    this.laying = click && (this.laying || this.view === 'binocular');
    c.fire = click && !this.laying;
    c.fireSecondary = i.on(def.kind === 'ground' ? 'mg' : 'drop');
    c.freeLook = i.on('freeLook') && !this.scoped;
    this.bailHold = i.on('bail') ? this.bailHold + dt : 0;
    if (this.bailHold > 1.5) { this.bailHold = 0; this.session!.act({ type: 'bail' }); }
    if (def.kind === 'ground') {
      c.throttle = i.axis('forward', 'back') || this.coast(this.input.grip.locked || this.autoplay ? ASLEEP_S : GONE_S);
      c.steer = this.steering.turn(i.axis('left', 'right'), _a.set(0, 0, 1).applyQuaternion(v.quat).dot(v.vel), c.throttle, def.wheeled === true || def.skis === true, store.get().settings.reverse, dt);
      c.brake = false;
      c.pitch = c.roll = c.yaw = 0;
      if (this.laying && this.view === 'binocular') this.seat.layOn(v, def);
      if (this.sitting) c.aim.copy(this.seat.command(this.sitting, c.freeLook, v, def));
      c.zeroM = this.seat.laidM;
    } else if (def.rotor) {
      this.rotor.read(i, this.aimDir, v.grounded, c);
      if (c.yaw) this.pilot.swing(this.aimDir, v);
    } else {
      this.throttle = clamp(this.throttle + i.axis('powerUp', 'powerDown') * 0.55 * dt, 0, 1.1);
      if (this.throttle > 1 && !i.on('powerUp') && this.throttle < 1.04) this.throttle = 1;
      c.throttle = this.throttle;
      c.steer = 0;
      c.brake = i.on('powerDown') && this.throttle <= 0.01;
      c.pitch = i.axis('noseUp', 'noseDown');
      c.roll = i.axis('rollRight', 'rollLeft');
      c.yaw = i.axis('rudderRight', 'rudderLeft');
      if (this.easing && (performance.now() > this.easing.until || c.pitch || c.roll || c.yaw || c.fire || c.fireSecondary || this.easing.aim.angleTo(this.aimDir) > 0.05)) this.easing = null;
      if (this.easing) { holdCourse(v, def, this.session!.map, this.throttle, c); return c; }
      if (this.view === 'bombcam') { this.bombcam.fly(v, def, this.session!.map, this.throttle, c); return c; }
      if (this.view === 'bombsight') {
        this.bombsight.fly(v, def, this.session!.map, this.throttle, c);
        c.fireSecondary = i.on('drop') || i.on('fire');
        return c;
      }
      this.pilot.depart(this.aimDir, v, def, v.pos.y - this.session!.map.height(v.pos.x, v.pos.z));
      if (c.pitch || c.yaw) this.pilot.ride(this.aimDir, v, c.pitch !== 0, dt);
      this.pilot.command(v, def, this.aimDir, c.aim);
      this.guns.lay(v, this.aimDir, c.aim);
    }
    return c;
  }

  private moveCamera(v: VehicleState | null, dt: number, flow: number) {
    const cam = this.camera, map = this.session!.map, { settings: cfg, screen } = store.get(), st = this.stage!;
    const def = v ? getDef(v.defId) : null;
    let fov = cfg.fov;
    sightline.value = !(v ?? this.remains) || this.view === 'sight' || APART.has(this.view) ? 0 : this.view === 'binocular' ? 7 : this.seat.camDist + 5;
    if (v && def?.kind === 'air') this.aimStores(v, def);
    if (this.view === 'bombcam' && !this.bombcam.update(this.session!.world, map, flow) && !(v && this.bombcam.open(this.session!.world, v, map, this.control.aim))) {
      this.watched = true;
      if (v) this.takeStick(v, this.before);
    }
    if (this.view === 'bombsight' && v && v.pos.y - map.height(v.pos.x, v.pos.z) < BOMBSIGHT_MIN_M * 0.7) this.takeStick(v, 'chase');
    if (APART.has(this.view)) {
      if (v) st.rigs.get(v.id)?.setFirstPerson(false);
      if (this.view === 'nuke') fov = this.nuke.place(cam, map, flow);
      else if (this.view === 'killcam') fov = this.film.place(cam);
      else if (this.view === 'bombcam') fov = this.bombcam.place(cam);
      else if (v) {
        if (this.strike.shell) this.bombsight.update(v, this.strike.hit, flow);
        fov = this.bombsight.place(v, cam.position, cam.quaternion);
      }
      cam.getWorldDirection(this.lookDir);
    } else if ((screen === 'deploy' || screen === 'results' || store.get().rehearsal) && this.muster.pose(cam, dt, this.session!.world)) {
      fov = this.muster.fov;
    } else if (v && def?.kind === 'ground') {
      st.rigs.get(v.id)?.setFirstPerson(this.view === 'sight');
      const zoom = this.zoomOf(def);
      this.magnified = this.view !== 'sight' ? 0 : !this.magnified || Math.abs(this.magnified - zoom) < 0.03 ? zoom : damp(this.magnified, zoom, 16, dt);
      if (this.sitting) fov = this.seat.place(this.sitting, v, def, this.magnified || zoom, cam.position, cam.quaternion) || fov;
    } else if (v && def?.kind === 'air') {
      const cockpit = this.view === 'cockpit';
      st.rigs.get(v.id)?.setFirstPerson(cockpit);
      this.pilot.update(this.aimDir, dt);
      if (cockpit) {
        this.pilot.cockpit(v, this.aimDir, dt, cam.quaternion);
        eyePoint(v, def, v.gLoad, cam.position);
        fov = 72;
      } else fov = this.follow(v, def);
      cam.getWorldDirection(this.lookDir);
    } else if (this.remains && this.view === 'spectate') {
      const lost = this.session!.world.vehicles.get(this.remains.id) ?? this.remains, own = getDef(lost.defId);
      this.remains = lost;
      if (own.kind === 'ground') this.seat.place('chase', lost, own, 1, cam.position, cam.quaternion);
      else { this.pilot.update(this.aimDir, dt); fov = this.follow(lost, own); cam.getWorldDirection(this.lookDir); }
    } else {
      const z = map.zones[1], a = performance.now() / 40_000;
      _a.set(z.x, map.height(z.x, z.z) + 20, z.z);
      cam.position.set(_a.x + Math.sin(a) * 330, _a.y + 95, _a.z + Math.cos(a) * 330);
      cam.position.y = Math.max(cam.position.y, map.height(cam.position.x, cam.position.z, _a.y) + 3);
      cam.up.copy(UP);
      cam.lookAt(_a);
    }
    this.feel.update(flow, v, def, st.fx.shake, this.session!.world.weather.wind);
    this.feel.apply(cam, this.view, this.zoomOf(def), cfg.shake);
    const cut = this.shown !== this.view && (APART.has(this.view) || APART.has(this.shown));
    this.shown = this.view;
    this.wide = cut || this.view === 'sight' || this.view === 'binocular' ? fov : lerp(this.wide, fov, 1 - Math.exp(-8 * dt));
    this.near = this.view === 'chase' || this.view === 'cockpit' || this.view === 'spectate' ? damp(this.near, this.input.on('zoom') ? OUTSIDE_ZOOM : 1, 13, dt) : 1;
    fov = 2 * Math.atan(Math.tan(this.wide * DEG / 2) / this.near) / DEG;
    // A cabin roof and its sides are closer than 0.25 m, and a nearer plane costs distant depth precision: the sky can spare it, the view ahead cannot.
    const inside = this.view === 'cockpit' && v !== null, roof = inside && _a.set(0, 1, 0).applyQuaternion(v.quat).dot(this.lookDir) > 0.5;
    const side = inside && _a.set(0, 0, 1).applyQuaternion(v.quat).dot(this.lookDir) < 0.75;
    const near = this.view === 'bombsight' || this.view === 'nuke' ? 5 : def?.kind === 'air' && (this.view === 'chase' || this.view === 'bombcam') ? 1.5 : roof ? 0.08 : side ? 0.12 : 0.25;
    if (Math.abs(cam.fov - fov) > 0.01 || cam.near !== near) { cam.fov = fov; cam.near = near; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }

  private follow(v: VehicleState, def: AirDef) {
    const cam = this.camera, { map } = this.session!;
    this.pilot.chase(cam.quaternion);
    cam.position.copy(v.pos).add(_a.set(0, def.dims[1] * (def.rotor ? 1.3 : 0.75), this.flightDist).applyQuaternion(cam.quaternion));
    cam.position.y = Math.max(cam.position.y, map.height(cam.position.x, cam.position.z) + 1.5);
    return store.get().settings.fov + clamp((v.vel.length() - 120) * 0.03, 0, 8);
  }
  private aimStores(v: VehicleState, def: AirDef) {
    const { strike } = this, st = v.weapons[v.activeWeapon], w = def.weapons[v.activeWeapon], shell = w?.ammo[st?.loaded ?? 0]?.shell, { map, world } = this.session!;
    strike.shell = null;
    if (!w || !st || !shell || (w.kind !== 'bombs' && w.kind !== 'rockets' && w.kind !== 'nuke')) return;
    if (!impactPoint(map, v, w, st, shell, strike.hit, def.era === 'modern' || this.view === 'bombsight' ? world.weather.wind : undefined)) return;
    strike.shell = shell;
    strike.armed = Math.min(salvoOf(w, st), st.ammo.reduce((a, b) => a + b, 0));
  }

  private lookHit(max: number) {
    const v = this.vehicle, def = v && getDef(v.defId), seat = this.sitting;
    if (v && def?.kind === 'ground' && seat) { const p = new THREE.Vector3(); return this.seat.focus(seat, v, def, p, max, seat === 'chase' ? this.seat.gaze : undefined) < 0 ? null : p; }
    const from = this.camera.position, d = this.rayHit(from, this.lookDir, max, this.vehicle?.id ?? -1).dist;
    return d < 0 ? null : from.clone().addScaledVector(this.lookDir, d);
  }
  private rayHit(from: THREE.Vector3, dir: THREE.Vector3, max: number, ignore: number) {
    const s = this.session!;
    let best = s.map.raycastTerrain(from, dir, max), veh: VehicleState | null = null;
    const p = s.map.raycastProps(from, dir, best < 0 ? max : best, s.world.destroyed, true);
    if (p) best = p.dist;
    const to = _b.copy(from).addScaledVector(dir, best < 0 ? max : best);
    for (const v of s.world.vehicles.values()) {
      if (v.id === ignore) continue;
      const t = sweepVehicle(v, getDef(v.defId), from, to);
      if (t >= 0 && (best < 0 || t < best)) { best = t; veh = v; }
    }
    return { dist: best, vehicle: veh };
  }
  private project(p: THREE.Vector3): ScreenPoint {
    _a.copy(p).project(this.camera);
    const k = _a.z < 1 ? 0.5 : -50;
    return { x: (_a.x * k + 0.5) * innerWidth, y: (-_a.y * k + 0.5) * innerHeight, visible: _a.z < 1 && Math.abs(_a.x) < 1.2 && Math.abs(_a.y) < 1.2 };
  }
  private buildHud(v: VehicleState | null, dt: number): HudFrame {
    const s = this.session!, def = v ? getDef(v.defId) : null, w = innerWidth, h = innerHeight, cam = this.camera;
    const center: ScreenPoint = { x: w / 2, y: h / 2, visible: true };
    let aim = center, bore = center, hovered: VehicleState | null = null, ccip: ScreenPoint | null = null, lead: ScreenPoint | null = null, pipper: ScreenPoint | null = null;
    if (v && def?.kind === 'ground') {
      const p = gunPose(v, def), dir = _d.set(0, 0, 1).applyQuaternion(p.quat), from = _e.copy(p.pos);
      if (this.view !== 'sight' && def.weapons[v.activeWeapon]?.kind === 'rockets') this.seat.sightDir(v, def, dir);
      const r = this.rayHit(from, dir, 4000, v.id);
      if (this.view === 'sight') {
        aim = this.project(_c.copy(cam.position).addScaledVector(this.lookDir, 1000));
        hovered = this.rayHit(cam.position, cam.getWorldDirection(_d), 4000, v.id).vehicle;
      } else {
        bore = this.project(_c.copy(from).addScaledVector(dir, r.dist < 0 ? 2000 : r.dist));
        hovered = this.rayHit(cam.position, this.seat.gaze, 4000, v.id).vehicle;
        if (this.seat.astray) { this.seat.focus('chase', v, def, _c, 3000); aim = this.project(_c); }
      }
      if (v.lock) lead = this.leadOn(v, def, from);
    } else if (v && def?.kind === 'air') {
      bore = this.project(_c.copy(v.pos).addScaledVector(_b.set(0, 0, 1).applyQuaternion(v.quat), 1200));
      const wd = def.weapons[v.activeWeapon], hit = this.strike.shell ? this.strike.hit : null;
      if (hit) ccip = this.project(hit);
      if (def.rotor) {
        const to = wd?.kind === 'atgm' && !this.input.on('fire') ? null : this.guns.ahead(s, v, def, this.aimDir), far = to ? to.distanceTo(v.pos) : this.rayHit(v.pos, this.aimDir, 3000, v.id).dist;
        this.guns.range = damp(this.guns.range, far < 0 ? 1200 : far, 7, dt);
        if (to) lead = this.project(to);
      } else if (this.guns.update(s, v, def, wd?.kind === 'rockets' ? hit : null, wd?.kind === 'atgm', dt)) {
        pipper = this.project(this.guns.pipper);
        if (this.guns.target) lead = this.project(this.guns.lead);
      }
      aim = this.view === 'bombsight' ? { ...this.project(this.bombsight.mark), ...(!this.bombsight.marked && { visible: false }) } : this.project(_c.copy(v.pos).addScaledVector(this.aimDir, this.guns.range));
    }
    const zoom = this.zoomOf(def);
    return {
      dt, width: w, height: h, session: s, camera: cam, me: this.me!, vehicle: v, def, view: this.view, thermal: this.thermal, aim, bore, pipper,
      zeroM: this.seat.zeroM, pxPerMrad: h / 2 / Math.tan((cam.fov * DEG) / 2) / 1000, zoom, ccip, bomb: this.bombData(v), lead, hovered,
      losses: this.hits.on ? { shade: this.hits.shade, under: this.hits.box } : this.blindHits.on ? { shade: this.blindHits.shade, under: null } : null,
      film: this.lostWords,
      cruise: def?.kind === 'ground' ? this.cruise : 0,
      keysHeld: { map: store.get().mapMode !== 'off', radio: this.input.on('radio') },
    };
  }
  private get lostWords(): FilmWords | null {
    if (this.diedAt === null || !this.remains || store.get().screen !== 'battle' || this.nuke.on) return null;
    const own = this.hudOverlay.feeds.ownDeath, t = this.session!.world.time, { film, skippedAt } = this;
    const say = film.on ? film.words! : own && !own.killer && !this.death ? plainWords(own.cause, own.leftArea ?? false) : NO_WORDS;
    const last = lastStand(this.session!.world), dusk = film.on ? say.dark : last ? 0 : smooth(WRECK_S - DUSK_S, WRECK_S - 0.05, t - this.diedAt), out = skippedAt === null ? 0 : smooth(0, OUT_S, t - skippedAt);
    return { ...say, dark: Math.max(dusk, out), skip: last && !film.on ? 0 : smooth(this.skipFrom, this.skipFrom + 0.3, t) };
  }
  private bombData(v: VehicleState | null) {
    const { strike, bombsight, bombcam } = this;
    if (this.view === 'bombcam') return { altM: bombcam.altM, speedMs: bombcam.speed, fallS: bombcam.fallS, hit: v3(bombcam.hit), armed: strike.armed };
    if (this.view !== 'bombsight' || !v || !strike.shell) return null;
    const fallS = strike.shell.type === 'NUKE' ? NUKE.fallS : fallTime(v.pos, v.vel, strike.shell, bombsight.hit.y, this.session!.world.weather.wind);
    return { altM: v.pos.y - bombsight.hit.y, speedMs: Math.hypot(v.vel.x, v.vel.z), fallS, hit: v3(bombsight.hit), armed: strike.armed };
  }
  private leadOn(v: VehicleState, def: GroundDef, from: THREE.Vector3): ScreenPoint | null {
    const t = this.session!.world.vehicles.get(v.lock!.targetId), sh = def.weapons.find((w) => w.kind === 'autocannon' || w.kind === 'mg')?.ammo[0]?.shell;
    return t && sh ? this.project(leadPoint(from, _b.set(0, 0, 0), t.pos, t.vel, sh, new THREE.Vector3())) : null;
  }
}
