import { Vector3 } from 'three';
import type { ControlInput } from '../../core/types/input.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { Input } from './Input.ts';

export class RotorHands {
  hover = false;
  reset() { this.hover = false; }

  read(i: Pick<Input, 'axis'>, aim: Vector3, grounded: boolean, out: ControlInput) {
    if (grounded) this.hover = false;
    out.throttle = 0.5 + 0.5 * i.axis('powerUp', 'powerDown');
    out.pitch = i.axis('noseDown', 'noseUp');
    out.roll = i.axis('rollRight', 'rollLeft');
    out.yaw = i.axis('rudderRight', 'rudderLeft');
    out.brake = this.hover;
    out.steer = 0;
    out.aim.copy(aim);
  }
}
const nose = new Vector3();
export function holdStill(v: VehicleState, out: ControlInput): void {
  out.pitch = out.roll = out.yaw = out.steer = 0;
  out.fire = out.fireSecondary = out.freeLook = false;
  out.throttle = 0.5;
  out.brake = true;
  out.aim.copy(nose.set(0, 0, 1).applyQuaternion(v.quat).setY(0).normalize());
}
