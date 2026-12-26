import { clamp } from '../../core/math.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { GroundView } from '../camera/groundView.ts';

const LASER_MS = 900, STEP_M = 50, MAX_M = 4000;

export class Zeroing {
  private lased: { at: number; was: number | null } | null = null;
  private readonly seat: GroundView;

  constructor(seat: GroundView) { this.seat = seat; }

  reset() { this.lased = null; }
  step(steps: 1 | -1) {
    const n = this.seat.zeroM / STEP_M;
    this.lased = null;
    this.seat.zeroM = clamp((steps > 0 ? Math.floor(n) + 1 : Math.ceil(n) - 1) * STEP_M, 0, MAX_M);
  }
  lase(v: VehicleState) { this.lased = { at: performance.now(), was: v.rangeM }; }
  take(v: VehicleState) {
    const { lased } = this;
    if (!lased || (v.rangeM === lased.was && performance.now() - lased.at < LASER_MS)) return;
    this.lased = null;
    if (v.rangeM !== null) this.seat.zeroM = clamp(v.rangeM, 0, MAX_M);
  }
}
