import { Rng } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { BattleMap } from '../../world/types.ts';
import type { ControlInput, PlayerAction, SpawnOptions } from '../../core/types/input.ts';
import type { DeathCause, PlayerState, VehicleState, WorldState } from '../../core/types/state.ts';
import type { Team, VehicleId } from '../../core/types/ids.ts';
import type { WeatherPlan } from '../../core/types/weather.ts';
import { traded } from '../../content/blocs.ts';
import { blankWeather, stepWeather } from '../../world/weather.ts';
import { stepFuel } from '../air/fuel.ts';
import { trackChin } from '../air/chin.ts';
import { breakRotor, rotorGone } from '../air/heli.ts';
import { bladesMeet } from '../air/skid.ts';
import { fitness, tickDamage } from '../damage/index.ts';
import { Ruins, stepStructures } from './structures.ts';
import { act, stepRanging, watchRepair } from './actions.ts';
import { BATTLE_S, TICK, WARMUP_S, armed, neutralInput, type MatchOptions } from './consts.ts';
import { airCollisions, jolt, landRemote, ram, ramRemote, runDown, trample } from './contact.ts';
import { blameOf, emit, isAir, notice, type Core, type VehRt } from './core.ts';
import { pushAside } from '../ground/ram.ts';
import { awaitsShot, stepWeapons } from './fire.ts';
import { fateFits, inBuilding } from './fate.ts';
import { overrun } from './heavy.ts';
import { killVehicle } from './kill.ts';
import { updateLock } from './lock.ts';
import { allowed, moveVehicle } from './movement.ts';
import { Patience } from './patience.ts';
import { acceptPose, recordPose, refillBudget, stepBloom, type ClientPose } from './poses.ts';
import { stepBarrages, stepBoundary, stepClock, stepFlares, stepIncome, stepZones } from './rules.ts';
import { stepService } from './service.ts';
import { SIDES_S, changeSide, takeOver, withdraw } from './seats.ts';
import { stepShells } from './shells.ts';
import { freeRoam, usualStakes } from './size.ts';
import { deploy } from './spawn.ts';
import { stepTows } from './tows.ts';
import { stepTurrets } from './turrets.ts';
import { removeVehicle, stepWreck } from './wrecks.ts';

const POSE_TIMEOUT_S = 0.6;
const NUKE_KEEP = 5;
const FATE_TRIES = 4, FATE_FORGET_S = 6;

export class MatchSim {
  readonly world: WorldState;
  readonly map: BattleMap;
  readonly rng: Rng;
  onOver: (() => void) | null = null;
  private readonly c: Core;
  private readonly o: MatchOptions;

  constructor(o: MatchOptions) {
    this.o = o;
    this.map = o.map;
    this.rng = new Rng(o.seed);
    const stakes = o.stakes ?? usualStakes(o.map.id, o.tickets);
    this.world = {
      time: 0, era: o.era, mapId: o.map.id, weatherPlan: o.weather, weather: blankWeather(), phase: 'warmup', tickets: { blue: 0, red: 0 }, stake: stakes.tickets, winner: null, endReason: null,
      clock: 0, lastsS: o.durationS ?? BATTLE_S, zones: o.map.zones.map((z) => ({ id: z.id, x: z.x, z: z.z, radius: z.radius, control: 0, owner: null, blueIn: 0, redIn: 0 })),
      players: new Map(), vehicles: new Map(), shells: new Map(), smokes: [], craters: [], destroyed: new Set(), burning: new Map(), ...(o.sleds && { sleds: true }), ...(o.blocs && { blocs: o.blocs }), sidesUntil: 0, ...(o.places && { places: o.places }), ...(o.groundOnly && { groundOnly: true }),
    };
    this.c = {
      world: this.world, map: o.map, rng: this.rng, inputs: new Map(), vehs: new Map(), shells: new Map(), players: new Map(), wear: new Map(), ruins: new Ruins(o.seed), stakes, reportAt: { blue: 0, red: 0 },
      flares: [], barrages: [], events: [], nextId: 1, tick: 0, external: !!o.externalMovement, history: false,
    };
    o.map.bind?.(this.world.destroyed);
    o.map.clearCraters?.();
    if (o.sleds) o.map.findPath(0, 0, 1, 1, undefined, true);
    this.begin();
  }
  private begin() {
    const w = this.world, warmup = freeRoam(w) ? 0 : this.o.warmupS ?? WARMUP_S;
    w.tickets.blue = w.tickets.red = w.stake;
    w.winner = w.endReason = null;
    w.phase = warmup > 0 ? 'warmup' : 'battle';
    w.clock = warmup > 0 ? warmup : freeRoam(w) ? 0 : w.lastsS;
    w.sidesUntil = w.time + (this.o.sidesS ?? SIDES_S);
    w.weatherPlan = { ...w.weatherPlan, start: w.time };
    stepWeather(w, w.time, null);
  }

