import * as THREE from 'three';
import { DEG, Rng, clamp, wrapPi } from '../core/math.ts';
import type { Bloc, Climate, Era, MapId, VehicleId } from '../core/types/ids.ts';
import type { ControlInput } from '../core/types/input.ts';
import type { DeathCause, VehicleState } from '../core/types/state.ts';
import type { GroundDef } from '../core/types/vehicles.ts';
import type { MapProp } from '../world/types.ts';
import type { SimEvent } from '../core/types/events.ts';
import { BLOCS, blocsFor } from '../content/blocs.ts';
import { getDef, isSled, mayField, roster, startsForward } from '../content/index.ts';
import { cleanLook } from '../content/looks.ts';
import { isMapId, mapInfo } from '../world/maps/list.ts';
import type { Game } from '../play/Game.ts';
import type { ViewMode } from '../play/hud/index.ts';
import { ACTIONS, codesOf, type ActionId } from '../play/input/keys.ts';
import { store, type Screen } from '../play/store.ts';
import { prime } from '../view/prepare/programs.ts';
import { QUALITY, type QualityTier } from '../view/gpu/quality.ts';
import { heliMem } from '../battle/air/heli.ts';
import { airMem } from '../battle/air/state.ts';
import { BotBrain, type Difficulty } from '../battle/bots/index.ts';
import { TICK, neutralInput } from '../battle/match/index.ts';
import { destroyProp, explode } from '../battle/match/blast.ts';
import type { Core } from '../battle/match/core.ts';
import { killVehicle } from '../battle/match/kill.ts';
import { facing } from '../battle/match/movement.ts';
import { removeVehicle } from '../battle/match/wrecks.ts';
import { SoloSession } from '../battle/solo.ts';
import type { GameMap } from '../world/map.ts';
import { gapTo } from '../world/props/shape.ts';
import { canSnow, weatherFrom, weatherKinds } from '../world/weather.ts';
import { PageClock } from './clock.ts';
import { measure } from './cost.ts';
import { LOBBIES, brief, short, strike, tale, think, type Mind } from './scenes.ts';

type Opts = Partial<Record<string, string>>;
type Test = (v: VehicleState | null) => unknown;
interface Order { opts: string; run: (args: string[], o: Opts, rest: string) => unknown; }

