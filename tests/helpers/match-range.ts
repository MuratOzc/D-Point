import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import { groupPose } from '../../src/core/math.ts';
import { groundMount } from '../../src/core/mount.ts';
import type { BattleMap, MapProp, PropHit, PropKind } from '../../src/world/types.ts';
import type { ControlInput, SpawnOptions } from '../../src/core/types/input.ts';
import type { Era, V3, VehicleId } from '../../src/core/types/ids.ts';
import type { GroundDef } from '../../src/core/types/vehicles.ts';
import type { SimEvent } from '../../src/core/types/events.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { AIR_IDS, GROUND_IDS, getDef, startsForward } from '../../src/content/index.ts';
import { flightTime } from '../../src/battle/ballistics.ts';
import { MatchSim, TICK, cheapestGround, neutralInput, type MatchOptions } from '../../src/battle/match/index.ts';
import type { Core } from '../../src/battle/match/core.ts';
import { KINDS } from '../../src/world/props/kinds.ts';
import { fixedWeather } from '../../src/world/weather.ts';

export class Range implements BattleMap {
  readonly id = 'valley';
  readonly climate = 'temperate';
  readonly airHalf = 8000;
  readonly groundHalf = 1900;
  readonly waterLevel = -20;
  readonly zones: BattleMap['zones'] = [{ id: 'A', x: -600, z: 0, radius: 50, label: 'A' }, { id: 'B', x: 0, z: 0, radius: 50, label: 'B' }, { id: 'D', x: 600, z: 0, radius: 50, label: 'D' }];
  readonly spawns: BattleMap['spawns'] = {
    blue: { ground: [-600, 0, 600].map((x) => ({ x, z: 1300, yaw: Math.PI })), air: { x: 0, z: 6000, alt: 1500, yaw: Math.PI }, airfield: { x: 0, z: 5200, yaw: Math.PI, length: 1600 } },
    red: { ground: [-600, 0, 600].map((x) => ({ x, z: -1300, yaw: 0 })), air: { x: 0, z: -6000, alt: 1500, yaw: 0 }, airfield: { x: 0, z: -5200, yaw: 0, length: 1600 } },
  };
  readonly props: MapProp[] = [];
  ridge: { z: number; h: number } | null = null;

  add(kind: PropKind, x: number, z: number, half: V3, hp: number, crushT = Infinity): MapProp {
    const p: MapProp = { id: this.props.length + 1, kind, x, y: 0, z, yaw: 0, scale: 1, half, crushT, hp, solid: true, variant: 0 };
    this.props.push(p);
    return p;
  }
  height(_x: number, z: number) { return this.ridge && Math.abs(z - this.ridge.z) < 10 ? this.ridge.h : 0; }
  normal(_x: number, _z: number, out: Vector3) { return out.set(0, 1, 0); }
  surface(): 'grass' { return 'grass'; }
  raycastTerrain(from: Vector3, dir: Vector3, max: number) {
    if (this.ridge) for (let t = 0; t <= max; t += 2) if (from.y + dir.y * t < this.height(0, from.z + dir.z * t)) return t;
    if (from.y < 0) return 0;
    const t = dir.y < 0 ? -from.y / dir.y : Infinity;
    return t <= max ? t : -1;
  }
  raycastProps(from: Vector3, dir: Vector3, max: number, destroyed: ReadonlySet<number>, through: boolean | 'soft' = false): PropHit | null {
    let best: PropHit | null = null;
    for (const p of this.props) {
      const soft = !!KINDS[p.kind].soft && p.crushT <= 15;
      if (destroyed.has(p.id) || (through ? soft !== (through === 'soft') : !p.solid)) continue;
      const o = [from.x - p.x, from.y - p.y - p.half[1], from.z - p.z], d = [dir.x, dir.y, dir.z];
      let lo = 0, hi = Infinity;
      for (let i = 0; i < 3; i++) {
        if (Math.abs(d[i]) < 1e-9) { if (Math.abs(o[i]) > p.half[i]) hi = -1; continue; }
        const a = (-p.half[i] - o[i]) / d[i], b = (p.half[i] - o[i]) / d[i];
        lo = Math.max(lo, Math.min(a, b));
        hi = Math.min(hi, Math.max(a, b));
      }
      if (lo <= hi && lo < (best?.dist ?? max)) best = { dist: lo, out: hi, prop: p, normal: [0, 0, -Math.sign(dir.z)] };
    }
    return best;
  }
  visible(from: Vector3, to: Vector3) {
    const d = to.clone().sub(from), l = d.length();
    return this.raycastTerrain(from, d.normalize(), l - 1) < 0;
  }
  queryProps(x: number, z: number, r: number, out: MapProp[]) {
    out.length = 0;
    for (const p of this.props) if (Math.hypot(p.x - x, p.z - z) < r + Math.hypot(p.half[0], p.half[2])) out.push(p);
    return out;
  }
  applyCrater() {}
  findPath(_x: number, _z: number, x: number, z: number) { return [{ x, z }]; }
  open() { return true; }
}

