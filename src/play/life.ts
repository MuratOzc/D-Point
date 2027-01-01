import { PerspectiveCamera } from 'three';
import type { AudioEngine } from '../sound/index.ts';
import { smooth } from '../core/math.ts';
import type { SimEvent } from '../core/types/events.ts';
import type { HitReport } from '../core/types/hits.ts';
import type { VehicleId } from '../core/types/ids.ts';
import type { SpawnOptions } from '../core/types/input.ts';
import type { VehicleState } from '../core/types/state.ts';
import { enlisted, getDef } from '../content/index.ts';
import { spawnCost } from '../battle/match/spawn.ts';
import { NUKE, RESTART_S, lastStand } from '../battle/match/consts.ts';
import type { NetSession } from '../net/client.ts';
import type { QualityTier } from '../view/gpu/quality.ts';
import type { Muster } from '../view/scenes/muster.ts';
import type { Overlook } from '../view/scenes/overlook.ts';
import type { Drop } from './camera/drop.ts';
import { AGAIN_S, NO_WORDS, WRECK_S, lostWords, type Death, type Film, type FilmWords } from './camera/film.ts';
import { NukeView } from './camera/nukeView.ts';
import { guard } from './guard.ts';
import type { HudOverlay } from './hud/index.ts';
import type { Commands } from './input/commands.ts';
import type { Input } from './input/Input.ts';
import type { Overlays } from './input/overlays.ts';
import type { Battle } from './session/battle.ts';
import type { Picture } from './stage/picture.ts';
import { Ride } from './ride.ts';
import type { Station } from './station.ts';
import { store } from './store.ts';

const SKIP_S = 1, OUT_S = 0.25, BEFORE_S = 1.8, REST_S = 1.5, DUSK_S = 0.25, LAST_DUSK_S = 0.5, USED_S = 3;
const FILM_PIXELS: Record<QualityTier, number> = { low: 0.8e6, medium: 1.3e6, high: 2.1e6, ultra: 3.2e6 };

export interface LifeParts { battle: Battle; station: Station; commands: Commands; input: Input; overlays: Overlays; picture: Picture; muster: Muster; hud: HudOverlay; audio: AudioEngine; film: Film; overlook: Overlook; drop: Drop; }

export class Life {
  readonly film: Film;
  readonly nuke = new NukeView();
  readonly ride: Ride;
  remains: VehicleState | null = null;
  hurt = 0;
  private death: Death | null = null;
  private wound: HitReport | null = null;
  private lastVehicleId: number | null = null;
  private diedAt: number | null = null;
  private skipFrom = 0;
  private skippedAt: number | null = null;
  private restAt: number | null = null;
  private killsBefore = 0;
  private readonly ahead = new PerspectiveCamera();
  private readonly parts: LifeParts;

  constructor(parts: LifeParts) { this.parts = parts; this.film = parts.film; this.ride = new Ride(parts.battle, parts.station); }

  get inBattle(): boolean { return store.get().screen === 'battle' && !this.film.rolling && !this.nuke.on; }
  get seen(): VehicleState | null {
    const { watched, session } = this.parts.battle;
    return watched ?? (this.remains && (session?.world.vehicles.get(this.remains.id) ?? this.remains));
  }
  get died(): boolean { return this.diedAt !== null; }
  /** What stands over the own wreck once the kill cam is over, or from the start if there is none. */
  get loss(): { def: VehicleId; left: boolean; why: string; kills: number } | null {
    const { battle, hud } = this.parts, { remains } = this, w = battle.session?.world;
    if (this.diedAt === null || !remains || !w || store.get().screen !== 'battle' || this.nuke.on || this.ride.on || this.film.on || (this.restAt === null && this.death) || lastStand(w)) return null;
    const own = hud.feeds.ownDeath, left = own?.cause === 'bailout';
    return { def: remains.defId, left, why: own && !own.killer && !left ? lostWords(own.cause, own.leftArea ?? false) : '', kills: Math.max(0, (battle.me?.kills ?? 0) - this.killsBefore) };
  }
  private get canPay(): boolean { const { me, session } = this.parts.battle; return !!me && enlisted(session!.world, me.team).some((d) => spawnCost(d) <= me.sp); }
  get canRide(): boolean { const { battle } = this.parts; return this.died && !this.nuke.on && !battle.vehicle && battle.session?.world.phase !== 'ended' && this.ride.possible; }
  get filming(): boolean {
    const w = this.parts.battle.session!.world;
    return this.nuke.on && w.endReason === 'nuke' && w.clock > RESTART_S;
  }

