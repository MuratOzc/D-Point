import * as THREE from 'three';
import { AudioEngine, type UiSound, type VolumeMix } from '../../../sound/index.ts';
import type { AirDef, GroundDef } from '../../../core/types/vehicles.ts';
import type { BattleMap, MapProp, PropKind } from '../../../world/types.ts';
import type { HitOutcome } from '../../../core/types/hits.ts';
import type { MapId, Team, V3, VehicleId } from '../../../core/types/ids.ts';
import type { ShellState, VehicleState, WorldState } from '../../../core/types/state.ts';
import type { SimEvent, SurfaceKind } from '../../../core/types/events.ts';
import { getDef } from '../../../content/index.ts';
import { mapInfo } from '../../../world/maps/list.ts';
import { hooksOf } from '../../../battle/ground/tow.ts';
import { blankWeather, weatherAt, weatherFrom } from '../../../world/weather.ts';
import type { Bench } from '../main.ts';

const RATE = 48000, STEP = 1 / 60, UP = new THREE.Vector3(0, 1, 0);

class Set {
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
      players: new Map(), vehicles: new Map(), shells: new Map(), smokes: [], craters: [], destroyed: new globalThis.Set(), burning: new Map(),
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

interface Scene { sec: number; era: 'ww2' | 'modern'; map?: MapId; weather?: string; volumes?: VolumeMix; build(s: Set): void; }
const ramp = (t: number, pts: [number, number][]) => {
  for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) return pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * (t - pts[i - 1][0])) / (pts[i][0] - pts[i - 1][0]);
  return pts[pts.length - 1][1];
};

function drive(id: VehicleId, interior = false): Scene {
  const def = getDef(id) as GroundDef, top = def.topKmh / 3.6;
  return {
    sec: 22, era: def.era, build(s) {
      const v = s.mine(id);
      s.interior = interior;
      s.each = (dt, t) => {
        const sp = top * ramp(t, [[4, 0], [8, 0.3], [9, 0.33], [13, 0.65], [16, 0.9], [18, 0.9], [21, 0.25], [22, 0.2]]);
        const saw = t < 4 ? 0.2 : t < 8 ? ramp(t, [[4, 0.25], [8, 0.95]]) : t < 13 ? ramp(t, [[8, 0.95], [8.3, 0.5], [13, 0.97]]) : t < 18 ? ramp(t, [[13, 0.97], [13.3, 0.6], [16, 1]]) : ramp(t, [[18, 1], [21, 0.4], [22, 0.3]]);
        v.gear = t < 8 ? 1 : t < 13 ? 2 : 3;
        v.rpm += (saw - v.rpm) * Math.min(1, dt * 6);
        const turn = t > 10 && t < 12.5 ? 1.8 : 0;
        v.trackL = sp - turn; v.trackR = sp + turn;
        v.vel.set(0, 0, sp);
        if (t > 1 && t < 3) v.turretYaw += (def.turret.traverseDegS * Math.PI * dt) / 180;
      };
    },
  };
}
function firing(id: VehicleId, weapon: number, interior: boolean, seconds = 1.6): Scene {
  const def = getDef(id);
  return {
    sec: def.weapons[weapon].kind === 'cannon' ? Math.min(12, def.weapons[weapon].reloadS + 3) : seconds + 4, era: def.era, build(s) {
      const v = s.mine(id);
      if (def.kind === 'air') { v.vel.set(0, 0, def.cornerMs); v.pos.y = 300; v.grounded = false; }
      s.interior = interior;
      if (def.weapons[weapon].kind === 'cannon') s.at(1, () => s.shot(v, weapon)); else s.burst(v, weapon, 1, seconds);
    },
  };
}
function flying(id: VehicleId, interior = false): Scene {
  const def = getDef(id) as AirDef;
  return {
    sec: 20, era: def.era, build(s) {
      const v = s.mine(id, [0, 400, 0]);
      s.interior = interior;
      v.grounded = false;
      s.each = (dt, t) => {
        const th = ramp(t, [[3, 0.3], [7, 1], [20, 1]]);
        v.throttle = th;
        v.rpm += (0.25 + 0.75 * th - v.rpm) * Math.min(1, dt * 3);
        v.afterburner = !def.thrust.prop && def.thrust.wet > def.thrust.dry && t > 9 && t < 15;
        v.vel.set(0, 0, def.vne * ramp(t, [[0, 0.4], [7, 0.55], [15, 0.85], [17, 0.3], [20, 0.26]]));
        v.aoa = t > 17 ? 0.33 : 0.03;
      };
    },
  };
}
function passing(id: VehicleId, miss: number, speed: number, height = 60): Scene {
  return {
    sec: 16, era: getDef(id).era, build(s) {
      s.camera.position.set(0, 3, 0);
      const v = s.vehicle(id, [-speed * 7, height, -miss], 'red', Math.PI / 2);
      v.grounded = getDef(id).kind === 'ground';
      v.rpm = 1; v.throttle = 1; v.trackL = v.trackR = getDef(id).kind === 'ground' ? speed : 0;
      v.vel.set(speed, 0, 0);
    },
  };
}

