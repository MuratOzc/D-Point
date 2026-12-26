import * as THREE from 'three';
import { AudioEngine } from '../../../../sound/index.ts';
import type { BattleMap, MapProp, PropKind } from '../../../../world/types.ts';
import type { HitOutcome } from '../../../../core/types/hits.ts';
import type { MapId, Team, V3, VehicleId } from '../../../../core/types/ids.ts';
import type { ShellState, VehicleState, WorldState } from '../../../../core/types/state.ts';
import type { SimEvent, SurfaceKind } from '../../../../core/types/events.ts';
import { getDef } from '../../../../content/index.ts';
import { mapInfo } from '../../../../world/maps/list.ts';
import { blankWeather, weatherAt, weatherFrom } from '../../../../world/weather.ts';

const STEP = 1 / 60, UP = new THREE.Vector3(0, 1, 0);

export class SoundStage {
  readonly world: WorldState;
  readonly camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 1e4);
  readonly audio: AudioEngine;
  own: VehicleState | null = null;
  interior = false;
  chase = 14;
  t = 0;
  private nextId = 1;
  private readonly cues: { at: number; run: () => void }[] = [];

  constructor(audio: AudioEngine, weather: string, era: 'ww2' | 'modern', mapId: MapId = 'valley') {
    this.audio = audio;
    const weatherPlan = weatherFrom(weather, mapInfo(mapId).climate, 1);
    this.world = {
      time: 0, era, mapId, mapSeed: 1, weatherPlan, weather: weatherAt(weatherPlan, 0, blankWeather()), phase: 'battle', tickets: { blue: 1, red: 1 }, stake: 1, winner: null, endReason: null, clock: 600, lastsS: 1500, zones: [],
      players: new Map(), vehicles: new Map(), shells: new Map(), smokes: [], craters: [], destroyed: new Set(), burning: new Map(),
    };
    this.camera.position.set(0, 3, 0);
  }
  at(t: number, run: () => void) { this.cues.push({ at: t, run }); }
  vehicle(defId: VehicleId, pos: V3, team: Team = 'red', yaw = 0): VehicleState {
    const def = getDef(defId), id = this.nextId++, playerId = `p${id}`;
    const v: VehicleState = {
      id, defId, playerId, name: playerId, bot: true, team, alive: true, bornAt: 0, diedAt: 0, deathCause: null,
      pos: new THREE.Vector3(...pos), quat: new THREE.Quaternion().setFromAxisAngle(UP, yaw), vel: new THREE.Vector3(), angVel: new THREE.Vector3(),
      turretYaw: 0, gunPitch: 0, trackL: 0, trackR: 0, rpm: def.kind === 'air' ? 0.8 : 0.2, gear: 1, grounded: def.kind === 'ground', spread: 0,
      throttle: 0.8, afterburner: false, gLoad: 1, aoa: 0.02, stick: new THREE.Vector3(), gearDown: false, gEffect: 0, flares: 10,
      weapons: def.weapons.map((w) => ({ ammo: w.ammo.map((a) => a.count), loaded: 0, next: 0, reload: 0, reloadTotal: w.reloadS, magazine: 100, muzzle: 0 })),
      activeWeapon: 0, crew: [], modules: def.modules.map((m) => ({ hp: m.hp, max: m.hp })), fire: 0, repair: { kind: 'none', left: 0, total: 0 }, fpe: 0, smoke: 2, rangeM: null, lock: null, spottedUntil: 0, invulnerableUntil: 0,
    };
    this.world.vehicles.set(id, v);
    this.world.players.set(playerId, { id: playerId, name: playerId, team, bot: true, vehicleId: id, sp: 0, score: 0, kills: 0, airKills: 0, assists: 0, deaths: 0, captures: 0, sorties: 0, respawnAt: 0, artilleryAt: 0, nukeReady: false, nukeUsed: false, ping: 0 });
    return v;
  }
  mine(defId: VehicleId, pos: V3 = [0, 0, 0]): VehicleState {
    this.own = this.vehicle(defId, pos, 'blue');
    this.chase = Math.max(...getDef(defId).dims) * 1.7;
    return this.own;
  }
  event(e: SimEvent) { this.audio.onEvent(e, this.world, this.own?.id ?? null); }
  shot(v: VehicleState, weapon = 0, ammo = 0, reload = true) {
    const w = getDef(v.defId).weapons[weapon], sh = w.ammo[ammo].shell, st = v.weapons[weapon];
    if (reload && w.kind === 'cannon') st.reload = st.reloadTotal = w.reloadS;
    this.event({ t: 'shot', vehicleId: v.id, weapon, shell: sh, pos: [v.pos.x, v.pos.y + 2, v.pos.z + 4], dir: [0, 0, 1] });
  }
  burst(v: VehicleState, weapon: number, from: number, seconds: number) {
    const rpm = getDef(v.defId).weapons[weapon].rpm ?? 600, gap = Math.max(STEP, 60 / rpm);
    for (let t = 0; t < seconds; t += gap) this.at(from + t, () => this.shot(v, weapon));
  }
  shell(from: V3, vel: V3, owner: VehicleState, weapon = 0) {
    const id = this.nextId++, s: ShellState = { id, def: getDef(owner.defId).weapons[weapon].ammo[0].shell, ownerId: owner.id, team: owner.team, pos: new THREE.Vector3(...from), vel: new THREE.Vector3(...vel), age: 0, dist: 0, targetId: null };
    this.world.shells.set(id, s);
  }
  hit(pos: V3, surface: SurfaceKind, by: VehicleId, weapon = 0) {
    this.event({ t: 'impact', pos, normal: [0, 1, 0], surface, shell: getDef(by).weapons[weapon].ammo[0].shell, dir: [0, -0.1, 1] });
  }
  stand(list: { kind: PropKind; at: V3; half: V3 }[]) {
    const from = this.props.length;
    list.forEach(({ kind, at, half }, i) => this.props.push({ id: from + i, kind, x: at[0], y: at[1], z: at[2], yaw: 0, scale: 1, half, crushT: 1, hp: 1, solid: true, variant: 0 }));
    this.audio.setMap({ id: this.world.mapId, props: this.props, waterLevel: -50, height: () => 0, surface: () => 'grass', raycastTerrain: () => -1, raycastProps: () => null, queryProps: (_x: number, _z: number, _r: number, out: MapProp[]) => out, forest: () => this.forest, shore: () => this.shore, flow: () => ({ x: 0.6, z: 0 }) } as unknown as BattleMap);
    return list.map((_, i) => from + i);
  }
  readonly props: MapProp[] = [];
  forest = 0.4;
  shore = Infinity;
  fell(id: number) { this.event({ t: 'prop', propId: id, dir: [1, 0, 0] }); }
  boom(pos: V3, tntKg: number, surface: SurfaceKind | 'air' = 'dirt') { this.event({ t: 'explosion', pos, tntKg, surface }); }
  struck(v: VehicleState, by: VehicleId, outcome: HitOutcome) {
    this.event({ t: 'armorHit', pos: [v.pos.x, v.pos.y + 1.5, v.pos.z + 3], normal: [0, 0, 1], outcome, shell: getDef(by).weapons[0].ammo[0].shell, victimId: v.id, dir: [0, 0, -1] });
  }
  each: ((dt: number, t: number) => void) | null = null;
  step(dt: number) {
    this.t += dt;
    this.world.time += dt;
    for (const s of this.world.shells.values()) { s.pos.addScaledVector(s.vel, dt); s.age += dt; if (s.age > 6) this.world.shells.delete(s.id); }
    this.each?.(dt, this.t);
    for (const v of this.world.vehicles.values()) {
      v.pos.addScaledVector(v.vel, dt);
      v.weapons.forEach((w, i) => { if (w.reload > 0) { w.reload = Math.max(0, w.reload - dt); if (w.reload === 0) this.event({ t: 'reloaded', vehicleId: v.id, weapon: i }); } });
    }
    for (const c of this.cues) if (c.at <= this.t && c.at > this.t - dt - 1e-9) c.run();
    if (this.own && this.chase) {
      const o = this.own;
      if (this.interior) this.camera.position.copy(o.pos).add(new THREE.Vector3(0, 2.2, 1));
      else this.camera.position.copy(o.pos).add(new THREE.Vector3(0, this.chase * 0.3, -this.chase * 0.95).applyQuaternion(o.quat));
      this.camera.quaternion.copy(o.quat).multiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.PI));
    }
    this.audio.update(dt, this.camera, this.world, this.own?.alive ? this.own.id : null, this.interior);
  }
}
