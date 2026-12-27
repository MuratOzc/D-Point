import { Vector3 } from 'three';
import { DEG, Rng } from '../core/math.ts';
import type { SimEvent } from '../core/types/events.ts';
import type { VehicleId } from '../core/types/ids.ts';
import type { SpawnOptions } from '../core/types/input.ts';
import type { VehicleState } from '../core/types/state.ts';
import type { VehicleDef } from '../core/types/vehicles.ts';
import { getDef, isSled, roster, startsForward } from '../content/index.ts';
import type { GameMap } from '../world/map.ts';
import type { MapProp } from '../world/types.ts';
import { fixedWeather } from '../world/weather.ts';
import { BotBrain } from './bots/index.ts';
import { SP } from './match/consts.ts';
import { TICK, neutralInput } from './match/index.ts';
import { facing } from './match/movement.ts';
import { SoloSession } from './solo.ts';

export interface DrillOptions { map: GameMap; vehicle: VehicleId; load: Omit<SpawnOptions, 'point'>; callsign: string; seed: number; }
interface Target { id: string; def: VehicleDef; far: number; turn: number; brain: BotBrain | null; backAt: number; }

const RANGES = [140, 260, 420, 650, 950, 1400], TURNS = [180, 90, 140, 20, 215, 270];
const AGAIN_S = 3, TARGET_AGAIN_S = 6, SEEN_S = 30, GROUND_POINT = 1;
const FLIGHT = { far: 2600, high: 650 }, PLANES = { far: 1500, high: 700 };
const eye = new Vector3(), at = new Vector3(), up = new Vector3(), near: MapProp[] = [];

/** One player, targets that never shoot, nothing counted. */
export class DrillSession extends SoloSession {
  readonly drill = true;
  private readonly targets: Target[] = [];
  private readonly luck: Rng;
  private readonly own: VehicleDef;
  private readonly load: DrillOptions['load'];
  private readonly origin = new Vector3();
  private yaw = 0;
  private lostAt: number | null = null;
  private turn = 0;

  constructor(o: DrillOptions) {
    const def = getDef(o.vehicle);
    super({ map: o.map, era: def.era, weather: fixedWeather('fair', 10, o.map.climate, o.seed), callsign: o.callsign, own: 1, foes: 0, difficulty: 'recruit', seed: o.seed });
    this.own = def;
    this.load = o.load;
    this.luck = new Rng(o.seed);
    const err = this.start();
    if (err) throw new Error(err);
    this.muster();
  }
  private get rider() { return this.world.players.get(this.localPlayerId)!; }

  private start(): string | null {
    const { rider: me, own, map, world } = this;
    me.sp = SP.max;
    me.respawnAt = 0;
    const err = this.sim.spawn(me.id, own.id, { ...this.load, point: startsForward(own) ? GROUND_POINT : 'air' });
    if (err) return err;
    const v = world.vehicles.get(me.vehicleId!)!;
    if (startsForward(own)) {
      const s = map.spawns[me.team].ground[GROUND_POINT];
      this.origin.copy(v.pos);
      this.yaw = s.yaw;
    } else {
      const zone = map.zones[Math.floor(map.zones.length / 2)], { yaw } = map.spawns[me.team].air;
      this.yaw = yaw;
      this.origin.set(zone.x, map.height(zone.x, zone.z), zone.z);
      v.pos.set(zone.x - Math.sin(yaw) * FLIGHT.far, 0, zone.z - Math.cos(yaw) * FLIGHT.far);
      v.pos.y = Math.max(map.height(v.pos.x, v.pos.z), this.origin.y) + FLIGHT.high;
    }
    return null;
  }
  private muster() {
    const { own, sim, rider: me } = this, foe = me.team === 'blue' ? 'red' : 'blue', all = roster(own.era);
    const tanks = all.filter((d) => d.kind === 'ground' && !isSled(d) && d.id !== own.id).sort((a, b) => a.cost - b.cost);
    const planes = all.filter((d) => d.cls === 'fighter' || d.cls === 'attacker');
    RANGES.forEach((far, i) => this.enrol({ id: `target${i}`, def: tanks[Math.round((i * (tanks.length - 1)) / (RANGES.length - 1))], far, turn: TURNS[i], brain: null, backAt: 0 }, foe));
    if (own.cls === 'spaa' || own.cls === 'fighter') for (let i = 0; i < 2; i++) this.enrol({ id: `plane${i}`, def: planes[(i * 2 + 1) % planes.length], far: PLANES.far, turn: 90 + 180 * i, brain: new BotBrain(`plane${i}`, 'recruit', i + 1), backAt: 0 }, foe);
    for (const t of this.targets) { sim.world.players.get(t.id)!.name = t.def.short; this.place(t); }
  }
  private enrol(t: Target, team: 'blue' | 'red') { this.sim.addPlayer(t.id, t.def.short, true, team); this.targets.push(t); }