  /** Sets the time before the battle back to its start. */
  waitToBegin() {
    const w = this.world;
    if (w.phase !== 'warmup') return;
    w.clock = this.o.warmupS ?? WARMUP_S;
    w.sidesUntil = w.time + (this.o.sidesS ?? SIDES_S);
  }

  /** World time and entity ids must keep counting. `keepSides`: the teams stay together and may only trade ends, or countries where those matter. */
  restart(o: { weather?: WeatherPlan; keepSides?: boolean } = {}) {
    const w = this.world, c = this.c;
    if (o.weather) w.weatherPlan = o.weather;
    for (const id of [...w.vehicles.keys()]) removeVehicle(c, id);
    w.shells.clear();
    c.shells.clear();
    w.smokes.length = 0;
    w.destroyed.clear();
    c.wear.clear();
    c.ruins.reset();
    w.burning.clear();
    w.craters.length = 0;
    this.map.clearCraters?.();
    c.flares = [];
    c.barrages = [];
    for (const z of w.zones) Object.assign(z, { control: 0, owner: null, blueIn: 0, redIn: 0 });
    const order = [...w.players.values()];
    for (let i = order.length - 1; i > 0; i--) { const j = this.rng.int(i + 1); [order[i], order[j]] = [order[j], order[i]]; }
    const trade = !!o.keepSides && !w.blocs && this.rng.chance(0.5);
    if (w.blocs) w.blocs = traded(w.blocs);
    order.forEach((p, i) => {
      Object.assign(p, { team: (o.keepSides ? (p.team === 'red') !== trade : i % 2) ? 'red' : 'blue', vehicleId: null, sp: c.stakes.startSp, score: 0, kills: 0, airKills: 0, assists: 0, deaths: 0, captures: 0, respawnAt: 0, artilleryAt: 0, nukeReady: false, nukeUsed: false, fought: false });
      c.inputs.set(p.id, neutralInput());
    });
    this.begin();
    emit(c, { t: 'phase', phase: w.phase, winner: null });
  }

  addPlayer(id: string, name: string, bot: boolean, team?: Team, patience = new Patience()): PlayerState {
    let b = 0, r = 0;
    for (const q of this.world.players.values()) if (q.team === 'blue') b++; else r++;
    const p: PlayerState = {
      id, name, bot, team: team ?? (b < r ? 'blue' : r < b ? 'red' : this.rng.chance(0.5) ? 'blue' : 'red'), vehicleId: null, sp: this.c.stakes.startSp, score: 0,
      kills: 0, airKills: 0, assists: 0, deaths: 0, captures: 0, respawnAt: 0, artilleryAt: 0, nukeReady: false, nukeUsed: false, ping: 0,
    };
    this.world.players.set(id, p);
    this.c.inputs.set(id, neutralInput());
    this.c.players.set(id, { patience, noticeAt: -9, noticeText: '' });
    return p;
  }
  removePlayer(id: string) {
    const p = this.world.players.get(id), rt = p?.vehicleId == null ? undefined : this.c.vehs.get(p.vehicleId);
    if (rt) killVehicle(this.c, rt, 'bailout', null);
    this.world.players.delete(id);
    this.c.inputs.delete(id);
    this.c.players.delete(id);
  }
  withdraw(id: string) { withdraw(this.c, id); }
  takeOver(from: string, to: string) {
    const p = this.world.players.get(from), late = p?.vehicleId == null ? 0 : this.poseAge(p.vehicleId), rt = takeOver(this.c, from, to);
    if (!rt) return null;
    for (let t = late; t > TICK / 2 && !rt.dead; t -= TICK) this.move(rt, TICK);
    return rt.v.id;
  }
  inputOf(id: string) { return this.c.inputs.get(id); }
  patienceOf(id: string) { return this.c.players.get(id)!.patience; }
  changeSide(id: string, team: Team) { return changeSide(this.c, id, team); }
  setInput(id: string, input: ControlInput) {
    const a = input.aim;
    if (this.c.players.has(id) && Number.isFinite(a.x + a.y + a.z + input.throttle + input.steer + input.pitch + input.roll + input.yaw)) this.c.inputs.set(id, input);
  }
  act(id: string, action: PlayerAction) { act(this.c, id, action); }
  spawn(id: string, defId: VehicleId, opts: SpawnOptions) { return deploy(this.c, id, defId, opts); }