function hovering(id: VehicleId): Scene {
  const def = getDef(id) as AirDef;
  return {
    sec: 30, era: def.era, build(s) {
      const v = s.mine(id, [0, 40, 0]);
      v.rpm = 0;
      v.grounded = true;
      s.each = (_dt, t) => {
        v.rpm = ramp(t, [[0, 0.1], [6, 1], [30, 1]]);
        v.throttle = ramp(t, [[6, 0.1], [8, 0.75], [11, 0.65], [15, 0.95], [17, 0.35], [21, 0.4], [23, 0.7], [30, 0.8]]);
        v.grounded = t < 7.5;
        v.vel.set(0, ramp(t, [[7.5, 0], [8.5, 4], [11, 0], [16.5, 0], [17.5, -3.5], [21, -3], [22, 0], [30, 0]]), ramp(t, [[10, 0], [16, 70], [18, 38], [21, 28], [24, 45], [30, 50]]));
        v.gLoad = ramp(t, [[25.5, 1], [26.5, 1.9], [28.5, 1.8], [29.5, 1]]);
        s.interior = t > 22.5;
      };
    },
  };
}
function arriving(id: VehicleId): Scene {
  return {
    sec: 45, era: getDef(id).era, build(s) {
      s.camera.position.set(0, 3, 0);
      const v = s.vehicle(id, [-1600, 45, -60], 'red', Math.PI / 2);
      v.grounded = false;
      v.rpm = 1; v.throttle = 0.8;
      v.vel.set(65, 0, 0);
    },
  };
}

