import { Quaternion, Vector3 } from 'three';
import { DEG, clamp, damp, groupPose, layGun, smooth, type GroupPose } from '../../core/math.ts';
import { folded, groundMount } from '../../core/mount.ts';
import { GROUND_TRAITS } from '../../content/traits.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { dropAngle } from '../../battle/ballistics.ts';

export type Seat = 'chase' | 'sight' | 'binocular';
export interface Rays {
  cast(from: Vector3, dir: Vector3, max: number): number;
  height(x: number, z: number, y: number): number;
  wall(from: Vector3, dir: Vector3, max: number): number;
}

const UP = new Vector3(0, 1, 0), RIGHT = new Vector3(1, 0, 0);
const HALF_TURN = new Quaternion().setFromAxisAngle(UP, Math.PI);
const OPTIC = new Vector3(0, 0, 0.55);
const FAR_M = 4000, LOB_M = 600, NEAR_M = 6, STALL_S = 0.7, WALL_M = 0.7;
const OVER_M = 0.6, SKIM_M = 0.34, TOUCH_M = 0.3, BARREL_M = 0.5;
const DRIVING_MS = 2, ALIGNED = 1.5 * DEG;
const FEELERS = [0, -0.14, 0.14];
const trunnion = new Vector3(), eye = new Vector3(), line = new Vector3(), goal = new Vector3(), q = new Quaternion();
const pose: GroupPose = { pos: new Vector3(), quat: new Quaternion() };

export const GLASSES_ZOOM = 6;
export const sightFov = (zoom: number): number => 2 * Math.atan(Math.tan(32 * DEG) / zoom) / DEG;
type Layed = Pick<VehicleState, 'pos' | 'quat' | 'turretYaw' | 'gunPitch'>;
export const gunPose = (v: Layed, def: GroundDef): GroupPose => groupPose(v, groundMount(def), 'gun', pose);

const direct = (out: Vector3, yaw: number, pitch: number) => out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
const pitchOf = (d: Vector3) => Math.asin(clamp(d.y, -1, 1));
export const reachOf = (def: GroundDef): { near: number; far: number } => { const long = Math.max(...def.dims, def.airscrew ? 7 : 0); return { near: long * 0.6, far: long * 1.6 }; };
const crownOf = (def: GroundDef) => GROUND_TRAITS[def.id].crownM + SKIM_M;
const commanderOf = (def: GroundDef) => def.crew.find((c) => c.role === 'commander') ?? def.crew.find((c) => c.role === 'gunner')!;

const overBarrel = ({ turretYaw, gunPitch: laid }: Layed, def: GroundDef, { x, z }: Vector3) => {
  const { turret: { pivot: t }, gun: { barrelLength } } = def, gunPitch = layGun(groundMount(def), laid, trunnion), g = trunnion.toArray();
  const c = Math.cos(turretYaw), s = Math.sin(turretYaw), along = (x - t[0]) * s + (z - t[2]) * c - g[2], aside = Math.abs((x - t[0]) * c - (z - t[2]) * s - g[0]), reach = barrelLength * Math.cos(gunPitch);
  if (along < 0) return 0;
  return (t[1] + g[1] + Math.min(along, reach) * Math.tan(gunPitch) + BARREL_M) * (1 - smooth(BARREL_M, BARREL_M * 3, Math.hypot(aside, Math.max(0, along - reach))));
};
const dishOf = (def: GroundDef) => def.modules.find((m) => m.type === 'radar' && m.group === 'turret' && m.center[2] < 0);
const DISH_M = 1.3;
const screwOf = (def: GroundDef) => { const m = def.airscrew && def.modules.find((x) => x.type === 'transmission'); return m ? { top: m.center[1] + def.airscrew!.diameterM / 2, z: m.center[2], r: def.airscrew!.diameterM / 2 } : null; };
const OVER_SCREW_M = 0.7, SCREW_M = 0.5;

export class GroundView {
  camDist = 11;
  /** `camDist` on its way there. The camera turns around a place that hangs on this and not on `dist`, or a wall would move it to and fro. */
  private wish = 11;
  private dist = 11;
  private walled = false;
  zeroM = 0;
  private lobM = 0;
  get laidM(): number { return this.lobM || this.zeroM; }
  readonly look: Vector3;
  readonly aim: Vector3;
  private peeking = false;
  private peeked = false;
  private readonly rays: Rays;
  private glasses: { from: 'chase' | 'sight'; look: Vector3 } | null = null;
  private spent = false;
  private held: Vector3 | null = null;
  private lead = 0;
  /** The launcher is folded or on its way up: the sight looks where the player does until the launcher points there too. */
  private loose = false;
  private stall = 0;