  reset() {
    this.lastVehicleId = this.diedAt = this.death = this.remains = this.restAt = null;
    this.film.stop();
    this.nuke.stop();
    this.ride.stop();
  }
  spawn(id: VehicleId, opts: SpawnOptions): string | null {
    const { session } = this.parts.battle;
    if (!session) return 'No battle';
    const err = session.spawn(id, opts);
    if (err) return err;
    this.deployed();
    return null;
  }
  takeOver(vehicleId: number) {
    const s = this.parts.battle.session, v = s?.world.vehicles.get(vehicleId);
    if (!v || s?.mode !== 'online') return 'That vehicle has just been lost. Choose another';
    const err = (s as NetSession).take(vehicleId);
    if (!err) this.deployed();
    return err;
  }
  private deployed() {
    this.parts.audio.ui('deploy');
    const { overlook, drop, picture } = this.parts;
    if (overlook.pose(picture.camera)) drop.begin(picture.camera, overlook.fov);
    store.set({ screen: 'battle', escOpen: false });
    this.parts.overlays.takeMouse();
  }

  isMine(vehicleId: number): boolean { return vehicleId === (this.parts.battle.me?.vehicleId ?? null) || vehicleId === this.lastVehicleId; }
  struck(r: HitReport) {
    this.hurt = Math.min(1, this.hurt + (r.outcome === 'ricochet' || r.outcome === 'nopen' ? 0.25 : 0.7));
    this.wound = r;
    if (r.outcome === 'kill') store.set({ lastDeath: r });
  }
  filmArrived({ film, shell }: Extract<SimEvent, { t: 'film' }>) {
    const { battle } = this.parts, report = typeof film.report === 'number' ? (this.wound?.id === film.report ? this.wound : null) : film.report, v = battle.session!.world.vehicles.get(battle.me?.vehicleId ?? this.lastVehicleId ?? -1);
    this.death = v ? { film, shell: shell ?? null, report, victim: v.defId, look: v.look, team: v.team, wreckId: v.id } : null;
    store.set({ filmed: this.death !== null, ...(report && { lastDeath: report }) });
    this.premiere();
  }
  nukeNews(e: Extract<SimEvent, { t: 'nuke' }>) {
    const { battle, station, input } = this.parts, { screen, escOpen } = store.get();
    if (e.stage === 'released' && (screen === 'deploy' || escOpen)) store.set({ toast: `${e.team === battle.me?.team ? 'Your team has' : 'The enemy has'} dropped the nuclear bomb. It goes off in ${NUKE.fallS} seconds.` });
    if (e.stage === 'stopped' && (screen === 'deploy' || escOpen)) store.set({ toast: `${e.by} stopped the nuclear bomb.` });
    if (e.stage !== 'detonated' || !e.pos) return;
    this.film.stop();
    this.ride.stop();
    this.nuke.start(e.pos, battle.session!.map, battle.stage!.sky.sunDir);
    station.view = 'nuke';
    input.release();
    input.grip.drop();
    store.set({ screen: 'battle', escOpen: false, scoreboard: false, toast: null });
  }

  rideAlong() {
    const { input } = this.parts;
    if (!this.canRide || !this.ride.start(this.remains?.pos ?? null)) return;
    this.film.stop();
    input.release();
    input.grip.drop();
    store.set({ screen: 'battle', escOpen: false });
  }
  /** From watching to the vehicles; the way back is `rideAlong`. */
  choose() {
    if (!this.ride.on || lastStand(this.parts.battle.session!.world)) return;
    this.ride.stop();
    this.parts.input.release();
    store.set({ screen: 'deploy', escOpen: false });
  }
  endRide() {
    if (!this.ride.on || lastStand(this.parts.battle.session!.world)) return;
    this.ride.stop();
    this.parts.input.release();
    this.go();
  }
  playKillCam() {
    const { battle, input } = this.parts;
    if (!this.death || !battle.stage || this.film.on) return;
    this.ride.stop();
    input.release();
    store.set({ screen: 'battle' });
    this.restAt = null;
    this.skipFrom = battle.session!.world.time;
    this.skippedAt = null;
    this.roll(AGAIN_S);
  }
  private premiere() {
    if (this.diedAt === null || !this.death || this.nuke.on || this.ride.on || store.get().screen !== 'battle' || !store.get().settings.killCam) return;
    this.roll(Math.max(AGAIN_S, BEFORE_S - (this.parts.battle.session!.world.time - this.diedAt)));
  }
  private roll(wreck: number) {
    const { battle, picture } = this.parts, st = battle.stage!, s = battle.session!, { levels, tier } = picture.quality;
    this.film.start(this.death!, { scene: st.scene, fx: st.fx, map: s.map, rigs: st.rigs, world: s.world, adopt: (o) => st.adopt(o), crisp: levels.shadows === 'high', pixels: FILM_PIXELS[tier] }, wreck);
  }
  skip(): boolean {
    const w = this.parts.battle.session!.world;
    if (this.diedAt === null || (!this.film.on && lastStand(w))) return false;
    if (w.time >= this.skipFrom) this.skippedAt ??= w.time;
    return true;
  }
  dropFilm() {
    if (!this.film.on) return;
    guard(() => this.film.stop());
    if (this.diedAt !== null) this.skippedAt = -Infinity;
  }
  advanceFilm(dt: number) {
    const { station } = this.parts;
    if (this.film.on && store.get().screen !== 'battle') this.film.stop();
    this.film.update(dt);
    if (this.film.rolling) station.view = 'killcam'; else if (station.view === 'killcam') station.view = 'spectate';
  }
  foresee(camera: PerspectiveCamera) {
    const { ahead, film } = this, { battle, muster } = this.parts;
    if (this.diedAt === null || store.get().screen !== 'battle') return;
    if (film.on && !film.rolling) ahead.fov = film.place(ahead, 0); else if (!muster.last(ahead)) return;
    ahead.aspect = camera.aspect;
    battle.stage!.props.expect(ahead);
  }

