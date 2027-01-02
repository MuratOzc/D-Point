import type * as THREE from 'three';
import type { BattleMap } from '../world/types.ts';
import { handheld } from '../core/handheld.ts';
import type { Era, MapId, V3 } from '../core/types/ids.ts';
import type { SimEvent, SurfaceKind } from '../core/types/events.ts';
import type { WorldState } from '../core/types/state.ts';
import { getDef } from '../content/index.ts';
import type { GameMap } from '../world/map.ts';
import { Ambience } from './ambience.ts';
import { Bank, battleSounds, menuSounds } from './bank.ts';
import { Breaking } from './breaking.ts';
import { Contacts } from './contacts.ts';
import { Heavy } from './heavy.ts';
import { Cues, type UiSound } from './cues.ts';
import { Ear, Travel, point } from './ear.ts';
import { Engines } from './engines.ts';
import { Guns } from './guns.ts';
import { Impacts } from './impacts.ts';
import { Loops } from './loops.ts';
import { Mixer, NOMINAL, type VolumeMix } from './mixer.ts';
import { Radio, type RadioMode } from './radio/index.ts';
import { Service } from './service.ts';
import { emit, vary, type Stage } from './stage.ts';
import { Voices, type Play } from './voices.ts';

export type { UiSound } from './cues.ts';
export type { VolumeMix } from './mixer.ts';
export type { RadioMode } from './radio/index.ts';

const IDLE_MS = 450;

interface Rig { ctx: BaseAudioContext; bank: Bank; mix: Mixer; ear: Ear; travel: Travel; voices: Voices; loops: Loops; engines: Engines; guns: Guns; breaking: Breaking; contacts: Contacts; heavy: Heavy; impacts: Impacts; service: Service; ambience: Ambience; cues: Cues; radio: Radio; }

export class AudioEngine {
  private rig: Rig | null = null;
  private live: AudioContext | null = null;
  private volumes: VolumeMix = { ...NOMINAL };
  private voicesOn: RadioMode = 'all';
  private map: BattleMap | null = null;
  private stage: Stage | null = null;
  private world: WorldState | null = null;
  private paused = false;
  private pausedAt = 0;
  private running = false;
  private lastUpdate = 0;
  private watch = 0;
  private me: string | null = null;
  private ownId: number | null = null;
  private closed = false;

  constructor(offline?: BaseAudioContext) {
    if (offline) this.build(offline);
  }

  resume() {
    if (this.closed) return;
    if (this.live) { if (this.live.state !== 'running' && !document.hidden) this.wake(this.live); return; }
    if (this.rig || typeof AudioContext === 'undefined') return;
    const ctx = new AudioContext({ latencyHint: 'interactive', ...(handheld() && { sampleRate: 24000 }) });
    this.live = ctx;
    this.build(ctx);
    this.wake(ctx);
    document.addEventListener('visibilitychange', this.onVisible);
    this.watch = window.setInterval(() => this.guard(), 200);
    void this.load(this.map?.id ?? null, this.world?.era ?? null);
  }
  /** iPhones may refuse, for example during a call. The next touch asks again. */
  private wake(ctx: AudioContext) { ctx.resume().catch(() => {}); }
  private build(ctx: BaseAudioContext) {
    const bank = new Bank(ctx), mix = new Mixer(ctx), ear = new Ear(), travel = new Travel(ear), voices = new Voices(ctx, bank, mix, ear), loops = new Loops(ctx, bank, mix), engines = new Engines(), breaking = new Breaking();
    mix.out.connect(ctx.destination);
    mix.setVolumes(this.volumes);
    this.rig = { ctx, bank, mix, ear, travel, voices, loops, engines, guns: new Guns(engines), breaking, contacts: new Contacts(), heavy: new Heavy(), impacts: new Impacts(breaking), service: new Service(), ambience: new Ambience(ctx, bank, mix), cues: new Cues(), radio: new Radio(ctx, mix.bus.ui) };
    this.rig.radio.setMode(this.voicesOn);
    this.stand(this.rig, this.map);
  }
  async load(map: MapId | null, era: Era | null) {
    const r = this.rig;
    if (!r) return;
    const battle = map ? battleSounds(map, era) : [];
    if (era) r.bank.keep(battle);
    await Promise.all([r.bank.load(menuSounds()), map ? r.bank.load(battle) : null, map ? r.mix.loadEcho(r.bank) : null]);
  }