  constructor(look: Vector3, aim: Vector3, rays: Rays) { this.look = look; this.aim = aim; this.rays = rays; }

  reset(v: VehicleState, def: GroundDef, laid = false) {
    this.glasses = this.held = null;
    this.loose = false;
    this.zeroM = this.lobM = this.lead = this.stall = 0;
    if (laid) this.sightDir(v, def, this.look); else this.look.set(0, 0, 1).applyQuaternion(v.quat);
    this.aim.copy(this.look);
    this.dist = this.wish = this.camDist = reachOf(def).far;
    this.peeking = this.walled = false;
  }
  stepOut() { this.glasses = this.held = null; }
  slide(steps: number, def: GroundDef) {
    const { near, far } = reachOf(def), to = this.camDist > 0 ? this.camDist * 1.14 ** steps : near * 1.14 ** (steps - 1);
    this.camDist = steps < 0 && to < near * 0.99 ? 0 : clamp(to, near, far);
  }

  private elevation(v: VehicleState, def: GroundDef) {
    const w = v.weapons[v.activeWeapon], sh = def.weapons[v.activeWeapon]?.ammo[w?.loaded ?? 0]?.shell;
    return this.laidM > 0 && sh ? dropAngle(sh, this.laidM) : 0;
  }
  sightDir(v: VehicleState, def: GroundDef, out: Vector3) {
    if (this.loose) return out.copy(this.look);
    return out.set(0, 0, 1).applyAxisAngle(RIGHT, this.elevation(v, def)).applyQuaternion(gunPose(v, def).quat);
  }
  private opticOf(v: Layed, def: GroundDef, out: Vector3) { const p = gunPose(v, def); return (this.loose ? out.copy(this.look).multiplyScalar(OPTIC.z) : out.copy(OPTIC).applyQuaternion(p.quat)).add(p.pos); }
  private hub(v: VehicleState, def: GroundDef, out: Vector3) {
    const { far } = reachOf(def), k = 1 - smooth(0, far * 0.8, this.wish), { center: [x, , z], group } = commanderOf(def);
    out.set(x, 0, z);
    if (group !== 'hull') { out.applyAxisAngle(UP, v.turretYaw); out.x += def.turret.pivot[0]; out.z += def.turret.pivot[2]; }
    out.setY(crownOf(def)).multiplyScalar(k).applyQuaternion(v.quat).add(v.pos);
    const screw = screwOf(def);
    out.y += (screw ? screw.top + OVER_SCREW_M : def.dims[1] + OVER_M) * (1 - k);
    return out;
  }
  private eyeOf(seat: Seat, v: VehicleState, def: GroundDef, out: Vector3) {
    if (seat === 'sight') return this.opticOf(v, def, out);
    if (seat === 'binocular') { out.copy(v.pos).y += def.dims[1] + 0.45; return out; }
    this.hub(v, def, out).addScaledVector(this.look, -this.dist);
    this.lift(v, def, out);
    out.y = Math.max(out.y, this.rays.height(out.x, out.z, v.pos.y) + 0.7);
    return out;
  }
  private lift(v: VehicleState, def: GroundDef, out: Vector3) {
    out.sub(v.pos).applyQuaternion(q.copy(v.quat).invert());
    const [w, , l] = def.dims, off = Math.hypot(Math.max(0, Math.abs(out.x) - w / 2), Math.max(0, Math.abs(out.z) - l / 2)), floor = crownOf(def) * (1 - smooth(0.5, 1.8, off)), dish = dishOf(def), screw = screwOf(def);
    if (floor > 0) out.y = Math.max(out.y, floor);
    out.y = Math.max(out.y, overBarrel(v, def, out));
    if (dish) {
      const { pivot } = def.turret, c = Math.cos(v.turretYaw), s = Math.sin(v.turretYaw), [a, b, d] = dish.center, aside = Math.hypot(out.x - pivot[0] - a * c - d * s, out.z - pivot[2] - d * c + a * s);
      out.y = Math.max(out.y, (pivot[1] + b + dish.size[1] / 2 + SKIM_M) * (1 - smooth(DISH_M - 0.18, DISH_M, aside)));
    }
    if (screw) out.y = Math.max(out.y, (screw.top + SKIM_M) * (1 - smooth(SCREW_M - 0.2, SCREW_M + 0.5, Math.hypot(Math.max(0, Math.abs(out.x) - screw.r), out.z - screw.z))));
    out.applyQuaternion(v.quat).add(v.pos);
  }
  focus(seat: Seat, v: VehicleState, def: GroundDef, out: Vector3, max = FAR_M) {
    if (seat === 'sight') this.sightDir(v, def, line); else line.copy(this.look);
    this.eyeOf(seat, v, def, out);
    if (seat === 'chase') out.addScaledVector(line, this.dist);
    const d = this.rays.cast(out, line, max);
    out.addScaledVector(line, d < 0 ? max : d);
    return d;
  }
  private readonly there = { pos: new Vector3(), quat: new Quaternion(), turretYaw: 0, gunPitch: 0 };
  private through(p: Vector3, v: VehicleState, def: GroundDef, out: Vector3) {
    const { there } = this;
    there.pos = v.pos; there.quat = v.quat;
    out.copy(p).sub(gunPose(v, def).pos).normalize();
    for (let i = 0; i < 4; i++) {
      line.copy(out).applyQuaternion(q.copy(v.quat).invert());
      there.turretYaw = Math.atan2(line.x, line.z);
      there.gunPitch = Math.asin(clamp(line.y, -1, 1)) + this.elevation(v, def);
      out.copy(p).sub(this.opticOf(there, def, eye)).normalize();
    }
    return out;
  }
  private face(seat: Seat, v: VehicleState, def: GroundDef, p: Vector3) {
    if (seat === 'sight') { this.through(p, v, def, this.look); this.settle(v, def); return; }
    if (seat === 'chase') this.look.copy(p).sub(this.hub(v, def, eye)).normalize();
    for (let i = 0; i < 4; i++) { this.eyeOf(seat, v, def, eye); this.look.copy(p).sub(eye).normalize(); }
  }
  private settle(v: VehicleState, def: GroundDef) { this.lead = this.sightDir(v, def, line).angleTo(this.look); this.stall = 0; }
  private turnTo(from: Seat, to: Seat, v: VehicleState, def: GroundDef) {
    const d = this.focus(from, v, def, goal);
    if (d >= 0 && d < NEAR_M) goal.addScaledVector(line, FAR_M);
    this.face(to, v, def, goal);
    return to;
  }