  private place(t: Target) {
    const { sim, world, map } = this, p = world.players.get(t.id)!;
    p.sp = SP.max;
    p.respawnAt = 0;
    const spot = t.brain ? null : this.spot(t);
    if ((!t.brain && !spot) || sim.spawn(t.id, t.def.id, t.brain ? { point: 'air', stores: 'guns' } : { point: GROUND_POINT })) { t.backAt = world.time + TARGET_AGAIN_S; return; }
    const v = world.vehicles.get(p.vehicleId!)!;
    v.invulnerableUntil = 0;
    if (spot) {
      v.pos.set(spot.x, map.height(spot.x, spot.z), spot.z);
      facing(this.yaw + t.turn * DEG, map.normal(spot.x, spot.z, up), v.quat);
      const input = neutralInput();
      input.aim.set(0, 0, 1).applyQuaternion(v.quat);
      sim.setInput(t.id, input);
    } else {
      const b = this.yaw + (t.turn - 90) * 0.15 * DEG;
      v.pos.set(this.origin.x + Math.sin(b) * t.far, 0, this.origin.z + Math.cos(b) * t.far);
      v.pos.y = map.height(v.pos.x, v.pos.z) + PLANES.high;
      facing(this.yaw + t.turn * DEG, null, v.quat);
      v.vel.applyQuaternion(v.quat.clone().multiply(facing(map.spawns[p.team].air.yaw, null, v.quat.clone()).invert()));
    }
  }
  private spot(t: Target): { x: number; z: number } | null {
    const { map, world, origin } = this, r = Math.hypot(t.def.dims[0], t.def.dims[2]) / 2 + 1, half = map.groundHalf - 20;
    eye.copy(origin).y += 2.4;
    for (const seen of [true, false]) for (let i = 0; i < 90; i++) {
      const b = this.yaw + (i % 2 ? 1 : -1) * (this.luck.range(0, 4) + i * 0.45) * DEG, far = t.far * this.luck.range(0.9, 1.1), x = origin.x + Math.sin(b) * far, z = origin.z + Math.cos(b) * far, y = map.height(x, z);
      if (Math.abs(x) > half || Math.abs(z) > half || y < map.waterLevel + 0.4 || map.normal(x, z, up).y < 0.95) continue;
      if (map.zones.some((k) => Math.hypot(k.x - x, k.z - z) < k.radius + 8) || [...world.vehicles.values()].some((v) => Math.hypot(v.pos.x - x, v.pos.z - z) < 14)) continue;
      if (map.queryProps(x, z, r, near).some((p) => p.solid && !world.destroyed.has(p.id))) continue;
      if (!seen || map.visible(eye, at.set(x, y + 1.6, z), world.destroyed)) return { x, z };
    }
    return null;
  }

  override update(dt: number) {
    super.update(dt);
    const { rider: me, world } = this, own = this.alive(me.vehicleId);
    me.score = me.kills = me.airKills = me.deaths = me.captures = 0;
    if (own) this.lostAt = null;
    else if (this.lostAt === null) this.lostAt = world.time;
    else if (world.time - this.lostAt > AGAIN_S) this.start();
    this.turn++;
    for (const t of this.targets) {
      const v = this.alive(world.players.get(t.id)!.vehicleId);
      if (!v) {
        if (!t.backAt) t.backAt = world.time + TARGET_AGAIN_S;
        else if (world.time > t.backAt) { t.backAt = 0; this.place(t); }
        continue;
      }
      v.spottedUntil = world.time + SEEN_S;
      if (t.brain && this.turn % 3 === 0) this.sim.setInput(t.id, { ...t.brain.think(this.sim, 3 * TICK).input, fire: false, fireSecondary: false });
    }
  }
  private alive(id: number | null): VehicleState | null {
    const v = id === null ? undefined : this.world.vehicles.get(id);
    return v?.alive ? v : null;
  }
  override drainEvents(): SimEvent[] { return super.drainEvents().filter((e) => e.t !== 'reward' && e.t !== 'nuke'); }
}