const Script = Object.getPrototypeOf(async () => {}).constructor as unknown as new (...a: string[]) => (...a: unknown[]) => Promise<unknown>;
const LEVELS: readonly Difficulty[] = ['cook', 'recruit', 'regular', 'veteran'];
const HUD_EVERY = 6, PROPS_EVERY = 4, CLOSE = 240, SETTLE = 45, TURNTABLE = 150, DRAWN = 4, LOG = 5000;
const PAGES: Record<string, Screen> = { menu: 'menu', solo: 'solo', online: 'online', vehicles: 'hangar', loading: 'loading' };
const VIEWS: readonly ViewMode[] = ['orbit', 'chase', 'sight', 'binocular', 'cockpit', 'bombsight', 'spectate'];
const n1 = (x: number) => Math.round(x * 10) / 10;
const xyz = (p: { x: number; y: number; z: number }) => [n1(p.x), n1(p.y), n1(p.z)];
const need = <T>(x: T | null | undefined, why: string): T => { if (x === null || x === undefined) throw new Error(why); return x; };
const num = (text: string | undefined, or: number) => { const x = text === undefined ? or : Number(text); if (Number.isNaN(x)) throw new Error(`"${text}" is not a number`); return x; };
const ahead = (deg: number, out = new THREE.Vector3()) => out.set(Math.sin(deg * DEG), 0, Math.cos(deg * DEG));
const yawOf = (v: VehicleState) => { const f = new THREE.Vector3(0, 0, 1).applyQuaternion(v.quat); return Math.atan2(f.x, f.z); };
const sky = (text: string, climate: Climate, seed: number) => {
  const [kind = '', hour] = text.split('@'), kinds: readonly string[] = [...weatherKinds(climate), 'golden', 'dawn', 'changing'];
  if (!kinds.includes(kind) || (hour !== undefined && !Number.isFinite(Number(hour)))) throw new Error(`no weather "${text}" here, only ${kinds.join(' ')}, with @hour`);
  return weatherFrom(text, climate, seed);
};
const words = (line: string) => (line.match(/(?:[^\s"]|"[^"]*")+/g) ?? []).map((w) => w.replaceAll('"', ''));

export class Debug {
  readonly clock = new PageClock();
  readonly game: Game;
  private dark = false;
  private still = true;
  private fresh = true;
  private coarse = false;
  private dressed: unknown = null;
  private names = new Map<string, number>();
  private film: ((cam: THREE.PerspectiveCamera) => void) | null = null;
  private goal: (() => THREE.Vector3) | null = null;
  private helm: ((v: VehicleState, c: ControlInput, dt: number) => void) | null = null;
  private log: { at: number; e: SimEvent }[] = [];
  private told = 0;
  private minds = new Map<string, Mind>();
  private director: (() => void) | null = null;
  private head: { yaw: number; pitch: number } | null = null;
  private scale: number | null = null;
  private dice = new Rng(1);
  private seed = 0;
  private turn = 0;
  private simMs = 0;
  private ticks = 0;
  private paged = false;
  private awake = false;
  private pinned = false;

  constructor(game: Game) {
    this.game = game;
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

  async order(line: string) {
    const [verb = '', ...list] = words(line), order = this.orders[verb], o: Opts = {}, args: string[] = [], raw = verb === 'eval' || verb === 'state';
    if (!order) throw new Error(`no order "${verb}"; there are ${Object.keys(this.orders).join(' ')} shot strip reload`);
    if (!raw) for (const w of list) {
      const [, k, v] = /^([a-z]+)=(.*)$/s.exec(w) ?? [];
      if (!k) { args.push(w); continue; }
      if (!order.opts.split(' ').includes(k)) throw new Error(`${verb} knows no "${k}="${order.opts ? `, only ${order.opts}` : ''}`);
      o[k] = v!;
    }
    if (!['map', 'eval', 'page', 'click', 'scale'].includes(verb)) this.solo['smoother'].restore();
    this.dice = new Rng(this.seed ^ Math.imul(++this.turn, 0x9e3779b1));
    if (!raw) this.fresh = true;
    return await order.run(args, o, line.trim().slice(verb.length).trim());
  }

  private get solo(): SoloSession { return need(this.game.session as SoloSession | null, 'the first order must be map'); }
  private get stands(): boolean { return this.clock.held && this.still; }
  private get core(): Core { return this.solo.sim['c']; }
  private get map(): GameMap { return this.solo.map; }
  get me(): VehicleState | null { return this.game.vehicle; }
  private get mine(): VehicleState { return need(this.me, 'you have no vehicle: veh <id>'); }

  private mute<T extends object>(o: T, ...names: (keyof T)[]) {
    for (const n of names) { const f = (o[n] as (...a: unknown[]) => unknown).bind(o); o[n] = ((...a: unknown[]) => (this.dark ? undefined : f(...a))) as T[typeof n]; }
  }

  private step(ms?: number) {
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
  private async run(secs: number, until: Test | null = null) {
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
    this.solo['smoother'].restore();
    return { ran: Math.round(i * TICK * 1000) / 1000, met };
  }
  async picture() {
    const st = this.game.battle.stage, { fresh } = this, { screen } = store.get();
    if (screen === 'loading' && !this.paged) throw new Error('only the loading screen is up: the last map failed');
    if (!st) { if (!this.paged) throw new Error('no battle and no page: map or page first'); await this.settle(); return; }
    if (fresh) { this.dark = true; const n = screen === 'deploy' || screen === 'results' ? TURNTABLE : SETTLE; for (let i = 0; i < n; i++) this.step(); this.dark = false; }
    for (let i = 0; i < 90; i++) {
      this.step(fresh ? undefined : 0);
      await this.clock.breathe();
      if (i >= (fresh ? DRAWN : 0) && !st.props['houses']['waiting'] && !st.sky['reader'].busy) break;
    }
    this.fresh = false;
    await this.settle();
  }
  private get lost(): string { return this.game.picture.renderer.getContext().isContextLost() ? ': the graphics card has dropped the page, order reload' : ''; }
  blank() {
    const { game } = this, cv = new OffscreenCanvas(48, 27), c = cv.getContext('2d', { willReadFrequently: true })!;
    if (!game.battle.stage) return null;
    this.step(0);
    c.drawImage(game.picture.renderer.domElement, 0, 0, 48, 27);
    const { data } = c.getImageData(0, 0, 48, 27);
    for (let i = 4; i < data.length; i++) if (Math.abs(data[i] - data[i % 4]) > 2) return null;
    return `the 3D picture is one flat colour (${data.slice(0, 3).join()})${this.lost}`;
  }
  private async settle() {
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
  private async cost(o: Opts) {
    const list = o.without === undefined ? [] : [this.expression(o.without)(this.me)].flat() as (object | null | undefined)[], running = o.s !== undefined;
    if (list.some((x) => typeof x !== 'object' || !x)) throw new Error('without= is an object of the scene, a pass, or a list of them');
    if (!running) await this.picture(); else this.solo;
    try {
      return await measure({
        renderer: this.game.picture.renderer, frames: running ? Math.round(num(o.s, 1) / TICK) : num(o.n, 48), hidden: list as object[], wall: this.clock.wall, simMs: () => this.simMs,
        warm: () => { this.still = true; this.step(0); },
        frame: () => { this.awake = !running; this.still = !running; try { this.step(); } finally { this.awake = false; this.still = true; } },
      });
    } finally { this.solo['smoother'].restore(); }
  }
  private stop() {
    this.game.picture['last'] = this.clock.hold();
    this.still = true;
    this.solo['acc'] = 0;
    this.solo['smoother'].restore();
  }
  private async live(secs: number): Promise<object> {
    const seen: { at: number; ms: number; js: number; built: number }[] = [], { clock } = this, turn = clock['turn'].bind(clock), { info } = this.game.picture.renderer, t0 = clock.wall();
    let last = NaN, built = info.programs?.length ?? 0;
    clock['turn'] = (t) => {
      const a = clock.wall();
      turn(t);
      const now = info.programs?.length ?? 0;
      if (last) seen.push({ at: a - t0, ms: a - last, js: clock.wall() - a, built: now - built });
      last = a;
      built = now;
    };
    this.still = false;
    clock.go();
    await new Promise((r) => { setTimeout(r, secs * 1000); });
    this.stop();
    clock['turn'] = turn;
    const gaps = seen.map((x) => x.ms).sort((a, b) => a - b), at = (p: number): number => n1(gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * p))] ?? 0);
    return { frames: gaps.length, msP50: at(0.5), msP95: at(0.95), msP99: at(0.99), msMax: at(1), jsP50: n1(seen.map((x) => x.js).sort((a, b) => a - b)[seen.length >> 1] ?? 0), worst: [...seen].sort((a, b) => b.ms - a.ms).slice(0, 5).map((x) => `${n1(x.ms)} ms at ${n1(x.at / 1000)} s, js ${n1(x.js)}${x.built > 0 ? `, ${x.built} shaders built` : ''}`) };
  }

  private vehicle(name: string) {
    if (name === 'me') return this.mine;
    const id = this.names.get(name) ?? (name.startsWith('#') ? Number(name.slice(1)) : NaN);
    return this.solo.world.vehicles.get(id) ?? null;
  }
  private prop(text: string) {
    const [, how, what] = /^(prop|kind):(\w+)$/.exec(text) ?? [], { props } = this.map, gone = this.solo.world.destroyed, at = this.me?.pos ?? this.game.camera.position;
    if (how === 'prop') return need(props[Number(what)], `no ${text}`);
    if (how !== 'kind') return null;
    let best: MapProp | null = null, d = Infinity;
    for (const p of props) if (p.kind === what && !gone.has(p.id)) { const q = Math.hypot(p.x - at.x, p.z - at.z); if (q < d) { d = q; best = p; } }
    return need(best, `none of the kind ${what} stands on this map`);
  }
  private spot(text: string) {
    const v = this.vehicle(text), p = v ? null : this.prop(text);
    if (v) return new THREE.Vector3(v.pos.x, v.pos.y + getDef(v.defId).dims[1] * 0.5, v.pos.z);
    if (p) return new THREE.Vector3(p.x, p.y + p.half[1], p.z);
    const c = text.split(','), x = Number(c[0]), z = Number(c.at(-1)), h = c.length === 3 ? c[1] : '+0', y = Number(h);
    if (c.length < 2 || c.length > 3 || Number.isNaN(x + y + z)) throw new Error(`"${text}" is no place: x,z  x,y,z  x,+h,z  a vehicle's name  prop:<id>  kind:<kind>`);
    return new THREE.Vector3(x, h.startsWith('+') ? this.map.height(x, z) + y : y, z);
  }
  private place(text: string, o: Opts) {
    const [where = '', face = '0'] = text.split('@'), at = this.spot(where), to = Number(face);
    if (o.dist !== undefined) {
      const dir = num(o.dir, 0);
      const y = at.y - this.map.height(at.x, at.z) > 30 ? at.y : -Infinity;
      at.addScaledVector(ahead(dir), num(o.dist, 0));
      at.y = Math.max(y, this.map.height(at.x, at.z));
      return { at, deg: dir + 180 };
    }
    if (!Number.isNaN(to)) return { at, deg: to };
    const t = this.spot(face);
    return { at, deg: Math.atan2(t.x - at.x, t.z - at.z) / DEG };
  }
  private put(v: VehicleState, text: string, o: Opts) {
    const { at, deg } = this.place(text, o), def = getDef(v.defId), { map, game } = this, air = def.kind === 'air', rotor = air && def.rotor;
    if (air) at.y = Math.max(at.y + num(o.up, 0), map.height(at.x, at.z) + (rotor ? def.gearHeight : 60)); else at.y = map.height(at.x, at.z, at.y);
    v.pos.copy(at);
    facing(deg * DEG, air ? null : map.normal(at.x, at.z, new THREE.Vector3(), at.y), v.quat);
    v.vel.set(0, 0, o.kmh === undefined ? (air && !rotor ? Math.min(def.cornerMs, def.vne * 0.75) : 0) : num(o.kmh, 0) / 3.6).applyQuaternion(v.quat);
    v.angVel.set(0, 0, 0);
    v.turretYaw = v.gunPitch = v.trackL = v.trackR = 0;
    v.invulnerableUntil = 0;
    if (air) { airMem.delete(v); heliMem.delete(v); v.gearDown = !!rotor; v.grounded = !!rotor && at.y < map.height(at.x, at.z) + def.gearHeight + 0.1; if (rotor) v.rpm = 1; }
    if (v === this.me) {
      game.station.lookDir.set(0, 0, 1).applyQuaternion(v.quat);
      game.station.aimDir.copy(game.station.lookDir);
      if (def.kind === 'ground') game.station.seat.reset(v, def); else game.station.pilot.reset(v);
    }
    return xyz(v.pos);
  }

  private press(name: string) {
    const code = ACTIONS.some((a) => a.id === name) ? need(codesOf(name as ActionId, this.me ? getDef(this.me.defId).kind : undefined)[0], `${name} has no key here`) : name, { input } = this.game;
    input.touched = performance.now();
    input.held.add(code);
    const { still } = this;
    this.still = false;
    try { input.onPress?.(code, false); } finally { this.still = still; }
    return code;
  }
  private async tap(name: string) {
    const code = this.press(name);
    await this.run(TICK);
    this.game.input.held.delete(code);
  }
  private lay(v: VehicleState, at: THREE.Vector3) {
    const { game } = this;
    if (getDef(v.defId).kind === 'air') game.station.pilot['path'].reset(game.station.aimDir.copy(at).sub(v.pos).normalize()); else game.station.lookDir.copy(at).sub(game.camera.position).normalize();
  }
  private async aim(text: string, o: Opts): Promise<object> {
    const v = this.mine, def = getDef(v.defId), { game } = this, line = new THREE.Vector3(), at = this.spot(text);
    this.goal = () => this.spot(text);
    if (def.kind === 'air') return { aimed: text };
    game.station.seat.zeroM = o.zero === undefined ? (game.station.view === 'sight' ? Math.round(at.distanceTo(v.pos)) : 0) : num(o.zero, 0);
    let calm = 0;
    const laid = await this.run(num(o.max, 20), () => { calm = game.station.seat.sightDir(v, def, line).angleTo(game.commands.control.aim) < 5e-4 ? calm + 1 : 0; return calm > 8; });
    return { laid: laid.met, ran: laid.ran, distM: Math.round(at.distanceTo(v.pos)) };
  }
  private async drive(text: string, o: Opts): Promise<object> {
    const v = this.mine, def = getDef(v.defId), to = this.spot(text), max = num(o.max, 180), t0 = this.solo.world.time, near = num(o.arrive, def.kind === 'air' ? 250 : 5);
    const left = () => Math.hypot(to.x - v.pos.x, to.z - v.pos.z);
    if (def.kind === 'air') this.goal = () => to;
    else {
      const path = [...this.map.findPath(v.pos.x, v.pos.z, to.x, to.z, v.pos.y), to];
      let i = 0;
      this.helm = (_, c) => {
        while (i < path.length - 1 && Math.hypot(path[i].x - v.pos.x, path[i].z - v.pos.z) < 7) i++;
        const p = path[i], err = wrapPi(Math.atan2(p.x - v.pos.x, p.z - v.pos.z) - yawOf(v)), off = Math.abs(err), top = (def as GroundDef).topKmh / 3.6, sp = v.vel.dot(ahead(yawOf(v) / DEG));
        let want = Math.min(num(o.speed, 1) * top, Math.sqrt(6 * Math.max(0.5, left() - 2)));
        want *= off > 1 ? ((def as GroundDef).wheeled || (def as GroundDef).skis ? 0.28 : 0.05) : off > 0.5 ? 0.38 : off > 0.25 ? 0.65 : 1;
        c.steer = clamp(err * 2.4 - v.angVel.y * 0.35, -1, 1);
        c.brake = sp > want + 3.5;
        c.throttle = c.brake ? 0 : (def as GroundDef).airscrew ? Number(sp < want) : clamp(want / top + (want - sp) * 0.35, -0.35, 1);
      };
    }
    try { await this.run(max, () => !v.alive || left() < near); } finally { this.helm = this.goal = null; }
    return { arrived: left() < near, tookS: n1(this.solo.world.time - t0), leftM: n1(left()), pos: xyz(v.pos), alive: v.alive };
  }
  private bot(args: string[], o: Opts): object | void {
    const s = this.solo, { game } = this, named = args[0] !== undefined && (args[0] === 'me' || this.names.has(args[0]) || args[0].startsWith('#')), who = named ? args[0] : 'me', level = (named ? args[1] : args[0]) ?? 'regular';
    const p = who === 'me' ? s.localPlayerId : need(this.vehicle(who), `no vehicle "${who}"`).playerId;
    if (level === 'off') { if (who === 'me') this.helm = null; else { this.minds.delete(p); s.sim.setInput(p, neutralInput()); } return; }
    if (!LEVELS.includes(level as Difficulty)) throw new Error(`"${level}" is neither a vehicle here nor one of ${LEVELS.join(' ')}`);
    const target = o.target === undefined ? null : need(this.vehicle(o.target), `no vehicle "${o.target}"`), own = s.world.players.get(p)!, mind: Mind = { brain: new BotBrain(p, level as Difficulty, num(o.seed, 5)), target: target?.id ?? null };
    if (target?.team === own.team) throw new Error(`${o.target} is on the side of ${who}`);
    if (target) target.invulnerableUntil = 0;
    if (who !== 'me') { this.minds.set(p, mind); return { flies: who, target: o.target ?? 'its own choice' }; }
    let acc = 1, last: ReturnType<BotBrain['think']> | null = null;
    this.helm = (_, c, dt) => {
      acc += dt;
      if (!last || acc > 0.05) { last = think(s.sim, mind, acc); acc = 0; for (const a of last.actions) s.act(a); }
      const { aim } = c, i = last.input;
      Object.assign(c, i, { aim: aim.copy(i.aim) });
      game.commands.throttle = i.throttle;
      game.station.lookDir.lerp(i.aim, 0.12).normalize();
      game.station.aimDir.copy(i.aim);
    };
  }
  private crews() {
    const { sim } = this.solo;
    this.director?.();
    let i = ++this.ticks;
    for (const [id, m] of this.minds) if (++i % 3 === 0) {
      const { input, actions } = think(sim, m, 3 * TICK);
      sim.setInput(id, input);
      for (const a of actions) sim.act(id, a);
    }
  }

  private async load(id: string, o: Opts): Promise<object> {
    const { game } = this, seed = num(o.seed, 7), veh = o.veh as VehicleId | undefined, era = (o.era ?? (veh ? getDef(veh).era : 'ww2')) as Era, was = game.session?.map as GameMap | undefined;
    if (!isMapId(id)) throw new Error(`no map "${id}"`);
    if (o.q) { game.picture.quality = need(QUALITY[o.q as QualityTier], `no quality "${o.q}"`); this.sharp(); }
    const { climate } = mapInfo(id), difficulty = (o.level ?? 'regular') as Difficulty, own = Math.max(1, num(o.bots, 0)), foes = num(o.foes ?? o.bots, 0), t0 = this.clock.wall();
    const weather = sky(o.weather ?? 'fair@14', climate, seed);
    this.dice = new Rng(this.seed = seed);
    Math.random = () => this.dice.next();
    this.film = this.goal = this.helm = this.head = this.director = null;
    this.minds.clear();
    this.paged = this.pinned = false;
    this.turn = this.ticks = 0;
    this.names.clear();
    this.log.length = this.told = 0;
    this.dark = false;
    this.still = true;
    game.input.held.clear();
    store.set({ callsign: 'Commander', solo: { map: id, era, difficulty, own, foes, weather: 'changing', daytime: 'afternoon', sleds: !!o.sleds } });
    this.clock.go();
    game.leave(false);
    prime(game.picture.renderer, game.picture.quality, canSnow(climate));
    const kept = was?.id === id && was.seed === seed && !o.anew ? was : null;
    const map = kept ?? await game.launch.loadMap(id as MapId, seed, era), built = this.clock.wall();
    const s = new SoloSession({ map, era, weather, callsign: 'Commander', own, foes, difficulty, seed, sleds: !!o.sleds });
    if (o.countries) this.sides(s, o.countries, veh);
    const update = s.update.bind(s), drain = s.drainEvents.bind(s);
    s.update = (dt) => { const t = this.clock.wall(); this.crews(); update(this.clock.held ? TICK : dt); this.simMs += this.clock.wall() - t; };
    s.drainEvents = () => { const l = drain(); for (const e of l) this.log.push({ at: s.world.time, e }); if (this.log.length > 2 * LOG) this.told = Math.max(0, this.told - this.log.splice(0, LOG).length); return l; };
    await game.launch.begin(s);
    this.stop();
    this.dice = new Rng(seed);
    return { map: id, seed, props: map.props.length, mapS: kept ? 'kept' : n1((built - t0) / 1000), loadS: n1((this.clock.wall() - t0) / 1000), ...(veh && { me: this.veh(veh, o) }) };
  }
  private sides(s: SoloSession, own: string, veh: VehicleId | undefined) {
    const { world: w } = s, { team } = w.players.get(s.localPlayerId)!, pair = BLOCS[w.era], other = team === 'blue' ? 'red' : 'blue';
    if (own !== '1' && !pair.includes(own as Bloc)) throw new Error(`countries of ${w.era}: ${pair.join(' ')}`);
    w.blocs = blocsFor(w.era, own === pair[1] ? other : team);
    if (own === '1' && veh && !mayField(w, team, getDef(veh))) w.blocs = blocsFor(w.era, other);
  }
  private sharp() { const { game } = this; if (this.scale) game.picture.quality = { ...game.picture.quality, pixelRatio: this.scale }; if (game.battle.stage) game.picture.resize(); }
  private veh(id: string, o: Opts): object {
    const s = this.solo, p = s.world.players.get(s.localPlayerId)!, def = getDef(id as VehicleId), { game } = this;
    if (p.vehicleId !== null) removeVehicle(this.core, p.vehicleId);
    Object.assign(p, { sp: 1e6, respawnAt: 0 });
    const err = game.spawn(def.id, { point: startsForward(def) ? num(o.point, 1) : 'air', look: cleanLook({ foliage: o.foliage, decal: o.decal }, def.kind) });
    if (err) throw new Error(err);
    p.sp = 3000;
    this.dark = true;
    this.step();
    this.dark = false;
    const v = this.mine;
    v.invulnerableUntil = 0;
    if (o.at) this.put(v, o.at, o);
    if (o.view) this.view(o.view);
    return { id: v.id, pos: xyz(v.pos) };
  }
  private join(id: string, side: 'foe' | 'friend', o: Opts): object {
    const s = this.solo, def = getDef(id as VehicleId), own = s.world.players.get(s.localPlayerId)!.team, team = side === 'friend' ? own : own === 'blue' ? 'red' : 'blue', name = o.as ?? `${id}-${this.names.size + 1}`;
    if (this.names.has(name)) throw new Error(`there is a ${name} already`);
    Object.assign(s.sim.addPlayer(name, name, true, team), { sp: 1e6 });
    const { blocs } = s.world;
    s.world.blocs = undefined;
    const err = s.sim.spawn(name, def.id, { point: startsForward(def) ? 1 : 'air', look: cleanLook({ foliage: o.foliage, decal: o.decal }, def.kind) });
    s.world.blocs = blocs;
    if (err) throw new Error(err);
    const v = s.world.vehicles.get(s.world.players.get(name)!.vehicleId!)!;
    v.invulnerableUntil = 0;
    this.names.set(name, v.id);
    if (o.at) this.put(v, o.at, o);
    return { as: name, id: v.id, pos: xyz(v.pos) };
  }
  private view(name: string) { if (!VIEWS.includes(name as ViewMode)) throw new Error(`views are ${VIEWS.join(' ')}`); this.film = null; this.game.station.view = name as ViewMode; }
  private camera(args: string[], o: Opts) {
    const [text = 'off'] = args, fov = num(o.fov, 55), { game, map } = this;
    if (text === 'off') { this.film = null; return; }
    const v = this.vehicle(text), pitch = num(o.pitch, 0), fixed = (t: string) => { if (this.vehicle(t)) return () => this.spot(t); const p = this.spot(t); return () => p; };
    const orbit = v || o.dist !== undefined, centre = orbit ? fixed(text) : null, look = o.look === undefined ? null : fixed(o.look), stand = orbit ? null : this.place(text, {});
    if (game.station.view !== 'spectate' && game.station.view !== 'orbit') game.station.view = 'chase';
    this.film = (cam) => {
      if (centre) {
        const at = centre(), d = num(o.dist, 14);
        cam.position.copy(at).addScaledVector(ahead(num(o.dir, 160) + (v ? yawOf(v) / DEG : 0)), d);
        cam.position.y = Math.max(at.y + num(o.up, d * 0.25), map.height(cam.position.x, cam.position.z, at.y) + 0.4);
        cam.lookAt(look?.() ?? at);
      } else {
        const { at, deg } = stand!;
        cam.position.copy(at);
        cam.lookAt(look?.() ?? at.clone().add(ahead(deg)).setY(at.y + Math.tan(pitch * DEG)));
      }
      cam.fov = fov;
      cam.near = 0.25;
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
    };
  }
  private weather(text: string): object {
    const w = this.solo.world, st = need(this.game.battle.stage, 'no battle');
    w.weatherPlan = { ...sky(text, this.map.climate, this.map.seed), start: w.weatherPlan.start };
    this.solo.sim.world.weather.age = -1;
    st.sky['age'] = -1e9;
    return { name: w.weatherPlan.name, hours: w.weatherPlan.hours };
  }
  private wreck(args: string[], o: Opts): object {
    const c = this.core, r = num(o.r, 0), text = need(args[0], 'break what?'), one = this.prop(text), before = c.world.destroyed.size;
    if (one && !r) destroyProp(c, one.id, [0, -0.3, 0]);
    else { const at = this.spot(text); for (const p of this.map.queryProps(at.x, at.z, r || 1, [])) if (gapTo(p, at.x, at.y, at.z) <= (r || 1)) destroyProp(c, p.id, [0, -0.3, 0]); }
    return { broke: c.world.destroyed.size - before };
  }
  private blast(text: string, o: Opts): object {
    const c = this.core, at = this.spot(text), before = c.world.destroyed.size, wet = at.y <= this.map.waterLevel;
    explode(c, at, { tntKg: num(o.kg, 5), surface: o.air ? 'air' : wet ? 'water' : this.map.surface(at.x, at.z, at.y), by: { playerId: '', vehicleId: -1, name: 'Debug', team: 'blue', defId: 't34_85', weapon: 'Charge' }, shell: null, skip: -1, dist: 0 });
    return { broke: c.world.destroyed.size - before };
  }
  private async hit(who: string, o: Opts): Promise<object> {
    const c = this.core, on = need(this.vehicle(who), `no vehicle "${who}"`), given = o.by === undefined ? this.mine : this.names.has(o.by) || o.by === 'me' ? need(this.vehicle(o.by), `no vehicle "${o.by}"`) : null, by = given ?? this.mine, from = this.log.length, deg = (t: string | undefined) => (t === undefined ? undefined : num(t, 0));
    if (!on.alive) throw new Error(`${who} is a wreck already`);
    on.invulnerableUntil = 0;
    if (o.kill) for (const p of on.crew) p.hp = Math.min(p.hp, p.max * 0.02);
    const sh = strike(c, { on, by, gun: given ? given.defId : getDef(o.by as VehicleId).id, round: o.round, at: o.at, dir: deg(o.dir), steep: num(o.steep, 0), dist: deg(o.dist) });
    await this.run(1, () => !c.shells.has(sh.s.id));
    const rt = c.vehs.get(on.id);
    if (o.kill && rt && on.alive && rt.proof?.shell === sh.s.def) killVehicle(c, rt, 'crew', sh.by);
    await this.run(TICK);
    const reports = this.log.slice(from).flatMap(({ e }) => (e.t === 'hit' && e.report.victimId === on.id ? [e.report] : []));
    if (!reports.length) throw new Error(`the round did not touch ${who}: is at= outside of it?`);
    return { ...brief(reports.at(-1)!), alive: on.alive };
  }
  private xray(who: string, o: Opts): object | void {
    const { replay } = this.game, id = who === 'off' ? null : need(this.vehicle(who), `no vehicle "${who}"`).id;
    replay.stop();
    if (id === null) return;
    const last = need(this.log.findLast(({ e }) => e.t === 'hit' && e.report.victimId === id)?.e, `${who} has not been hit: hit ${who} first`) as Extract<SimEvent, { t: 'hit' }>;
    replay.play(last.report);
    this.pinned = true;
    replay.seek(num(o.t, replay.length * 0.75));
    return { ...brief(last.report), lengthS: n1(replay.length) };
  }
  private heavy(args: string[], o: Opts): object {
    if (args[0] === 'off') { this.director = null; this.minds.clear(); return { heavy: false }; }
    const s = this.solo, { map } = this, mid = o.at ? this.spot(o.at) : this.mine.pos.clone(), n = num(o.n, 32), rng = new Rng(this.seed ^ 0x51ed270b), list = roster(s.world.era).filter((d) => !isSled(d)), tanks = list.filter((d) => d.kind === 'ground'), planes = list.filter((d) => d.kind === 'air');
    if (this.names.has('H0')) throw new Error('it is heavy already');
    const site = (i: number) => {
      for (let k = 0; ; k++) {
        const a = i * 2.4 + k * 0.37, r = 45 + 170 * Math.sqrt((i + 0.5) / n), x = mid.x + Math.sin(a) * r, z = mid.z + Math.cos(a) * r;
        if (k < 40 && (map.height(x, z) < map.waterLevel + 0.3 || map.queryProps(x, z, 6, []).some((p) => p.half[1] > 0.8))) continue;
        return `${n1(x)},${n1(z)}@${n1(mid.x)},${n1(mid.z)}`;
      }
    };
    const unit = (i: number): { def: VehicleId; at: Opts } => (i % 4 === 3 ? { def: planes[(i >> 2) % planes.length].id, at: { at: `${n1(mid.x + Math.sin(i * 2.4) * 700)},+${300 + i * 12},${n1(mid.z + Math.cos(i * 2.4) * 700)}@${n1(mid.x)},${n1(mid.z)}` } } : { def: tanks[(i - (i >> 2)) % tanks.length].id, at: { at: site(i) } });
    const enter = (i: number) => {
      const { def, at } = unit(i), name = `H${i}`, old = s.world.players.get(name);
      if (old) { s.sim.removePlayer(name); this.names.delete(name); }
      this.join(def, i % 2 ? 'foe' : 'friend', { ...at, as: name });
      this.minds.set(name, { brain: new BotBrain(name, 'regular', this.seed + i), target: null });
    };
    for (let i = 0; i < n; i++) enter(i);
    const gone = new Map<number, number>(), t0 = s.world.time, due = { blast: t0, guns: t0 + 1, smoke: t0 + 0.5 };
    let shots = 0;
    this.director = () => {
      const { time, vehicles, players } = s.world, me = this.me;
      if (me) me.invulnerableUntil = time + 1;
      for (let i = 0; i < n; i++) {
        const v = vehicles.get(players.get(`H${i}`)?.vehicleId ?? -1);
        if (v?.alive) { gone.delete(i); continue; }
        if (!gone.has(i)) gone.set(i, time);
        else if (time - gone.get(i)! > 4) { gone.delete(i); enter(i); }
      }
      if (time >= due.blast) {
        due.blast += 0.3;
        const a = rng.range(0, 6.283), r = rng.range(35, 220), x = mid.x + Math.sin(a) * r, z = mid.z + Math.cos(a) * r, house = shots++ % 4 ? undefined : map.queryProps(x, z, 60, []).find((p) => p.half[1] > 1.5 && !s.world.destroyed.has(p.id)), at = house ?? { x, z };
        this.blast(`${at.x},+1,${at.z}`, { kg: String(house ? 60 : rng.range(2, 12)) });
      }
      if (time >= due.smoke) { due.smoke += 0.6; const i = rng.int(n); if (players.has(`H${i}`)) s.sim.act(`H${i}`, { type: 'smoke' }); }
      if (time >= due.guns) { due.guns += 5; const a = rng.range(0, 6.283); s.sim.act(`H${shots % 2 ? 1 : 0}`, { type: 'artillery', x: mid.x + Math.sin(a) * 120, z: mid.z + Math.cos(a) * 120 }); }
    };
    return { vehicles: n, around: xyz(mid) };
  }
  private async finish(how: string): Promise<object> {
    const w = this.solo.world, { team } = w.players.get(this.solo.localPlayerId)!, foe = team === 'blue' ? 'red' : 'blue';
    if (w.stake === 0) throw new Error('without foes a battle has no end: map ... foes=1');
    if (!['win', 'lose', 'draw'].includes(how)) throw new Error('end win, lose or draw');
    if (w.phase === 'warmup') w.clock = 0;
    if (how !== 'win') w.tickets[team] = 0;
    if (how !== 'lose') w.tickets[foe] = 0;
    const { ran, met } = await this.run(40, () => store.get().screen === 'results');
    if (!met) throw new Error(`no results after ${ran} s, the screen is "${store.get().screen}"`);
    return { ran, results: how };
  }
  private async page(name: string, o: Opts): Promise<object> {
    const { game } = this;
    if (name === 'deploy') return this.muster(o);
    const screen = need(PAGES[name], `pages are ${Object.keys(PAGES).join(' ')} deploy; the results come with "end"`);
    this.clock.go();
    this.film = null;
    if (game.session) game.leave();
    this.paged = true;
    store.set({ callsign: 'Commander', screen, escOpen: false, toast: null, lobbies: LOBBIES, netStatus: name === 'online' ? 'online' : 'offline', loading: name === 'loading' ? { label: 'Growing the forest', f: 0.62 } : null });
    const t0 = this.clock.wall(), ready = () => { const art = document.querySelector('.key-art'); return !art || art.classList.contains('gone') || name === 'solo' || name === 'online'; };
    do { await new Promise((r) => { setTimeout(r, 150); }); if (this.clock.wall() - t0 > 60_000) throw new Error('the hangar never came up'); } while (!ready());
    await this.settle();
    return { page: name };
  }
  private async muster(o: Opts): Promise<object> {
    const s = this.solo, { game } = this, p = s.world.players.get(s.localPlayerId)!;
    if (p.vehicleId !== null) removeVehicle(this.core, p.vehicleId);
    Object.assign(p, { sp: num(o.sp, 3000), respawnAt: 0 });
    game.life['lastVehicleId'] = game.life['diedAt'] = game.life.remains = null;
    this.film = this.helm = this.goal = null;
    store.set({ screen: 'deploy', escOpen: false });
    await this.settle();
    if (o.veh) await this.click(getDef(o.veh as VehicleId).short);
    return { page: 'deploy', ...(o.veh && { veh: o.veh }) };
  }
  private async click(text: string): Promise<object> {
    const want = text.toLowerCase(), plain = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ').trim().toLowerCase(), all = [...document.querySelectorAll<HTMLElement>('button, a, label, summary, [role="button"], [role="tab"]')].filter((e) => e.getClientRects().length);
    const fit = (e: HTMLElement): number => { const t = plain(e.textContent); return t === want || plain(e.ariaLabel) === want ? 0 : [...e.querySelectorAll('*')].some((x) => plain(x.textContent) === want) ? 1 : t.startsWith(want) ? 2 : t.includes(want) ? 3 : 4; };
    const [best] = all.map((e) => ({ e, n: fit(e) })).filter((x) => x.n < 4).sort((a, b) => a.n - b.n);
    if (!best) throw new Error(`nothing to press says "${text}"; there is ${all.slice(0, 40).map((e) => plain(e.textContent).slice(0, 24)).filter(Boolean).join(' | ')}`);
    best.e.click();
    await this.settle();
    return { pressed: plain(best.e.textContent).slice(0, 60) };
  }
  private near(args: string[], o: Opts): object {
    const r = num(o.r, 150), at = o.at ? this.spot(o.at) : this.me?.pos ?? this.game.camera.position, gone = this.solo.world.destroyed, count: Record<string, number> = {}, [kind] = args;
    const list = this.map.queryProps(at.x, at.z, r, []).filter((p) => !gone.has(p.id)).map((p) => ({ p, d: Math.hypot(p.x - at.x, p.z - at.z) })).sort((a, b) => a.d - b.d);
    if (kind) return list.filter(({ p }) => p.kind === kind).slice(0, num(o.n, 12)).map(({ p, d }) => ({ id: p.id, at: xyz(p), deg: Math.round(p.yaw / DEG), half: p.half.map(n1), distM: n1(d) }));
    for (const { p } of list) count[p.kind] = (count[p.kind] ?? 0) + 1;
    return count;
  }
  state(): object {
    const s = this.solo, w = s.world, v = this.me, { game } = this;
    return {
      time: Math.round(w.time * 1000) / 1000, phase: w.phase, view: game.station.view, weather: w.weather.kind, hour: n1(w.weather.hour), alive: [...w.vehicles.values()].filter((x) => x.alive).length, destroyed: w.destroyed.size, craters: w.craters.length,
      ...(v && { me: { id: v.id, def: v.defId, pos: xyz(v.pos), deg: Math.round(yawOf(v) / DEG), kmh: n1(v.vel.length() * 3.6), turretDeg: Math.round(v.turretYaw / DEG), fire: n1(v.fire), weapon: v.activeWeapon, ammo: v.weapons.map((x) => x.ammo.join('/')).join(' | '), reload: n1(v.weapons[v.activeWeapon]?.reload ?? 0) } }),
    };
  }
  hash() {
    const { time, tickets, zones, players, vehicles, shells, craters, destroyed } = this.solo.world, text = JSON.stringify([time, tickets, zones, [...players], [...vehicles], [...shells], craters, [...destroyed]]);
    let a = 0x811c9dc5, b = 0x1b873593;
    for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x5bd1e995) + (b >>> 13); }
    return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
  }
  private expression(text: string): (v: VehicleState | null) => unknown {
    const f = new Function('d', 'g', 's', 'w', 'v', `return (${text})`) as (...a: unknown[]) => unknown;
    return (v) => f(this, this.game, this.game.session, this.game.session?.world, v);
  }

  private readonly orders: Record<string, Order> = {
    map: { opts: 'seed era countries veh at dist dir up kmh view point foliage decal weather bots foes level q anew sleds', run: ([id = ''], o) => this.load(id, o) },
    veh: { opts: 'at dist dir up kmh view point foliage decal', run: ([id = ''], o) => this.veh(id, o) },
    foe: { opts: 'as at dist dir up kmh foliage decal', run: ([id = ''], o) => this.join(id, 'foe', o) },
    friend: { opts: 'as at dist dir up kmh foliage decal', run: ([id = ''], o) => this.join(id, 'friend', o) },
    put: { opts: 'dist dir up kmh', run: ([who = 'me', where], o) => this.put(need(this.vehicle(who), `no vehicle "${who}"`), need(where, 'put <who> <place>'), o) },
    kill: { opts: '', run: ([who = 'me', cause = 'crew']) => { this.solo.sim.destroy(need(this.vehicle(who), `no vehicle "${who}"`).id, cause as DeathCause); } },
    view: { opts: '', run: ([name = 'chase']) => { this.view(name); } },
    cam: { opts: 'look dist dir up fov pitch', run: (args, o) => { this.camera(args, o); } },
    weather: { opts: '', run: ([text = 'fair@14']) => this.weather(text) },
    hour: { opts: '', run: ([h = '14']) => this.weather(`${this.solo.world.weather.kind}@${h}`) },
    run: { opts: '', run: async ([secs = '1'], _, rest) => { const [, until] = /\suntil\s+(.+)$/s.exec(rest) ?? []; return this.run(num(secs, 1), until ? this.expression(until) : null); } },
    live: { opts: '', run: ([secs = '1']) => this.live(num(secs, 1)) },
    aim: { opts: 'zero max', run: ([at = 'off'], o) => { if (at !== 'off') return this.aim(at, o); this.goal = null; return undefined; } },
    fire: { opts: '', run: async () => { const n = this.log.length; await this.tap('fire'); return { shots: this.log.slice(n).filter((x) => x.e.t === 'shot').length }; } },
    tap: { opts: '', run: async (names) => { for (const n of names) await this.tap(n); } },
    down: { opts: '', run: (names) => names.map((n) => this.press(n)) },
    up: { opts: '', run: (names) => { const { held } = this.game.input; if (!names.length) held.clear(); for (const n of names) held.delete(ACTIONS.some((a) => a.id === n) ? codesOf(n as ActionId, getDef(this.mine.defId).kind)[0] : n); } },
    mouse: { opts: '', run: async ([dx = '0', dy = '0']) => { this.game.input.dx += num(dx, 0); this.game.input.dy += num(dy, 0); await this.run(TICK); } },
    drive: { opts: 'speed max arrive', run: ([to = ''], o) => this.drive(to, o) },
    bot: { opts: 'target seed', run: (args, o) => this.bot(args, o) },
    hit: { opts: 'by round at dir steep dist kill', run: ([who = ''], o) => this.hit(who, o) },
    xray: { opts: 't', run: ([who = ''], o) => this.xray(who, o) },
    say: { opts: 'by veh on onveh with cause help foe sp tone', run: async ([kind = '', ...text], o) => { this.core.events.push(tale(this.solo.sim, this.solo.localPlayerId, kind, text.join(' '), o)); await this.run(TICK); } },
    heavy: { opts: 'n at', run: (args, o) => this.heavy(args, o) },
    end: { opts: '', run: ([how = 'win']) => this.finish(how) },
    head: { opts: '', run: ([yaw = 'off', pitch]) => { this.head = yaw === 'off' ? null : { yaw: -num(yaw, 0) * DEG, pitch: num(pitch, 0) * DEG }; if (!this.head) this.game.station.pilot['free'] = false; } },
    page: { opts: 'veh sp', run: ([name = 'menu'], o) => this.page(name, o) },
    click: { opts: '', run: (_, __, rest) => this.click(rest.replaceAll('"', '')) },
    scale: { opts: '', run: ([x = '1']) => { this.scale = num(x, 1); this.sharp(); } },
    cost: { opts: 'n s without', run: (_, o) => this.cost(o) },
    break: { opts: 'r', run: (args, o) => this.wreck(args, o) },
    blast: { opts: 'kg air', run: ([at = ''], o) => this.blast(at, o) },
    near: { opts: 'r at n', run: (args, o) => this.near(args, o) },
    events: { opts: 'full', run: (types, o) => { const l = this.log.slice(this.told).filter((x) => !types.length || types.includes(x.e.t)); this.told = this.log.length; return l.slice(-60).map(({ at, e }) => ({ at: Math.round(at * 100) / 100, ...(o.full ? e : short(e)) })); } },
    state: { opts: '', run: (_, __, rest) => (rest ? this.expression(rest)(this.me) : this.state()) },
    hash: { opts: '', run: () => ({ time: this.solo.world.time, hash: this.hash() }) },
    eval: { opts: '', run: (_, __, rest) => new Script('d', 'g', 's', 'w', 'v', `{${rest}\n}`)(this, this.game, this.game.session, this.game.session?.world, this.me) },
  };
}