  leaveSight() { if (this.glasses) this.glasses.from = 'chase'; this.peeking = false; }
  toggleSight(seat: Seat, v: VehicleState, def: GroundDef) {
    if (seat !== 'sight') {
      this.spent = seat === 'binocular';
      this.glasses = null;
      if (this.lobM) { this.zeroM = Math.round(this.lobM / 10) * 10; this.lobM = 0; }
      return this.turnTo(seat, 'sight', v, def);
    }
    const from = gunPose(v, def).pos.clone(), d = this.rays.cast(from, this.look, FAR_M);
    this.face('chase', v, def, goal.copy(from).addScaledVector(this.look, d < NEAR_M ? FAR_M : d));
    return 'chase';
  }
  raise(down: boolean, seat: Seat, v: VehicleState, def: GroundDef) {
    if (!down) this.spent = false;
    if (seat !== 'binocular') this.glasses = null;
    if (down && !this.spent && seat !== 'binocular') {
      this.glasses = { from: this.peeking ? 'sight' : seat, look: this.look.clone() };
      this.peeking = false;
      this.hold(v, def);
      return this.turnTo(seat, 'binocular', v, def);
    }
    if (down || seat !== 'binocular') return seat;
    const back = this.glasses?.from ?? 'chase';
    this.glasses = null;
    if (back === 'chase' || !this.held) return this.turnTo('binocular', 'chase', v, def);
    this.look.copy(this.held).sub(gunPose(v, def).pos).normalize();
    this.settle(v, def);
    return 'sight';
  }

