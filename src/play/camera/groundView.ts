import { Quaternion, Vector3 } from 'three';
import { DEG, clamp, damp, groupPose, smooth, wrapPi, type GroupPose } from '../../core/math.ts';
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
const OPTIC = new Vector3(0, 0.3, 0.55);
const FAR_M = 4000, LOB_M = 600, NEAR_M = 6, STALL_S = 0.7, WALL_M = 0.7;
const NEAREST_M = 1.9, OVER_M = 0.6, SKIM_M = 0.34, HOME = 6.5, TOUCH_M = 0.3;
const FEELERS = [0, -0.14, 0.14];
const eye = new Vector3(), line = new Vector3(), goal = new Vector3(), q = new Quaternion();
const pose: GroupPose = { pos: new Vector3(), quat: new Quaternion() };

export const GLASSES_ZOOM = 6;
export const sightFov = (zoom: number): number => 2 * Math.atan(Math.tan(32 * DEG) / zoom) / DEG;
type Layed = Pick<VehicleState, 'pos' | 'quat' | 'turretYaw' | 'gunPitch'>;
export const gunPose = (v: Layed, def: GroundDef): GroupPose => groupPose(v, { turret: def.turret.pivot, gun: def.gun.pivot }, 'gun', pose);

const direct = (out: Vector3, yaw: number, pitch: number) => out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
const pitchOf = (d: Vector3) => Math.asin(clamp(d.y, -1, 1));
export const reachOf = (def: GroundDef): { near: number; usual: number; far: number } => { const long = Math.max(...def.dims, def.airscrew ? 7 : 0); return { near: NEAREST_M, usual: long * 1.6, far: long * 2.1 }; };
const overRoof = ({ dims, turret, gun }: GroundDef) => clamp(((dims[1] - turret.pivot[1] - gun.pivot[1]) / gun.barrelLength) * (NEAREST_M + gun.pivot[2]), OVER_M, 1.1);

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
  get gaze(): Vector3 {
    const { look, away } = this;
    return this.astray ? direct(this.wander, Math.atan2(look.x, look.z) + away.yaw, clamp(pitchOf(look) + away.pitch, -0.9, 1.2)) : look;
  }
  private readonly wander = new Vector3();
  private readonly away = { yaw: 0, pitch: 0 };
  get astray(): boolean { return this.away.yaw !== 0 || this.away.pitch !== 0; }
  private peeking = false;
  private peeked = false;
  private readonly rays: Rays;
  private glasses: { from: 'chase' | 'sight'; look: Vector3 } | null = null;
  private spent = false;
  private held: Vector3 | null = null;
  private lead = 0;
  private stall = 0;

  constructor(look: Vector3, aim: Vector3, rays: Rays) { this.look = look; this.aim = aim; this.rays = rays; }

  reset(v: VehicleState, def: GroundDef, laid = false) {
    this.glasses = this.held = null;
    this.zeroM = this.lobM = this.lead = this.stall = 0;
    if (laid) this.sightDir(v, def, this.look); else this.look.set(0, 0, 1).applyQuaternion(v.quat);
    this.aim.copy(this.look);
    this.dist = this.wish = this.camDist = reachOf(def).usual;
    this.away.yaw = this.away.pitch = 0;
    this.peeking = this.walled = false;
  }
  stepOut() {
    this.look.copy(this.gaze);
    this.away.yaw = this.away.pitch = 0;
    this.glasses = this.held = null;
  }
  slide(steps: number, def: GroundDef) { const { near, far } = reachOf(def); this.camDist = clamp(this.camDist * 1.14 ** steps, near, far); }

  private elevation(v: VehicleState, def: GroundDef) {
    const w = v.weapons[v.activeWeapon], sh = def.weapons[v.activeWeapon]?.ammo[w?.loaded ?? 0]?.shell;
    return this.laidM > 0 && sh ? dropAngle(sh, this.laidM) : 0;
  }
  sightDir(v: VehicleState, def: GroundDef, out: Vector3) {
    return out.set(0, 0, 1).applyAxisAngle(RIGHT, this.elevation(v, def)).applyQuaternion(gunPose(v, def).quat);
  }
  private opticOf(v: Layed, def: GroundDef, out: Vector3) { const p = gunPose(v, def); return out.copy(OPTIC).applyQuaternion(p.quat).add(p.pos); }
  private hub(v: VehicleState, def: GroundDef, out: Vector3) {
    const { near, usual } = reachOf(def), k = 1 - smooth(near, usual * 0.8, this.wish), [x, , z] = def.turret.pivot, dish = dishOf(def), fore = dish ? NEAREST_M + dish.center[2] + DISH_M : 0;
    out.set((x + Math.sin(v.turretYaw) * fore) * k, (def.dims[1] + overRoof(def)) * k, (z + Math.cos(v.turretYaw) * fore) * k).applyQuaternion(v.quat).add(v.pos);
    const screw = screwOf(def);
    out.y += (screw ? screw.top + OVER_SCREW_M : def.dims[1] + OVER_M) * (1 - k);
    return out;
  }
  private eyeOf(seat: Seat, v: VehicleState, def: GroundDef, out: Vector3, dir = this.look) {
    if (seat === 'sight') return this.opticOf(v, def, out);
    if (seat === 'binocular') { out.copy(v.pos).y += def.dims[1] + 0.45; return out; }
    this.hub(v, def, out).addScaledVector(dir, -this.dist);
    this.lift(v, def, out);
    out.y = Math.max(out.y, this.rays.height(out.x, out.z, v.pos.y) + 0.7);
    return out;
  }
  private lift(v: VehicleState, def: GroundDef, out: Vector3) {
    out.sub(v.pos).applyQuaternion(q.copy(v.quat).invert());
    const [w, h, l] = def.dims, off = Math.hypot(Math.max(0, Math.abs(out.x) - w / 2), Math.max(0, Math.abs(out.z) - l / 2)), floor = (h + SKIM_M) * (1 - smooth(0.2, 1.6, off)), dish = dishOf(def), screw = screwOf(def);
    if (floor > 0) out.y = Math.max(out.y, floor);
    if (dish) {
      const { pivot } = def.turret, c = Math.cos(v.turretYaw), s = Math.sin(v.turretYaw), [a, b, d] = dish.center, aside = Math.hypot(out.x - pivot[0] - a * c - d * s, out.z - pivot[2] - d * c + a * s);
      out.y = Math.max(out.y, (pivot[1] + b + dish.size[1] / 2 + SKIM_M) * (1 - smooth(DISH_M - 0.18, DISH_M, aside)));
    }
    if (screw) out.y = Math.max(out.y, (screw.top + SKIM_M) * (1 - smooth(SCREW_M - 0.2, SCREW_M + 0.5, Math.hypot(Math.max(0, Math.abs(out.x) - screw.r), out.z - screw.z))));
    out.applyQuaternion(v.quat).add(v.pos);
  }
  focus(seat: Seat, v: VehicleState, def: GroundDef, out: Vector3, max = FAR_M, dir = this.look) {
    if (seat === 'sight') this.sightDir(v, def, line); else line.copy(dir);
    this.eyeOf(seat, v, def, out, dir);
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
      this.away.yaw = this.away.pitch = 0;
      this.peeking = this.peeked = true;
      return 'chase';
    }
    if (down || !this.peeking) return seat;
    this.peeking = false;
    this.look.copy(this.hold(v, def)).sub(gunPose(v, def).pos).normalize();
    this.settle(v, def);
    return 'sight';
  }
  turn(seat: Seat, dx: number, dy: number, zoom: number, v: VehicleState, def: GroundDef, dt: number, free = false) {
    const { look, away } = this;
    if (seat !== 'chase') away.yaw = away.pitch = 0;
    else if (free) {
      this.face('chase', v, def, goal.copy(this.hold(v, def)));
      away.yaw = wrapPi(away.yaw + dx);
      away.pitch = clamp(away.pitch + dy, -0.9 - pitchOf(look), 1.2 - pitchOf(look));
      dx = dy = 0;
    } else {
      away.yaw = Math.abs(away.yaw) < 1e-3 ? 0 : damp(away.yaw, 0, HOME, dt);
      away.pitch = Math.abs(away.pitch) < 1e-3 ? 0 : damp(away.pitch, 0, HOME, dt);
    }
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
      const { near } = reachOf(def), back = this.gaze;
      this.hub(v, def, eye);
      this.wish = damp(this.wish, this.camDist, 11, dt);
      let free = this.wish + WALL_M, hard = free;
      for (const side of FEELERS) {
        const room = this.rays.wall(eye, line.copy(back).negate().applyAxisAngle(UP, side), free);
        if (side === 0) hard = room;
        free = Math.min(free, room);
      }
      free = clamp(free - WALL_M, near, this.wish);
      this.walled = free < this.wish || (this.walled && this.dist < this.wish - 0.05);
      this.dist = this.walled ? Math.min(damp(this.dist, free, free < this.dist ? 32 : 3.5, dt), Math.max(near, hard - TOUCH_M)) : this.wish;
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
    if (free || seat === 'binocular') return this.aim.copy(this.hold(v, def)).sub(gunPose(v, def).pos).normalize();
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
    this.eyeOf(seat, v, def, pos, seat === 'chase' ? this.gaze : this.look);
    if (seat === 'sight') {
      quat.copy(gunPose(v, def).quat).multiply(HALF_TURN).multiply(q.setFromAxisAngle(RIGHT, -this.elevation(v, def)));
      return sightFov(zoom);
    }
    const dir = seat === 'chase' ? this.gaze : this.look;
    quat.setFromAxisAngle(UP, Math.atan2(-dir.x, -dir.z)).multiply(q.setFromAxisAngle(RIGHT, pitchOf(dir)));
    return seat === 'binocular' ? sightFov(GLASSES_ZOOM) : 0;
  }
}
