import { clamp } from '../../core/math.ts';
import type { HudFrame } from '../hud/frame.ts';

const THROTTLE = [-1, 0, 0.25, 0.5, 0.75, 1] as const;

export class Cruise {
  gear: NonNullable<HudFrame['cruise']> = 0;

  stop() { this.gear = 0; }
  shift(by: 1 | -1) { this.gear = clamp(this.gear + by, -1, 4) as typeof this.gear; }
  match(share: number) { this.gear = share < 0.08 ? 0 : (clamp(Math.round(share * 4), 1, 4) as typeof this.gear); }
  throttle(untouchedMs: number, limitS: number): number {
    if (untouchedMs > limitS * 1000) this.gear = 0;
    return THROTTLE[this.gear + 1];
  }
}
