import * as THREE from 'three';
import { DEG } from '../../core/math.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { MapProp } from '../../world/types.ts';
import { getDef } from '../../content/index.ts';
import { heliMem } from '../../battle/air/heli.ts';
import { airMem } from '../../battle/air/state.ts';
import { facing } from '../../battle/match/movement.ts';
import { type Opts, xyz, need, num, ahead, yawOf } from './args.ts';
import type { Held } from './held.ts';

export class Places {
  readonly names = new Map<string, number>();
  private readonly held: Held;

  constructor(held: Held) { this.held = held; }

  vehicle(name: string) {
    if (name === 'me') return this.held.mine;
    const id = this.names.get(name) ?? (name.startsWith('#') ? Number(name.slice(1)) : NaN);
    return this.held.solo.world.vehicles.get(id) ?? null;
  }
  prop(text: string) {
    const [, how, what] = /^(prop|kind):(\w+)$/.exec(text) ?? [], { props } = this.held.map, gone = this.held.solo.world.destroyed, at = this.held.me?.pos ?? this.held.game.camera.position;
    if (how === 'prop') return need(props[Number(what)], `no ${text}`);
    if (how !== 'kind') return null;
    let best: MapProp | null = null, d = Infinity;
    for (const p of props) if (p.kind === what && !gone.has(p.id)) { const q = Math.hypot(p.x - at.x, p.z - at.z); if (q < d) { d = q; best = p; } }
    return need(best, `none of the kind ${what} stands on this map`);
  }
  spot(text: string) {
    const start = this.start(text);
    if (start) return new THREE.Vector3(start.x, this.held.map.height(start.x, start.z), start.z);
    const [, site] = /^site:(\w+)$/.exec(text) ?? [], zones = this.held.solo.world.zones, zone = site ? zones.find((q) => q.id === site) ?? zones[Number(site)] : undefined;
    if (site && !zone) throw new Error(`no ${text}, only ${zones.map((q) => `site:${q.id}`).join(' ')}`);
    if (zone) return new THREE.Vector3(zone.x, this.held.map.height(zone.x, zone.z), zone.z);
    const v = this.vehicle(text), p = v ? null : this.prop(text);
    if (v) return new THREE.Vector3(v.pos.x, v.pos.y + getDef(v.defId).dims[1] * 0.5, v.pos.z);
    if (p) return new THREE.Vector3(p.x, p.y + p.half[1], p.z);
    const c = text.split(','), x = Number(c[0]), z = Number(c.at(-1)), h = c.length === 3 ? c[1] : '+0', y = Number(h);
    if (c.length < 2 || c.length > 3 || Number.isNaN(x + y + z)) throw new Error(`"${text}" is no place: x,z  x,y,z  x,+h,z  a vehicle's name  prop:<id>  kind:<kind>  site:<id>  spawn[:red|:blue][:n]  runway[:red|:blue]`);
    return new THREE.Vector3(x, h.startsWith('+') ? this.held.map.height(x, z) + y : y, z);
  }
  start(text: string): { x: number; z: number; yaw: number } | null {
    const [, what, a, b] = /^(spawn|runway)(?::(\w+))?(?::(\d+))?$/.exec(text) ?? [];
    if (!what) return null;
    const own = this.held.solo.world.players.get(this.held.solo.localPlayerId)!.team, side = a === 'red' || a === 'blue' ? a : own, s = this.held.map.spawns[side], n = Number(b ?? (a && a !== side ? a : 0));
    if (a && a !== side && !/^\d+$/.test(a)) throw new Error(`${what}:red or ${what}:blue`);
    return what === 'runway' ? s.airfield : need(s.ground[n], `${side} has the starts 0 to ${s.ground.length - 1}`);
  }
  place(text: string, o: Opts) {
    const [where = '', given] = text.split('@'), start = this.start(where), face = given ?? String(start ? start.yaw / DEG : 0), at = this.spot(where), to = Number(face);
    if (o.dist !== undefined) {
      const [, turn] = /^front([+-]\d+)?$/.exec(o.dir ?? '') ?? [null, null], v = turn === null ? null : need(this.vehicle(where), 'dir=front belongs to a vehicle'), dir = v ? yawOf(v) / DEG + Number(turn ?? 0) : num(o.dir, 0);
      const y = at.y - this.held.map.height(at.x, at.z) > 30 ? at.y : -Infinity;
      at.addScaledVector(ahead(dir), num(o.dist, 0));
      at.y = Math.max(y, this.held.map.height(at.x, at.z));
      return { at, deg: dir + 180 };
    }
    if (!Number.isNaN(to)) return { at, deg: to };
    const t = this.spot(face);
    return { at, deg: Math.atan2(t.x - at.x, t.z - at.z) / DEG };
  }
  put(v: VehicleState, text: string, o: Opts) {
    const { at, deg } = this.place(text, o), def = getDef(v.defId), { map, game } = this.held, air = def.kind === 'air', rotor = air && def.rotor, stands = air && !rotor && text.startsWith('runway') && o.up === undefined && o.dist === undefined && o.kmh === undefined;
    if (stands) at.y = map.height(at.x, at.z) + def.gearHeight; else if (air) at.y = Math.max(at.y + num(o.up, 0), map.height(at.x, at.z) + (rotor ? def.gearHeight : 60)); else at.y = map.height(at.x, at.z, at.y);
    v.pos.copy(at);
    facing(deg * DEG, air ? null : map.normal(at.x, at.z, new THREE.Vector3(), at.y), v.quat);
    v.vel.set(0, 0, o.kmh === undefined ? (air && !rotor && !stands ? Math.min(def.cornerMs, def.vne * 0.75) : 0) : num(o.kmh, 0) / 3.6).applyQuaternion(v.quat);
    v.angVel.set(0, 0, 0);
    v.turretYaw = v.gunPitch = v.trackL = v.trackR = 0;
    v.invulnerableUntil = 0;
    if (air) { airMem.delete(v); heliMem.delete(v); v.gearDown = !!rotor || stands; v.grounded = v.gearDown && at.y < map.height(at.x, at.z) + def.gearHeight + 0.1; if (rotor) v.rpm = 1; }
    if (v === this.held.me) {
      game.station.lookDir.set(0, 0, 1).applyQuaternion(v.quat);
      game.station.aimDir.copy(game.station.lookDir);
      if (def.kind === 'ground') game.station.seat.reset(v, def); else game.station.pilot.reset(v);
    }
    return xyz(v.pos);
  }
}