  applyPose(id: string, pose: ClientPose, ago = 0) {
    const p = this.world.players.get(id), rt = p?.vehicleId == null ? undefined : this.c.vehs.get(p.vehicleId);
    if (!rt || rt.dead || !acceptPose(rt, this.map, pose, this.world.time)) return false;
    rt.poseOf = this.world.time - ago;
    if (pose.shot && awaitsShot(rt)) rt.fired = { pos: rt.v.pos.clone(), quat: rt.v.quat.clone(), turretYaw: rt.v.turretYaw, gunPitch: rt.v.gunPitch, spread: rt.v.spread, at: this.world.time, weapon: rt.v.activeWeapon };
    if (!pose.fate) return true;
    if (!fateFits(rt, this.map, pose.fate)) {
      const now = this.world.time, was = rt.fateRefused, n = was && now - was.at < FATE_FORGET_S ? was.n + 1 : 1;
      rt.fateRefused = { n, at: now };
      if (n < FATE_TRIES) return false;
    }
    killVehicle(this.c, rt, pose.fate, null);
    return true;
  }
  runDown(id: string, props: readonly number[]) {
    const p = this.world.players.get(id), rt = p?.vehicleId == null ? undefined : this.c.vehs.get(p.vehicleId);
    if (rt && !rt.dead) runDown(this.c, rt, props);
  }
  poseAge(vehicleId: number) {
    const rt = this.c.vehs.get(vehicleId), t = this.world.time;
    return rt && !rt.dead && this.c.external && !rt.v.bot && t - rt.poseAt < POSE_TIMEOUT_S ? t - rt.poseOf : 0;
  }
  setPing(id: string, ms: number) {
    const p = this.world.players.get(id);
    if (p && Number.isFinite(ms)) p.ping = Math.max(0, Math.round(ms));
  }
  destroy(vehicleId: number, cause: DeathCause, byPlayer?: string) {
    const rt = this.c.vehs.get(vehicleId), p = byPlayer === undefined ? undefined : this.world.players.get(byPlayer), v = p?.vehicleId == null ? undefined : this.world.vehicles.get(p.vehicleId);
    if (rt) killVehicle(this.c, rt, cause, v ? blameOf(v, 'Destroyed') : null);
  }

  step(dt: number) {
    const c = this.c, w = this.world;
    w.time += dt;
    stepWeather(w, w.time - dt, c.external ? null : (e) => emit(c, e));
    c.tick++;
    if (c.tick % 30 === 1) c.history = [...w.players.values()].some((p) => !p.bot && p.ping > 0);
    stepClock(c, dt, () => this.onOver?.());
    for (const rt of c.vehs.values()) this.move(rt, dt);
    stepTows(c, dt, (rt) => this.reports(rt), (id) => this.poseAge(id));
    if (c.history) for (const rt of c.vehs.values()) if (!rt.dead) recordPose(c, rt, this.poseAge(rt.v.id));
    for (const rt of c.vehs.values()) if (!rt.dead) this.crewWork(rt, dt);
    stepBarrages(c);
    stepFlares(c, dt);
    stepShells(c, dt);
    stepStructures(c);
    for (const rt of c.vehs.values()) {
      if (rt.dead) continue;
      const cause = tickDamage(rt.v, rt.def, dt, c.rng);
      if (cause) killVehicle(c, rt, cause, null);
      else if (rt.v.fire <= 0) rt.fireBy = rt.lit = null;
    }
    stepZones(c, dt);
    stepIncome(c, dt);
    if (w.smokes.length && w.smokes.some((s) => w.time - s.bornAt > s.lifeS)) {
      const live = w.smokes.filter((s) => w.time - s.bornAt <= s.lifeS);
      w.smokes.length = 0;
      w.smokes.push(...live);
    }
  }