const SURFACES: readonly SurfaceKind[] = ['dirt', 'grass', 'sand', 'snow', 'ice', 'rock', 'road', 'concrete', 'brick', 'wood', 'glass', 'metal', 'water'];
function calm(map: MapId, weather: string, shore = Infinity): Scene {
  return { sec: 24, era: 'ww2', map, weather, build(s) { s.world.phase = 'warmup'; s.shore = shore; s.stand([]); } };
}
const SCENES: Record<string, Scene> = {
  tiger_drive: drive('tiger1'), t34_drive: drive('t34_85'), m1a2_drive: drive('m1a2'), leo_drive: drive('leopard2a7'), centauro_drive: drive('centauro'), nkl_wheels: drive('nkl26'), nkl_skis: { ...drive('nkl26s'), map: 'snow' }, nkl_pass: passing('nkl26', 12, 17, 0), nkl_rockets: firing('nkl42', 1, false, 1), jpz_drive: drive('jagdpanther'), tiger_sight: drive('tiger1', true), m1a2_sight: drive('m1a2', true),
  tiger_fire: firing('tiger1', 0, false), tiger_fire_sight: firing('tiger1', 0, true), m1a2_fire: firing('m1a2', 0, false), m1a2_fire_sight: firing('m1a2', 0, true), t90_fire_sight: firing('t90m', 0, true), kv2_fire: firing('kv2', 0, false),
  tiger_mg: firing('tiger1', 1, false, 2), tiger_mg_sight: firing('tiger1', 1, true, 2), bmp_auto: firing('bmp2m', 0, false, 2), gepard_auto: firing('gepard', 0, false, 1.6), wirbel_auto: firing('wirbelwind', 0, false, 1.6), m2_mg: firing('sherman76', 2, false, 2),
  gau8: firing('a10c', 0, false, 1.5), m61: firing('f16c', 0, false, 1.2), p51_guns: firing('p51d', 0, false, 1.6), bf_guns: firing('bf109k', 0, true, 1.6), su27_guns: firing('su27', 0, false, 1.2),
  f16_fly: flying('f16c'), f16_cockpit: flying('f16c', true), a10_fly: flying('a10c'), p51_fly: flying('p51d'), b29_fly: flying('b29'), p51_cockpit: flying('p51d', true),
  ah64_fly: hovering('ah64d'), ah64_pass: arriving('ah64d'), ka52_fly: hovering('ka52'), ka52_pass: arriving('ka52'),
  f16_pass: passing('f16c', 80, 220), p51_pass: passing('p51d', 60, 150), tiger_pass: passing('tiger1', 12, 9, 0),
  range: {
    sec: 24, era: 'modern', build(s) {
      [[60, 0.5], [250, 3], [600, 7], [1200, 12], [2000, 17]].forEach(([d, t]) => { const v = s.vehicle('m1a2', [0, 0, -d]); v.rpm = 0; s.at(t, () => s.shot(v, 0, 0, false)); });
    },
  },
  crack: {
    sec: 12, era: 'modern', build(s) {
      const v = s.vehicle('m1a2', [0, 2, -900]), g = s.vehicle('t90m', [300, 2, -500]);
      s.at(1, () => { s.shot(v); s.shell([3, 4, -900], [0, 0, 1600], v); });
      s.at(5, () => { s.shot(v); s.shell([20, 6, -900], [0, 0, 1600], v); });
      for (let k = 0; k < 14; k++) s.at(8 + k * 0.08, () => { s.shot(g, 1); s.shell([304 - k * 0.6, 3, -500], [-435, 0, 720], g, 1); });
    },
  },
  blasts: {
    sec: 40, era: 'ww2', build(s) {
      s.at(0.5, () => s.boom([20, 0, -20], 0.06));
      s.at(4, () => s.boom([-20, 0, -25], 0.74));
      s.at(8, () => s.boom([30, 0, -60], 6.8));
      s.at(14, () => s.boom([-120, 0, -200], 121));
      s.at(22, () => s.boom([500, 0, -900], 121));
    },
  },
  struck: {
    sec: 16, era: 'ww2', build(s) {
      const v = s.mine('tiger1');
      s.at(1, () => s.struck(v, 't34_85', 'ricochet'));
      s.at(4, () => s.struck(v, 't34_85', 'nopen'));
      s.at(7, () => s.struck(v, 't34_85', 'pen'));
      s.at(10, () => { s.interior = true; });
      s.at(11, () => s.struck(v, 't34_85', 'ricochet'));
      s.at(13.5, () => s.struck(v, 't34_85', 'pen'));
    },
  },
  impacts: {
    sec: 30, era: 'ww2', build(s) {
      SURFACES.forEach((k, i) => s.at(1 + i * 2, () => s.hit([10, 0, -20], k, 'tiger1')));
      s.at(28, () => s.event({ t: 'kill', victimId: 99, victimName: '', victimTeam: 'red', victimDef: 't34_85', killerId: null, killerName: null, killerTeam: null, killerDef: null, weapon: '', cause: 'ammo', assist: null, pos: [60, 0, -60] }));
    },
  },
  mg_hits: {
    sec: 28, era: 'ww2', build(s) { SURFACES.forEach((k, i) => { for (let n = 0; n < 12; n++) s.at(1 + i * 2 + n * 0.075, () => s.hit([-4 + n * 0.5, 0, -13], k, 'tiger1', 1)); }); },
  },
  breaking: {
    sec: 44, era: 'ww2', build(s) {
      const ids = s.stand([
        { kind: 'glass_cell', at: [6, 0, -14], half: [0.8, 0.8, 0.05] }, { kind: 'fence', at: [5, 0, -12], half: [1.5, 0.6, 0.1] }, { kind: 'wall', at: [6, 0, -14], half: [2, 0.8, 0.25] }, { kind: 'oak', at: [8, 0, -16], half: [0.3, 6, 0.3] }, { kind: 'bush', at: [4, 0, -8], half: [1, 0.8, 1] },
        { kind: 'barn', at: [10, 0, -30], half: [6, 4, 8] }, { kind: 'hangar', at: [10, 0, -40], half: [12, 5, 12] }, { kind: 'house', at: [10, 0, -30], half: [5, 4, 6] }, { kind: 'church', at: [30, 0, -120], half: [8, 12, 14] },
      ]);
      [1, 4, 7, 10, 13, 16, 22, 28, 36].forEach((t, i) => s.at(t, () => s.fell(ids[i])));
    },
  },
  breach: {
    sec: 16, era: 'ww2', build(s) {
      const v = s.mine('tiger1'), ids = s.stand([0, 1, 2, 3].map((i) => ({ kind: 'wall', at: [0, 0, 15 + i * 36], half: [2, 1.6, 0.3] }) as const));
      v.rpm = 0.7; v.trackL = v.trackR = 7; v.vel.set(0, 0, 7);
      ids.forEach((id, i) => s.at(1.6 + i * 36 / 7, () => s.fell(id)));
      s.at(6, () => { s.interior = true; });
    },
  },
  tow: {
    sec: 14, era: 'ww2', build(s) {
      const v = s.mine('tiger1'), o = s.vehicle('t34_85', [0, 0, -13], 'blue'), { rear } = hooksOf(getDef('tiger1') as GroundDef), { front } = hooksOf(getDef('t34_85') as GroundDef);
      s.stand([]);
      s.at(1, () => { v.tow = { otherId: o.id, mine: rear, theirs: front, lengthM: v.pos.z + rear[2] - o.pos.z - front[2] + 0.6 }; });
      s.each = (dt, t) => {
        const sp = t < 3 ? 0 : Math.min(2.2, (t - 3) * 0.8);
        v.rpm = t < 3 ? 0.2 : 0.8; v.trackL = v.trackR = sp; v.vel.set(0, 0, sp);
        const taut = v.tow && v.pos.z + rear[2] - o.pos.z - front[2] > v.tow.lengthM + 0.35;
        o.vel.set(0, 0, taut ? sp : 0);
        if (t > 10 && v.tow) { o.pos.z -= dt * 3; if (t > 10.4) v.tow = null; }
      };
    },
  },
  ram: {
    sec: 16, era: 'ww2', build(s) {
      const v = s.mine('tiger1'), a = s.vehicle('t34_85', [0, 0, 16], 'red'), gap = (getDef('tiger1').dims[2] + getDef('t34_85').dims[2]) / 2;
      s.stand([]);
      a.alive = false; a.diedAt = -100;
      s.each = (_dt, t) => {
        const want = t < 5 ? 6 : t < 9 ? 0 : 1.2, touching = a.pos.z - v.pos.z < gap + 0.05, sp = touching ? Math.min(want, 2) : want;
        v.rpm = want ? 0.8 : 0.3; v.trackL = v.trackR = sp; v.vel.set(0, 0, sp);
        a.vel.set(0, 0, touching ? sp : 0);
      };
    },
  },
  heavy: {
    sec: 20, era: 'ww2', map: 'coast', build(s) {
      const v = s.mine('tiger1'), z0 = v.pos.z + 7;
      const ids = s.stand([{ kind: 'hulk', at: [0, 0, z0], half: [1.6, 1.1, 3.3] }, { kind: 'container', at: [14, 0, -4], half: [1.2, 1.3, 3] }, { kind: 'wagon', at: [-14, 5, -8], half: [1.4, 1.6, 4.5] }, { kind: 'tetrapod', at: [8, 0, -10], half: [1.2, 1.1, 1.2] }]);
      const to = (i: number, x: number, y: number, z: number, tip = 0): void => s.event({ t: 'crater', crater: { x, z, radius: 0, depth: 0, shift: { id: ids[i], y, yaw: 0, tip, lean: [0, 0] } } });
      s.each = (_dt, t) => { const sp = t > 1 && t < 6 ? 2.5 : 0; v.rpm = sp ? 0.8 : 0.2; v.trackL = v.trackR = sp; v.vel.set(0, 0, sp); };
      for (let k = 1; k <= 11; k++) s.at(1 + k * 0.45, () => to(0, 0, 0, v.pos.z + 7 + 0.3));
      s.at(8, () => to(1, 16, 0, -4, 1));
      s.at(11, () => to(2, -14, 0, -8));
      s.at(14, () => to(3, 8, 0, -8.5));
      s.at(17, () => to(3, 8, -2, -8.5));
    },
  },
  ice: {
    sec: 16, era: 'ww2', map: 'snow', build(s) {
      s.camera.position.set(0, 2, 0);
      s.stand([]);
      for (let k = 0; k < 10; k++) s.at(1 + k * 0.32, () => s.audio.ice([12 - k, 0, -18 - k], 'crack', 0.3 + k * 0.07));
      s.at(5, () => s.audio.ice([4, 0, -20], 'break', 0.9));
      s.at(11, () => s.audio.ice([20, 0, -45], 'hole', 0.7));
    },
  },
  cockpit_tones: {
    sec: 14, era: 'modern', build(s) {
      const v = s.mine('f16c', [0, 500, 0]), w = getDef('f16c').weapons.findIndex((x) => x.kind === 'aam');
      v.grounded = false; v.vel.set(0, 0, 180); v.activeWeapon = w; s.interior = true;
      s.each = (_dt, t) => { v.lock = t > 1 && t < 6 ? { targetId: 5, progress: Math.min(1, (t - 1) / 2) } : null; v.aoa = t > 7 && t < 9 ? 0.45 : 0.03; if (t > 7 && t < 9) v.vel.set(0, 0, 80); };
      s.at(10, () => { const e = s.vehicle('su27', [0, 500, -2500]); s.shell([0, 500, -2500], [0, 0, 800], e, 1); [...s.world.shells.values()].at(-1)!.targetId = v.id; });
    },
  },
  nuke: {
    sec: 34, era: 'modern', build(s) {
      s.mine('m1a2');
      const v = s.vehicle('b2', [900, 1500, -800]);
      v.grounded = false;
      s.at(1, () => s.event({ t: 'nuke', stage: 'released', team: 'red', by: '', vehicleId: v.id, pos: [900, 1500, -800] }));
      s.at(8, () => { s.event({ t: 'nuke', stage: 'detonated', team: 'red', by: '', vehicleId: v.id, pos: [900, 60, -800] }); s.world.phase = 'ended'; s.world.endReason = 'nuke'; s.world.winner = 'red'; s.event({ t: 'phase', phase: 'ended', winner: 'red' }); });
    },
  },
  service: {
    sec: 24, era: 'modern', build(s) {
      const v = s.mine('f16c');
      v.rpm = 0.2; v.throttle = 0;
      s.each = (_dt, t) => { v.service = t < 1 ? null : { repair: Math.min(1, 0.4 + t / 30), rearm: Math.min(1, t / 18), fuel: Math.min(1, 0.3 + t / 20), left: Math.max(0, 19 - t) }; };
    },
  },
  bomb_ride: {
    sec: 14, era: 'ww2', build(s) {
      const v = s.mine('b29', [0, 1500, 0]), i = getDef('b29').weapons.findIndex((w) => w.kind === 'bombs');
      v.grounded = false; v.vel.set(0, 0, 110); v.rpm = 0.8;
      s.at(2, () => {
        s.shot(v, i); s.shell([0, 1498, 220], [0, 0, 110], v, i); s.chase = 0;
        const b = [...s.world.shells.values()].at(-1)!;
        s.each = (dt) => { if (s.world.shells.has(b.id)) { b.vel.y -= 9.81 * dt * 4; s.camera.position.copy(b.pos).add(new THREE.Vector3(0, 6, -9)); } };
        s.at(9.5, () => { s.world.shells.clear(); s.boom([b.pos.x, b.pos.y, b.pos.z + 40], 121); });
      });
    },
  },
  thunder: {
    sec: 60, era: 'ww2', weather: 'overcast', build(s) {
      ([[0.5, 250, 1], [9, 700, 0.6], [20, 1500, 0.8], [33, 3000, 0.5], [36, 5500, 1]] as const).forEach(([t, d, power]) => s.at(t, () => s.event({ t: 'lightning', pos: [d * 0.7, 0, -d * 0.7], power })));
    },
  },
  praise: { sec: 26, era: 'ww2', build(s) { s.mine('tiger1'); for (let k = 1; k <= 7; k++) s.at(k * 3.4 - 2.4, () => s.audio.praise(k)); } },
  valley_noon: calm('valley', 'fair@12'), valley_dusk: calm('valley', 'clear@19'), valley_stream: calm('valley', 'fair@12', 8), valley_rain: calm('valley', 'rain'), valley_storm: calm('valley', 'storm'),
  desert_noon: calm('desert', 'clear@12'), desert_dust: calm('desert', 'dust'), snow_noon: calm('snow', 'overcast@12'), snow_blizzard: calm('snow', 'blizzard'), city_noon: calm('city', 'overcast@12'), city_rain: calm('city', 'rain'),
  coast_noon: calm('coast', 'clear@12', 20), coast_far: calm('coast', 'clear@12', 250), coast_storm: calm('coast', 'storm', 40),
  storm_drive: { ...drive('t34_85'), weather: 'storm' }, storm_sight: { ...drive('t34_85', true), weather: 'storm' }, dust_sight: { ...drive('m1a2', true), map: 'desert', weather: 'dust' },
  interface: {
    sec: 40, era: 'ww2', build(s) {
      s.world.phase = 'warmup';
      (['hover', 'click', 'deploy', 'error', 'ready', 'lock', 'reward', 'capture', 'win', 'lose', 'back', 'tab', 'tick', 'select', 'join', 'start'] as UiSound[]).forEach((k, i) => s.at(1 + i * 2.2, () => s.audio.ui(k)));
    },
  },
  pause: {
    sec: 12, era: 'ww2', build(s) {
      const v = s.mine('t34_85'), e = s.vehicle('tiger1', [0, 0, 1200]);
      v.rpm = 0.8; v.trackL = v.trackR = 8;
      s.at(2, () => s.shot(e, 0, 0, false));
      s.at(3, () => s.audio.setPaused(true));
      s.at(6, () => s.audio.setPaused(false));
      s.at(9, () => { s.world.vehicles.delete(v.id); s.own = null; });
    },
  },
  battle_ww2: battle('ww2', 'tiger1'),
  battle_modern: battle('modern', 'm1a2'),
  battle_air: battle('modern', 'f16c'),
  battle_storm: { ...battle('ww2', 'tiger1'), weather: 'storm' },
  battle_city: { ...battle('ww2', 'tiger1'), map: 'city', weather: 'overcast' },
  battle_loud: { ...battle('modern', 'm1a2'), volumes: { master: 1, engines: 1, combat: 1, ui: 1 } },
};

