import type { Vector3 } from 'three';
import type { ControlInput } from '../../core/types/input.ts';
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