  peek(down: boolean, seat: Seat, v: VehicleState, def: GroundDef) {
    if (!down) this.peeked = false;
    if (this.peeking && seat !== 'chase') this.peeking = false;
    if (down && seat === 'sight' && !this.peeked) {
      this.face('chase', v, def, goal.copy(this.hold(v, def)));
      this.peeking = this.peeked = true;
      return 'chase';
    }
    if (down || !this.peeking) return seat;
    this.peeking = false;
    this.sightDir(v, def, this.look);
    this.settle(v, def);
    return 'sight';
  }
  private follow(v: VehicleState, def: GroundDef) {
    if (!def.gun.fold) return;
    if (folded(def, v.gunPitch) > 0 || v.vel.length() > DRIVING_MS) { this.loose = true; return; }
    if (!this.loose) return;
    this.loose = false;
    this.loose = this.sightDir(v, def, line).angleTo(this.look) > ALIGNED;
  }
  turn(seat: Seat, dx: number, dy: number, zoom: number, v: VehicleState, def: GroundDef, dt: number) {
    const { look } = this;
    this.follow(v, def);
    const yaw = Math.atan2(look.x, look.z) + dx, pitch = clamp(pitchOf(look) + dy, -0.9, 1.2);
    const sight = seat === 'sight', lim = sightFov(zoom) * DEG * 0.42;
    if (sight) {
      const off = this.sightDir(v, def, line).angleTo(look);
      this.stall = off < this.lead - 2e-4 ? 0 : this.stall + dt;
      this.lead = Math.max(lim, Math.min(this.lead, off));
      if (this.stall > STALL_S) this.lead = Math.max(lim, damp(this.lead, 0, 3, dt));
    }
    direct(look, yaw, pitch);
    if (seat === 'chase') {
      this.hub(v, def, eye);
      this.wish = damp(this.wish, this.camDist, 11, dt);
      let free = this.wish + WALL_M, hard = free;
      for (const side of FEELERS) {
        const room = this.rays.wall(eye, line.copy(look).negate().applyAxisAngle(UP, side), free);
        if (side === 0) hard = room;
        free = Math.min(free, room);
      }
      free = clamp(free - WALL_M, 0, this.wish);
      this.walled = free < this.wish || (this.walled && this.dist < this.wish - 0.05);
      this.dist = this.walled ? Math.min(damp(this.dist, free, free < this.dist ? 32 : 3.5, dt), Math.max(0, hard - TOUCH_M)) : this.wish;
    }
    if (!sight) return;
    const ang = line.angleTo(look);
    if (ang > this.lead) look.lerp(line, 1 - this.lead / ang).normalize();
  }

  layOn(v: VehicleState, def: GroundDef) {
    const d = this.focus('binocular', v, def, goal);
    if (d >= 0 && d < NEAR_M) goal.addScaledVector(line, FAR_M);
    this.through(goal, v, def, this.aim);
    const from = gunPose(this.there, def).pos.clone();
    this.held = from.addScaledVector(this.aim, from.distanceTo(goal));
  }
  private hold(v: VehicleState, def: GroundDef) {
    if (!this.held) {
      const from = gunPose(v, def).pos.clone(), d = this.rays.cast(from, this.aim, FAR_M);
      this.held = from.addScaledVector(this.aim, d < 0 ? FAR_M : d);
    }
    return this.held;
  }
  command(seat: Seat, free: boolean, v: VehicleState, def: GroundDef) {
    if (free) { this.held = null; return this.sightDir(v, def, this.aim); }
    if (seat === 'binocular') return this.aim.copy(this.hold(v, def)).sub(gunPose(v, def).pos).normalize();
    this.held = null;
    this.lobM = 0;
    if (seat === 'chase' && this.focus('chase', v, def, goal, 3000) >= 0) {
      this.aim.copy(goal).sub(gunPose(v, def).pos);
      if (def.weapons[v.activeWeapon]?.kind === 'rockets') this.lobM = Math.min(this.aim.length(), LOB_M);
      this.aim.normalize();
    } else this.aim.copy(this.look);
    return this.aim;
  }
  place(seat: Seat, v: VehicleState, def: GroundDef, zoom: number, pos: Vector3, quat: Quaternion) {
    this.eyeOf(seat, v, def, pos);
    if (seat === 'sight' && !this.loose) {
      quat.copy(gunPose(v, def).quat).multiply(HALF_TURN).multiply(q.setFromAxisAngle(RIGHT, -this.elevation(v, def)));
      return sightFov(zoom);
    }
    const dir = this.look;
    quat.setFromAxisAngle(UP, Math.atan2(-dir.x, -dir.z)).multiply(q.setFromAxisAngle(RIGHT, pitchOf(dir)));
    return seat === 'binocular' ? sightFov(GLASSES_ZOOM) : seat === 'sight' ? sightFov(zoom) : 0;
  }
}
