import { Vector3 } from 'three';
import { clamp } from '../../core/math.ts';
import type { ControlInput } from '../../core/types/input.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { AirDef, GroundDef } from '../../core/types/vehicles.ts';
import { getDef } from '../../content/index.ts';
import { neutralInput } from '../../battle/match/index.ts';
import type { Battle } from '../session/battle.ts';
import type { Station } from '../station.ts';
import { store } from '../store.ts';
import { holdCourse } from './holdCourse.ts';
import type { Input } from './Input.ts';
import { Steering } from './steering.ts';
import { touching } from './touching.ts';

const GONE_S = 20, ASLEEP_S = 60, EASE_MS = 3000, BAIL_S = 1.5;
const nose = new Vector3();

export class Commands {
  readonly control: ControlInput = neutralInput();
  throttle = 0.8;
  private readonly none = neutralInput();
  private readonly steering = new Steering();
  private easing: { until: number; aim: Vector3 } | null = null;
  private bailHold = 0;
  private laying = false;
  private readonly battle: Battle;
  private readonly station: Station;
  private readonly input: Input;

  constructor(battle: Battle, station: Station, input: Input) { this.battle = battle; this.station = station; this.input = input; }

  board(v: VehicleState, onItsWay: boolean) {
    this.steering.reset();
    this.throttle = v.throttle || 0.8;
    this.easing = onItsWay ? { until: performance.now() + EASE_MS, aim: this.station.lookDir.clone() } : null;
  }
  stepThrottle(dir: 1 | -1) {
    if (dir > 0) this.throttle = this.throttle < 0.995 ? Math.min(1, this.throttle + 0.08) : 1.1;
    else this.throttle = this.throttle > 1.005 ? 1 : Math.max(0, this.throttle - 0.08);
  }
  next(v: VehicleState | null, dt: number, filming: boolean): ControlInput {
    return !v ? this.none : store.get().escOpen || filming ? this.handsOff(v, filming) : this.build(v, dt);
  }

  private coast(limitS: number) { return this.station.cruise.throttle(performance.now() - this.input.touched, limitS); }
  private handsOff(v: VehicleState, filming: boolean) {
    const c = this.control, def = getDef(v.defId);
    this.bailHold = 0;
    if (def.kind === 'air') { holdCourse(v, def, this.battle.session!.map, this.throttle, c); return c; }
    c.fire = c.fireSecondary = false;
    c.throttle = filming ? 0 : this.coast(GONE_S);
    c.steer = 0;
    c.aim.copy(this.station.aimDir);
    return c;
  }
  build(v: VehicleState, dt: number): ControlInput {
    const { input: i, control: c, station } = this, def = getDef(v.defId);
    const click = i.on('fire');
    this.laying = click && (this.laying || station.view === 'binocular');
    c.fire = click && !this.laying;
    c.fireSecondary = i.on(def.kind === 'ground' ? 'mg' : 'drop');
    c.freeLook = i.on('freeLook') && !station.scoped;
    this.bailHold = i.on('bail') ? this.bailHold + dt : 0;
    if (this.bailHold > BAIL_S) { this.bailHold = 0; this.battle.session!.act({ type: 'bail' }); }
    if (def.kind === 'ground') this.drive(v, def, dt);
    else if (def.rotor) {
      station.rotor.read(i, station.aimDir, v.grounded, c);
      if (c.yaw) station.pilot.swing(station.aimDir, v);
    } else this.fly(v, def, dt);
    return c;
  }
  private drive(v: VehicleState, def: GroundDef, dt: number) {
    const { input: i, control: c, station } = this;
    if (v.repair.kind === 'repair') {
      c.throttle = 0;
      c.steer = 0;
      c.brake = true;
    } else {
      c.throttle = i.axis('forward', 'back') || this.coast(i.grip.locked || i.grip.resting || touching.on || this.battle.autoplay ? ASLEEP_S : GONE_S);
      c.steer = this.steering.turn(i.axis('left', 'right'), nose.set(0, 0, 1).applyQuaternion(v.quat).dot(v.vel), c.throttle, def.wheeled === true || def.skis === true, store.get().settings.reverse, dt);
      c.brake = false;
    }
    c.pitch = c.roll = c.yaw = 0;
    if (this.laying && station.view === 'binocular') station.seat.layOn(v, def);
    if (station.sitting) c.aim.copy(station.seat.command(station.sitting, c.freeLook, v, def));
    c.zeroM = station.seat.laidM;
  }
  private fly(v: VehicleState, def: AirDef, dt: number) {
    const { input: i, control: c, station } = this, { pilot, aimDir } = station, { map } = this.battle.session!;
    // Wheel notches step throttle in Presses, so ignore their brief held pulse here.
    const thrust = i.axis('powerUp', 'powerDown', true);
    this.throttle = clamp(this.throttle + thrust * 0.55 * dt, 0, 1.1);
    if (this.throttle > 1 && thrust <= 0 && this.throttle < 1.04) this.throttle = 1;
    c.throttle = this.throttle;
    c.steer = 0;
    c.brake = i.on('powerDown') && this.throttle <= 0.01;
    c.pitch = i.axis('noseUp', 'noseDown');
    c.roll = i.axis('rollRight', 'rollLeft');
    c.yaw = i.axis('rudderRight', 'rudderLeft');
    if (this.easing && (performance.now() > this.easing.until || c.pitch || c.roll || c.yaw || c.fire || c.fireSecondary || this.easing.aim.angleTo(aimDir) > 0.05)) this.easing = null;
    if (this.easing) { holdCourse(v, def, map, this.throttle, c); return; }
    if (station.view === 'bombcam') { station.bombcam.fly(v, def, map, this.throttle, c); return; }
    if (station.view === 'bombsight') {
      station.bombsight.fly(v, def, map, this.throttle, c);
      c.fireSecondary = i.on('drop') || i.on('fire');
      return;
    }
    pilot.depart(aimDir, v, def, v.pos.y - map.height(v.pos.x, v.pos.z));
    if (c.pitch || c.yaw) pilot.ride(aimDir, v, c.pitch !== 0, dt);
    pilot.command(v, def, aimDir, c.aim);
    station.guns.lay(v, aimDir, c.aim);
  }
}