  setVolumes(v: VolumeMix) {
    this.volumes = { ...v };
    this.rig?.mix.setVolumes(v);
  }
  setRadio(mode: RadioMode) {
    this.voicesOn = mode;
    this.rig?.radio.setMode(mode);
  }
  setPaused(p: boolean) {
    if (p === this.paused) return;
    this.paused = p;
    const r = this.rig;
    if (!r) return;
    if (p) { this.pausedAt = r.ctx.currentTime; r.radio.pause(); } else {
      const gone = r.ctx.currentTime - this.pausedAt;
      r.travel.delay(gone);
      r.guns.delay(gone);
      r.breaking.delay(gone);
      r.heavy.delay(gone);
      r.cues.delay(gone);
      r.radio.delay(gone);
    }
    if (this.running) r.mix.setWorld(!p, p ? 0.05 : 0.12);
  }
  setMap(map: BattleMap | null, me: string | null = null) {
    this.map = map;
    this.me = me;
    if (!this.rig) return;
    this.stand(this.rig, map);
    if (map) void this.load(map.id, null);
  }
  private stand(r: Rig, map: BattleMap | null) {
    r.ear.map = map;
    r.breaking.setMap(map);
    r.heavy.setMap(map);
    r.ambience.map = map as GameMap | null;
  }
  ui(s: UiSound) {
    const r = this.rig;
    if (r) r.cues.ui({ voices: r.voices, now: r.ctx.currentTime }, s);
  }
  praise(level: number) {
    const r = this.rig;
    if (r) r.cues.praise({ voices: r.voices, mix: r.mix, now: r.ctx.currentTime }, level);
  }
  collapse(at: V3, surface: SurfaceKind, tonnes: number) {
    const s = this.heard();
    if (s) this.rig!.breaking.land(s, at, surface, tonnes);
  }
  ice(at: V3, stage: 'crack' | 'break' | 'hole', power: number) {
    const s = this.heard();
    if (!s) return;
    const p = point(at), k = Math.min(1, Math.max(0, power));
    if (stage === 'crack') emit(s, p, { name: 'ice_crack', lufs: -28 + 9 * k, ref: 12, exp: 0.62, reach: 1100, bus: 'combat', rate: vary(0.14), prio: -2, echo: -16 });
    else emit(s, p, { name: stage === 'break' ? 'ice_break' : 'ice_hole', lufs: -20 + 6 * k, ref: 12, exp: 0.65, reach: 1600, bus: 'combat', rate: (1.08 - 0.16 * k) * vary(0.04), prio: 10, echo: -15 });
  }
  private heard() {
    if (!this.rig || !this.stage || !this.world || this.paused) return null;
    this.stage.now = this.rig.ctx.currentTime;
    return this.stage;
  }

  onEvent(e: SimEvent, world: WorldState, localVehicleId: number | null) {
    const r = this.rig;
    if (!r || this.closed) return;
    const s = this.at(r, world, localVehicleId, 0), voiced = r.radio.onEvent(e, world, s.me);
    switch (e.t) {
      case 'shot': r.guns.shot(s, e); if (e.shell.caliberMm >= 37) r.ambience.startle(e.vehicleId === s.ownId ? 1 : 0.35); break;
      case 'impact': r.impacts.ground(s, e); break;
      case 'armorHit': r.impacts.armor(s, e); break;
      case 'explosion': r.impacts.boom(s, e.pos, e.tntKg, e.surface); r.ambience.startle(0.5); break;
      case 'hit': {
        const { victimId, outcome, parts, victimDef } = e.report, v = world.vehicles.get(victimId);
        if (victimId === s.ownId && parts.some((p) => p.killed) && outcome !== 'kill') r.cues.damaged(s);
        if (v && parts.some((p) => p.killed && p.kind === 'module' && getDef(victimDef).modules[p.index]?.type === 'barrel')) r.impacts.barrel(s, v);
        break;
      }
      case 'kill': r.impacts.death(s, e); break;
      case 'zone': r.cues.zone(s, e); break;
      case 'prop': r.breaking.prop(s, e.propId); break;
      case 'smoke': r.impacts.smoke(s, e); break;
      case 'flare': r.impacts.flare(s, e); break;
      case 'track': {
        const v = world.vehicles.get(e.vehicleId);
        if (v && e.vehicleId === s.ownId) s.voices.play({ name: 'track_break', lufs: -23, bus: s.cabin === 'open' ? 'combat' : 'crew', pan: e.side === 'l' ? -0.35 : 0.35, prio: 12 });
        else if (v) emit(s, v.pos.clone(), { name: 'track_break', lufs: -25, ref: 10, exp: 0.8, bus: 'combat', reach: 600 });
        break;
      }
      case 'reloaded': if (e.vehicleId === s.own?.id) r.guns.reloaded(s, e.weapon); break;
      case 'artillery': case 'radio': case 'ping': r.cues.chatter(s, e.team === s.team && !voiced); break;
      case 'chat': r.cues.chatter(s, !e.teamOnly || e.team === s.team); break;
      case 'nuke': r.cues.nuke(s, e); break;
      case 'notice': r.cues.notice(s, e); break;
      case 'reward': r.cues.reward(s, e); break;
      case 'phase': r.cues.phase(s, e); break;
      case 'lightning': r.ambience.thunder(s, e); break;
      case 'crater': r.heavy.shift(s, e.crater); break;
      case 'ruins': r.heavy.reset(); break;
      case 'spawn': case 'lased': break;
    }
  }