  private reports(rt: VehRt) { return this.c.external && !rt.dead && !rt.v.bot && this.world.time - rt.poseAt < POSE_TIMEOUT_S; }
  private *moved(): Generator<VehicleState> { for (const o of this.c.vehs.values()) if (!this.reports(o)) yield o.v; }
  private move(rt: VehRt, dt: number) {
    const c = this.c, w = this.world, { v, def } = rt;
    if (rt.dead) { stepWreck(c, rt, dt); return; }
    rt.fit = fitness(v, def);
    const input = allowed(w, def, c.inputs.get(v.playerId) ?? neutralInput());
    refillBudget(rt, dt, w.time);
    if (this.reports(rt)) {
      trample(c, rt, dt);
      ramRemote(c, rt);
      if (!isAir(def)) pushAside(v, def, this.moved(), w.time, dt, { ago: this.poseAge(v.id), before: rt.recent ?? [] });
      landRemote(c, rt);
      stepBloom(rt, dt);
      if (isAir(def)) stepFuel(v, def, this.map, dt);
      if (isAir(def) && !v.grounded && (v.pos.y < this.map.height(v.pos.x, v.pos.z) - 1 || inBuilding(v, this.map, w.destroyed))) killVehicle(c, rt, 'crash', null);
    } else {
      const r = moveVehicle(v, def, input, this.map, w.destroyed, c.external ? this.moved() : w.vehicles.values(), dt, rt.fit);
      for (const id of r.crushed) overrun(c, rt, id);
      if (r.rammed) ram(c, rt, r.rammed);
      if (r.landing > 6) jolt(c, rt, Math.min(1, (r.landing - 5) / 11), null);
      if (r.fate) { killVehicle(c, rt, r.fate, null); return; }
    }
    if (isAir(def)) {
      if (def.flaps && v.flaps === undefined && !rt.flapless) notice(c, v.playerId, 'Too fast: the flaps are torn off', 'bad');
      rt.flapless = !!def.flaps && v.flaps === undefined;
      if (def.rotor) this.watchRotor(rt, def, input, dt);
      airCollisions(c, rt);
    }
  }
  private watchRotor(rt: VehRt, def: AirDef, input: ControlInput, dt: number) {
    const { v } = rt, far = this.reports(rt);
    if (far && def.rotor!.chin) trackChin(v, def.rotor!.chin, input.aim, dt);
    if (far && v.rpm > 0.25 && !rotorGone(v, def) && bladesMeet(v, def, this.map, this.world.destroyed)) breakRotor(v, def);
    const gone = rotorGone(v, def);
    if (gone && !rt.rotorless) notice(this.c, v.playerId, 'The main rotor is gone', 'bad');
    rt.rotorless = gone;
  }
  private crewWork(rt: VehRt, dt: number) {
    const c = this.c, input = c.inputs.get(rt.v.playerId);
    stepBoundary(c, rt, dt);
    if (rt.dead || !input) return;
    updateLock(c, rt, dt);
    stepWeapons(c, rt, input, dt);
    if (rt.dead) return;
    if (isAir(rt.def)) { if (armed(this.world)) stepTurrets(c, rt, dt); } else stepRanging(c, rt, dt);
    watchRepair(c, rt);
    if (rt.nuke) rt.v.spottedUntil = this.world.time + NUKE_KEEP;
    if (armed(this.world)) stepService(c, rt, dt);
  }
  drainEvents() {
    const e = this.c.events;
    this.c.events = [];
    return e;
  }
}
