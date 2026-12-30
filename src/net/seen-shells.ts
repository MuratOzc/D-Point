import { Quaternion, Vector3 } from 'three';
import { clamp, damp } from '../core/math.ts';
import type { ShellState, WorldState } from '../core/types/state.ts';
import { getDef } from '../content/index.ts';
import { stepShell } from '../battle/ballistics.ts';
import { probeArmor, sweepVehicle } from '../battle/damage/index.ts';
import { TICK } from '../battle/match/index.ts';
import type { GameMap } from '../world/map.ts';
import type { FxRecord } from './protocol.ts';
import type { Timing } from './timing.ts';
import type { Timeline } from './timeline.ts';

const MAX_SHELL_S = 75;
const _a = new Vector3(), _b = new Vector3(), _d = new Vector3(), _q = new Quaternion();
interface Guided { pos: Vector3; vel: Vector3; at: number; own: boolean; }

export class SeenShells {
  private readonly world: WorldState;
  private readonly map: GameMap;
  private readonly timing: Timing;
  private readonly timeline: Timeline;
  private readonly alias = new Map<number, number>();
  private readonly guided = new Map<number, Guided>();
  constructor(world: WorldState, map: GameMap, timing: Timing, timeline: Timeline) {
    this.world = world;
    this.map = map;
    this.timing = timing;
    this.timeline = timeline;
  }

  forget() {
    this.alias.clear();
    this.guided.clear();
  }
  skip() {
    this.world.shells.clear();
    this.guided.clear();
  }
  isOwn(id: number) { return this.alias.has(id); }
  own(id: number) { this.alias.set(id, id); }
  confirm(r: Extract<FxRecord, { k: 'shell' }>, localId: number) {
    this.alias.set(r.id, localId);
    const s = this.world.shells.get(localId);
    if (!s) return;
    const lead = Math.max(0, s.age - r.age);
    s.def = r.def;
    s.pos.copy(r.pos);
    s.vel.copy(r.vel);
    if (s.def.type === 'NUKE') s.pos.addScaledVector(s.vel, lead);
    else for (let left = lead, age = r.age; left > 1e-4;) { const h = Math.min(TICK, left); stepShell(s.pos, s.vel, s.def, age, h, this.world.weather.wind); left -= h; age += h; }
    if (this.isGuided(s)) this.guided.set(localId, { pos: s.pos.clone(), vel: s.vel.clone(), at: this.world.time, own: true });
  }
  private isGuided(s: ShellState) { return s.def.type === 'NUKE' || (s.def.guidance !== undefined && s.def.guidance.kind !== 'none'); }
  fx(r: FxRecord, at: number, own: boolean) {
    const w = this.world;
    switch (r.k) {
      case 'shell': {
        const pos = r.pos.clone(), vel = r.vel.clone();
        if (r.weapon !== null) {
          const m = _a.copy(vel).multiplyScalar(-r.age).add(pos), d = _d.copy(vel).normalize();
          this.timeline.events.push({ t: 'shot', vehicleId: r.ownerId, weapon: r.weapon, shell: r.def, pos: [m.x, m.y, m.z], dir: [d.x, d.y, d.z] });
        }
        const s: ShellState = { id: r.id, def: r.def, ownerId: r.ownerId, team: r.team, pos, vel, age: r.age, dist: vel.length() * r.age, targetId: null };
        const late = clamp((own ? this.timing.clock.server : this.timing.clock.render) - at, 0, 0.3);
        if (late > 0) {
          _a.copy(pos);
          if (r.def.type === 'NUKE') pos.addScaledVector(vel, late);
          else stepShell(pos, vel, r.def, s.age, late, this.world.weather.wind);
          s.dist += _a.distanceTo(pos);
          s.age += late;
        }
        w.shells.set(r.id, s);
        break;
      }
      case 'shot': this.timeline.events.push({ t: 'shot', vehicleId: r.ownerId, weapon: r.weapon, shell: r.def, pos: r.pos, dir: r.dir }); break;
      case 'gone': {
        const id = this.alias.get(r.id) ?? r.id;
        w.shells.delete(id);
        this.guided.delete(id);
        this.alias.delete(r.id);
        break;
      }
      case 'guide': {
        const id = this.alias.get(r.id) ?? r.id, s = w.shells.get(id);
        if (!s) break;
        s.targetId = r.targetId || null;
        this.guided.set(id, { pos: r.pos, vel: r.vel, at, own });
        break;
      }
      case 'event': this.timeline.events.push(r.e); break;
    }
  }
  step(dt: number, mine: number) {
    const w = this.world;
    for (const s of w.shells.values()) {
      const g = this.guided.get(s.id), nuke = s.def.type === 'NUKE';
      _a.copy(s.pos);
      if (g) {
        const target = (g.own ? this.timing.clock.server + this.timing.rtt : this.timing.clock.render) - g.at;
        s.vel.copy(g.vel);
        s.pos.addScaledVector(g.vel, dt);
        _b.copy(g.pos).addScaledVector(g.vel, clamp(target, 0, 0.5));
        if (_b.distanceTo(s.pos) > 60) s.pos.copy(_b); else s.pos.lerp(_b, 1 - Math.exp(-9 * dt));
      } else if (nuke) {
        s.vel.x = damp(s.vel.x, 0, 0.55, dt);
        s.vel.z = damp(s.vel.z, 0, 0.55, dt);
        s.pos.addScaledVector(s.vel, dt);
      } else stepShell(s.pos, s.vel, s.def, s.age, dt, this.world.weather.wind);
      if (nuke) s.pos.y = Math.max(s.pos.y, Math.max(this.map.height(s.pos.x, s.pos.z), this.map.waterLevel) + 5);
      s.age += dt;
      s.dist += _a.distanceTo(s.pos);
      if (s.age > MAX_SHELL_S || Math.abs(s.pos.x) > 20000 || Math.abs(s.pos.z) > 20000 || (!nuke && s.ownerId === mine && this.blocked(_a, s))) { w.shells.delete(s.id); this.guided.delete(s.id); }
    }
  }
  private blocked(from: Vector3, s: ShellState) {
    const dir = _d.copy(s.pos).sub(from), len = dir.length();
    if (len < 1e-4 || s.dist < 3) return false;
    dir.multiplyScalar(1 / len);
    if (this.map.raycastTerrain(from, dir, len) >= 0 || this.map.raycastProps(from, dir, len, this.world.destroyed, true)) return true;
    for (const v of this.world.vehicles.values()) {
      if (v.id === s.ownerId) continue;
      const def = getDef(v.defId), t = sweepVehicle(v, def, from, s.pos);
      if (t < 0) continue;
      _q.copy(v.quat).invert();
      const o = _b.copy(from).addScaledVector(dir, t).sub(v.pos).applyQuaternion(_q).toArray(), d = dir.clone().applyQuaternion(_q).toArray();
      if (probeArmor(def, v.turretYaw, v.gunPitch, o, d, s.def, s.dist)) return true;
    }
    return false;
  }
}