export const GROUND: SpawnOptions = { point: 1 };
export const AIRSPAWN: SpawnOptions = { point: 'air' };

export function make(era: Era, o: Partial<MatchOptions> = {}): { sim: MatchSim; map: Range } {
  const map = new Range();
  return { map, sim: new MatchSim({ era, map, weather: fixedWeather('fair', 17), seed: 3, warmupS: 0, ...o }) };
}
export function duel(era: Era, o?: Partial<MatchOptions>): { sim: MatchSim; map: Range } {
  const m = make(era, o);
  m.sim.addPlayer('b', 'Blue', false, 'blue');
  m.sim.addPlayer('r', 'Red', false, 'red');
  return m;
}
export const core = (sim: MatchSim): Core => (sim as unknown as { c: Core }).c;
export const inputOf = (sim: MatchSim, id: string): ControlInput => core(sim).inputs.get(id)!;
export const vehicleOf = (sim: MatchSim, id: string): VehicleState => sim.world.vehicles.get(sim.world.players.get(id)!.vehicleId!)!;

export function field(sim: MatchSim, id: string, def: VehicleId, x: number, z: number, yaw: number, y = 0): VehicleState {
  const p = sim.world.players.get(id)!, sp = p.sp;
  p.sp = 5000;
  p.respawnAt = 0;
  assert.equal(sim.spawn(id, def, startsForward(getDef(def)) ? GROUND : AIRSPAWN), null);
  p.sp = sp;
  const v = vehicleOf(sim, id);
  v.pos.set(x, y, z);
  v.quat.setFromAxisAngle(new Vector3(0, 1, 0), yaw);
  if (y > 0) v.vel.set(0, 0, v.vel.length()).applyQuaternion(v.quat);
  v.invulnerableUntil = 0;
  sim.setInput(id, { ...neutralInput(), aim: new Vector3(Math.sin(yaw), 0, Math.cos(yaw)), throttle: y > 0 ? 0.9 : 0 });
  return v;
}
export function run(sim: MatchSim, seconds: number, each?: (t: number, last: SimEvent[]) => boolean | void): SimEvent[] {
  const out: SimEvent[] = [];
  let last = sim.drainEvents();
  out.push(...last);
  for (let i = 0, n = Math.round(seconds / TICK); i < n; i++) {
    if (each?.(i * TICK, last) === true) break;
    sim.step(TICK);
    last = sim.drainEvents();
    out.push(...last);
  }
  return out;
}
export const of = <T extends SimEvent['t']>(ev: SimEvent[], t: T): Extract<SimEvent, { t: T }>[] => ev.filter((e): e is Extract<SimEvent, { t: T }> => e.t === t);

const pose = { pos: new Vector3(), quat: new Quaternion() }, eye = new Vector3(), mark = new Vector3();
export function aimAt(sim: MatchSim, v: VehicleState, at: Vector3, up = 0): void {
  const d = getDef(v.defId) as GroundDef;
  groupPose(v, groundMount(d), 'gun', pose);
  const aim = inputOf(sim, v.playerId).aim.copy(at).sub(pose.pos).normalize();
  aim.y += up;
  aim.normalize();
}