function battle(era: 'ww2' | 'modern', mine: VehicleId): Scene {
  const ids: VehicleId[] = era === 'ww2' ? ['t34_85', 'sherman76', 'panzer4h', 'panther_g', 'kv2', 'm18', 'wirbelwind', 'tiger1', 'p51d', 'bf109k'] : ['m1a2', 'leopard2a7', 't90m', 'challenger2', 'bmp2m', 'gepard', 'centauro', 'f16c', 'su25', 'a10c'];
  return {
    sec: 40, era, build(s) {
      let seed = 7;
      const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      const own = s.mine(mine), air = getDef(mine).kind === 'air';
      own.rpm = 0.7;
      const walls = s.stand(Array.from({ length: 24 }, (_, i) => ({ kind: (['wall', 'house', 'barn', 'oak', 'fence', 'glass_cell'] as const)[i % 6], at: [Math.cos(i * 2.4) * (30 + i * 9), 0, 80 + Math.sin(i * 2.4) * (30 + i * 9)], half: i % 6 === 1 || i % 6 === 2 ? [5, 4, 6] : [1.5, 1, 0.3] })));
      walls.forEach((id, i) => s.at(2 + i * 1.5, () => s.fell(id)));
      s.at(16, () => s.audio.praise(1));
      s.at(24, () => s.audio.praise(3));
      if (air) { own.pos.y = 400; own.grounded = false; own.vel.set(0, 0, 60); own.rpm = 1; } else { own.trackL = own.trackR = 6; own.vel.set(0, 0, 6); }
      for (let i = 0; i < 20; i++) {
        const id = ids[i % ids.length], def = getDef(id), a = rnd() * 6.28, d = 60 + 1100 * rnd() ** 1.3, v = s.vehicle(id, [Math.cos(a) * d, def.kind === 'air' ? 250 : 0, Math.sin(a) * d], i % 2 ? 'red' : 'blue', a + 2);
        v.rpm = 0.4 + 0.6 * rnd();
        const sp = def.kind === 'air' ? 130 : 6;
        v.grounded = def.kind === 'ground';
        if (v.grounded) v.trackL = v.trackR = sp;
        v.vel.set(0, 0, 1).applyQuaternion(v.quat).multiplyScalar(sp);
        for (let t = rnd() * 6; t < 40; t += 5 + rnd() * 6) {
          const w = def.weapons[0], at = t, tx: V3 = [own.pos.x + rnd() * 300 - 150, 0, 6 * at + rnd() * 300 - 150], fly = 0.6 + rnd();
          if (w.kind === 'cannon') { s.at(at, () => s.shot(v, 0, 0, false)); s.at(at + fly, () => { if (rnd() < 0.5) s.boom(tx, w.ammo[0].shell.tntKg || 1.5); else s.event({ t: 'impact', pos: tx, normal: [0, 1, 0], surface: SURFACES[i % SURFACES.length], shell: w.ammo[0].shell, dir: [0, 0, 1] }); }); } else s.burst(v, 0, at, 0.5 + rnd());
          if (rnd() < 0.3 && def.kind === 'ground' && def.weapons[1]) s.burst(v, 1, at + 2, 1);
        }
      }
      if (air) { s.burst(own, 0, 5, 1); s.burst(own, 0, 22, 1.3); } else for (let t = 3; t < 38; t += getDef(mine).weapons[0].reloadS + 0.8) s.at(t, () => s.shot(own));
      s.at(20, () => s.boom([own.pos.x + 60, 0, own.pos.z + 40], 121));
      s.at(28, () => s.struck(own, ids[0], 'nopen'));
    },
  };
}