  setFilm(on: boolean) { this.rig?.mix.stepBack(on); }
  film(e: Extract<SimEvent, { t: 'shot' | 'armorHit' | 'explosion' }>, world: WorldState): void {
    const s = this.heard();
    if (!s) return;
    const { voices } = s, r = this.rig!, past: Stage = { ...s, world, own: null, ownId: null, cabin: 'open', voices: Object.create(voices, { play: { value: (p: Play) => voices.play({ ...p, bus: 'cine' }) } }) as Voices };
    if (e.t === 'shot') r.guns.shot(past, e); else if (e.t === 'armorHit') r.impacts.armor(past, e); else r.impacts.boom(past, e.pos, e.tntKg, e.surface);
  }
  update(dt: number, camera: THREE.PerspectiveCamera, world: WorldState, localVehicleId: number | null, interior: boolean) {
    this.lastUpdate = performance.now();
    const r = this.rig;
    if (!r || this.closed || r.ctx.state === 'closed') return;
    if (this.world !== world) this.enter(r, world);
    if (!this.running) {
      this.running = true;
      r.mix.setWorld(!this.paused, 0.4);
    }
    if (this.paused) {
      if (r.ctx.currentTime - this.pausedAt > 0.35) r.loops.flush();
      return;
    }
    r.ear.place(camera.position, camera.quaternion, dt);
    r.ear.destroyed = world.destroyed;
    const s = this.at(r, world, localVehicleId, dt);
    s.cabin = !s.own || !interior ? 'open' : getDef(s.own.defId).kind === 'air' ? 'cockpit' : 'hull';
    r.mix.setCabin(s.cabin);
    r.breaking.update(s);
    r.impacts.update(s);
    r.travel.flush(s.now);
    r.engines.update(s);
    r.contacts.update(s);
    r.heavy.update(s);
    r.guns.update(s);
    r.service.update(s);
    r.ambience.update(s);
    r.cues.update(s);
    r.radio.update(world, s.me);
    r.mix.talk(r.radio.speaking);
    r.loops.flush();
    r.voices.update();
  }

  private enter(r: Rig, world: WorldState) {
    this.leaveWorld(r);
    this.world = world;
    this.ownId = null;
    void this.load(world.mapId, world.era);
  }
  private leaveWorld(r: Rig) {
    r.travel.clear();
    r.guns.reset();
    r.breaking.reset();
    r.contacts.reset();
    r.heavy.reset();
    r.impacts.reset();
    r.service.reset();
    r.engines.reset();
    r.cues.reset();
    r.radio.reset();
    r.loops.clear();
    r.voices.stopAll();
    r.ambience.clear(r.ctx.currentTime);
    r.ear.reset();
    r.mix.unhush();
    r.mix.talk(false);
  }
  private guard() {
    const r = this.rig;
    if (!r || !this.running || performance.now() - this.lastUpdate < IDLE_MS || document.hidden) return;
    this.running = false;
    r.mix.setWorld(false, 0.15);
    this.leaveWorld(r);
    this.world = null;
  }
  private readonly onVisible = () => {
    if (!this.live || this.closed) return;
    this.lastUpdate = performance.now();
    if (document.hidden) this.live.suspend().catch(() => {}); else this.wake(this.live);
  };

  private at(r: Rig, world: WorldState, local: number | null, dt: number) {
    const own = local === null ? null : world.vehicles.get(local) ?? null;
    if (own) { this.me = own.playerId; this.ownId = own.id; }
    const s = this.stage ??= { bank: r.bank, mix: r.mix, voices: r.voices, loops: r.loops, ear: r.ear, travel: r.travel, now: 0, dt: 0, world, own: null, ownId: null, me: null, team: null, cabin: 'open' };
    s.now = r.ctx.currentTime;
    s.dt = dt;
    s.world = world;
    s.own = own?.alive ? own : null;
    s.ownId = this.ownId;
    s.me = this.me;
    s.team = (this.me === null ? undefined : world.players.get(this.me)?.team) ?? own?.team ?? null;
    return s;
  }
  stats() {
    const r = this.rig;
    return r ? { voices: r.voices.active, loops: r.loops.active, waiting: r.travel.waiting, dropped: r.voices.dropped, stolen: r.voices.stolen, state: r.ctx.state } : { voices: 0, loops: 0, waiting: 0, dropped: 0, stolen: 0, state: 'none' };
  }

  dispose() {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.watch);
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisible);
    const r = this.rig;
    if (r) {
      r.travel.clear();
      r.loops.clear();
      r.ambience.dispose();
      r.voices.dispose();
      r.radio.dispose();
      r.mix.dispose();
      r.bank.close();
    }
    void this.live?.close();
    this.rig = null;
    this.stage = null;
  }
}