export function scripted(sim: MatchSim): (tick: number) => void {
  const era = sim.world.era, zones = sim.world.zones, basic = GROUND_IDS[era].find((g) => getDef(g).cost === cheapestGround(sim.world, 'blue'))!;
  const deploy = (id: string, i: number, tick: number) => {
    const list: VehicleId[] = i % 5 === 0 ? AIR_IDS[era] : GROUND_IDS[era];
    for (let k = 0; k < 3; k++) {
      const def = list[(tick + i + k) % list.length];
      if (sim.spawn(id, def, !startsForward(getDef(def)) ? AIRSPAWN : { point: (i + k) % 3 }) === null) return;
    }
    sim.spawn(id, basic, { point: i % 3 });
  };
  const routes = new Map<number, { x: number; z: number }[]>();
  return (tick) => {
    let i = 0;
    for (const p of sim.world.players.values()) {
      i++;
      const v = p.vehicleId === null ? undefined : sim.world.vehicles.get(p.vehicleId);
      if (!v?.alive) { if ((tick + i) % 30 === 0) deploy(p.id, i, tick); continue; }
      if ((tick + i) % 5) continue;
      const input = inputOf(sim, p.id), def = getDef(v.defId);
      let foe: VehicleState | null = null, near = 2500;
      for (const o of sim.world.vehicles.values()) {
        if (!o.alive || o.team === v.team || getDef(o.defId).kind === 'air') continue;
        const d = o.pos.distanceTo(v.pos);
        if (d >= near || !sim.map.visible(eye.copy(v.pos).setY(v.pos.y + 2.2), mark.copy(o.pos).setY(o.pos.y + 1.8), sim.world.destroyed)) continue;
        near = d;
        foe = o;
      }
      const z = zones[i % 3], dx = z.x + (i % 4) * 9 - 14 - v.pos.x, dz = z.z - v.pos.z, dist = Math.hypot(dx, dz);
      if (def.kind === 'air') {
        input.throttle = 1;
        input.aim.set(dx, (900 - v.pos.y) * 0.6 + 1, dz).normalize();
        input.fire = near < 900;
        input.fireSecondary = tick % 90 < 5;
        continue;
      }
      if (!routes.has(v.id) || (tick + i) % 600 < 5) routes.set(v.id, sim.map.findPath(v.pos.x, v.pos.z, v.pos.x + dx, v.pos.z + dz));
      const route = routes.get(v.id)!;
      while (route.length > 1 && Math.hypot(route[0].x - v.pos.x, route[0].z - v.pos.z) < 12) route.shift();
      const wx = (route[0]?.x ?? z.x) - v.pos.x, wz = (route[0]?.z ?? z.z) - v.pos.z;
      const f = new Vector3(0, 0, 1).applyQuaternion(v.quat), err = Math.atan2(f.z * wx - f.x * wz, f.x * wx + f.z * wz);
      input.steer = Math.max(-1, Math.min(1, err * 2));
      input.throttle = dist < 14 ? 0 : Math.abs(err) > 1 ? 0.2 : 1;
      input.brake = dist < 14;
      input.fire = !!foe;
      if (v.weapons[0].ammo.every((n) => n <= 0)) { sim.act(p.id, { type: 'bail' }); continue; }
      if (dist < 14 && v.repair.kind === 'none') sim.act(p.id, { type: 'repair' });
      if (!foe) continue;
      const st = v.weapons[v.activeWeapon], t = flightTime(def.weapons[v.activeWeapon].ammo[st.loaded].shell, near);
      aimAt(sim, v, foe.pos.clone().addScaledVector(foe.vel, t).add(new Vector3(0, 1.2, 0)), (4.9 * t * t) / near);
    }
  };
}
export const total = (n: number[]) => n.reduce((a, b) => a + b, 0);