interface Rendered { rate: number; left: string; right: string; peakVoices: number; peakLoops: number; stats: ReturnType<AudioEngine['stats']>; ms: number; }
const b64 = (f: Float32Array) => {
  const u = new Uint8Array(Int16Array.from(f, (x) => Math.round(Math.max(-1, Math.min(1, x)) * 32767)).buffer);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
async function render(name: string): Promise<Rendered> {
  const sc = SCENES[name];
  const ctx = new OfflineAudioContext(2, Math.ceil(sc.sec * RATE), RATE), audio = new AudioEngine(ctx);
  if (sc.volumes) audio.setVolumes(sc.volumes);
  await audio.load(sc.map ?? 'valley', sc.era);
  const s = new Set(audio, sc.weather ?? 'golden', sc.era, sc.map);
  sc.build(s);
  let peakVoices = 0, peakLoops = 0, ms = 0;
  const tick = () => {
    const t0 = performance.now();
    s.step(STEP);
    ms += performance.now() - t0;
    const st = audio.stats();
    peakVoices = Math.max(peakVoices, st.voices);
    peakLoops = Math.max(peakLoops, st.loops);
  };
  tick();
  for (let i = 1; i * STEP < sc.sec - 0.01; i++) void ctx.suspend(i * STEP).then(() => { tick(); void ctx.resume(); });
  const out = await ctx.startRendering(), stats = audio.stats();
  audio.dispose();
  return { rate: RATE, left: b64(out.getChannelData(0)), right: b64(out.getChannelData(1)), peakVoices, peakLoops, stats, ms: ms / (sc.sec / STEP) };
}

export default function run({ onFrame, params }: Bench): void {
  Object.assign(window, { sceneSeconds: Object.fromEntries(Object.entries(SCENES).map(([k, v]) => [k, v.sec])), renderScene: render });
  params.set('norender', '1');
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;overflow:auto;background:#15181b;color:#d8d4c8;font:14px system-ui;padding:20px;display:flex;flex-wrap:wrap;gap:8px;align-content:flex-start';
  const note = document.createElement('p');
  note.style.cssText = 'width:100%;margin:0 0 8px';
  box.append(note);
  let audio: AudioEngine | null = null, live: Set | null = null, until = 0;
  for (const [name, sc] of Object.entries(SCENES)) {
    const b = document.createElement('button');
    b.textContent = name.replaceAll('_', ' ');
    b.style.cssText = 'padding:8px 14px;background:#262b2f;color:inherit;border:1px solid #444;cursor:pointer';
    b.onclick = async () => {
      audio ??= new AudioEngine();
      audio.resume();
      await audio.load(sc.map ?? 'valley', sc.era);
      audio.setVolumes(sc.volumes ?? { master: 0.45, engines: 0.5, combat: 0.8, ui: 0.6 });
      live = new Set(audio, sc.weather ?? 'golden', sc.era, sc.map);
      sc.build(live);
      until = sc.sec;
    };
    box.append(b);
  }
  document.body.append(box);
  onFrame((dt) => {
    if (live && live.t < until) live.step(dt); else live = null;
    const st = audio?.stats();
    note.textContent = st ? `${st.voices} voices, ${st.loops} loops, ${st.waiting} on the way, ${st.dropped} dropped, ${st.stolen} stolen` : 'Pick a scene';
  });
}