  track() {
    const { battle, station, input, overlays } = this.parts, s = battle.session!, v = battle.vehicle, { screen } = store.get(), { grip } = input;
    if (this.filming) return;
    if (v && v.id !== this.lastVehicleId) this.board(v);
    if (v && screen === 'deploy') store.set({ screen: 'battle', lastDeath: null, escOpen: false });
    if (v && store.get().screen === 'battle' && !store.get().escOpen && grip.state === 'free') overlays.takeMouse();
    if (!v && this.lastVehicleId !== null && this.diedAt === null) this.die(this.lastVehicleId);
    const waiting = (s as Partial<NetSession>).spawning === true, last = lastStand(s.world), left = s.world.clock - RESTART_S, dusk = last && left < LAST_DUSK_S;
    if (this.ride.on && (!this.ride.update() || (s.world.phase === 'ended' && !last))) this.endRide();
    if (dusk !== store.get().dusk) store.set({ dusk });
    if (last && this.film.on && this.film.t < -AGAIN_S && this.film.hitIn > left) this.film.stop();
    if (screen === 'battle' && !v && !waiting && this.diedAt === null) { grip.drop(); store.set({ screen: 'deploy' }); }
    if (screen === 'battle' && !waiting && !this.ride.on && this.diedAt !== null && ((this.skippedAt !== null && s.world.time - this.skippedAt > OUT_S) || (this.film.on ? this.film.over : s.world.time - (this.restAt ?? this.diedAt) > (this.restAt === null ? WRECK_S : REST_S)))) {
      const filmed = this.film.on;
      this.film.stop();
      station.view = 'spectate';
      this.skippedAt = null;
      if (last) return;
      if (filmed && s.world.phase !== 'ended') this.restAt = s.world.time; else this.go();
    }
    if (s.world.phase === 'ended' && (!last || screen === 'deploy') && screen !== 'results' && screen !== 'loading') { grip.drop(); store.set({ screen: 'results', escOpen: false }); }
    if (s.world.phase !== 'ended' && screen === 'results') store.set({ screen: 'deploy', lastDeath: null });
    if (v && store.get().screen === 'results' && !this.nuke.on) { station.lookUp(v); battle.stage!.rigs.get(v.id)?.setFirstPerson(false); }
  }
  /** Where a loss leads: to the vehicles if one can be paid, else to the team mates. */
  private go() {
    const { battle, input } = this.parts;
    input.grip.drop();
    this.restAt ??= -Infinity;
    if (battle.session!.world.phase === 'ended') { store.set({ screen: 'results', escOpen: false }); return; }
    if (!this.canPay && this.canRide) { this.rideAlong(); return; }
    store.set({ screen: 'deploy', escOpen: false });
  }
  private board(v: VehicleState) {
    const { battle, station, commands } = this.parts, s = battle.session!;
    this.film.stop();
    this.ride.stop();
    this.death = this.wound = null;
    store.set({ filmed: false });
    this.lastVehicleId = v.id;
    this.diedAt = this.remains = this.restAt = null;
    this.killsBefore = battle.me?.kills ?? 0;
    const onItsWay = station.board(v, getDef(v.defId), s.mode === 'online' && s.world.time - v.bornAt > USED_S);
    commands.board(v, onItsWay);
  }
  private die(vehicleId: number) {
    const { battle, station } = this.parts, w = battle.session!.world, lost = w.vehicles.get(vehicleId);
    this.diedAt = w.time;
    this.skipFrom = w.time + SKIP_S;
    this.skippedAt = null;
    if (lost && !this.nuke.on) {
      this.remains = lost;
      battle.stage!.rigs.get(lost.id)?.setFirstPerson(false);
      station.stepOut(lost);
    }
    this.premiere();
  }

  get words(): FilmWords | null {
    if (this.diedAt === null || !this.remains || store.get().screen !== 'battle' || this.nuke.on || this.ride.on) return null;
    const w = this.parts.battle.session!.world, t = w.time, { film, skippedAt, restAt } = this, say = film.on ? film.words! : NO_WORDS;
    const last = lastStand(w), dusk = film.on ? say.dark : last ? 0 : restAt === null ? smooth(WRECK_S - DUSK_S, WRECK_S - 0.05, t - this.diedAt) : Math.max(1 - smooth(0, DUSK_S, t - restAt), smooth(REST_S - DUSK_S, REST_S - 0.05, t - restAt)), out = skippedAt === null ? 0 : smooth(0, OUT_S, t - skippedAt);
    return { ...say, dark: Math.max(dusk, out), skip: !film.on ? 0 : smooth(this.skipFrom, this.skipFrom + 0.3, t) };
  }
}
