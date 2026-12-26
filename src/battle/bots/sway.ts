import { Vector3 } from 'three';
import { clamp, damp } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { Ctx } from './context.ts';

const right = new Vector3(), UP = new Vector3(0, 1, 0);

export class Sway {
  x = 0;
  y = 0;
  private gx = 0;
  private gy = 0;
  private at = 0;

  update(c: Ctx<AirDef>, calm: number) {
    const s = c.skill.airErr * (1 - 0.55 * calm);
    if (c.now >= this.at) { this.at = c.now + 0.5 + c.rng.next() * 0.7; this.gx = clamp(c.rng.gauss(), -2.2, 2.2) * s; this.gy = clamp(c.rng.gauss(), -2.2, 2.2) * s; }
    this.x = damp(this.x, this.gx, 3, c.dt);
    this.y = damp(this.y, this.gy, 3, c.dt);
  }
  bias(d: Vector3) {
    right.crossVectors(d, UP).normalize();
    d.addScaledVector(right, this.x / 1000).addScaledVector(UP, this.y / 1000).normalize();
  }
}
