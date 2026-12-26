import { approach } from '../../core/math.ts';

const LEAD_MS = 1.5, STILL_MS = 0.2, SWAP = 6;

export class Steering {
  private backing = false;
  private way = 1;
  reset() { this.backing = false; this.way = 1; }
  turn(key: number, ahead: number, throttle: number, wheeled: boolean, rule: 'nose' | 'car', dt: number) {
    const soon = ahead + throttle * LEAD_MS;
    if (Math.abs(soon) > STILL_MS) this.backing = soon < 0;
    const want = this.backing && wheeled === (rule === 'nose') ? -1 : 1;
    this.way = key ? approach(this.way, want, SWAP * dt) : want;
    return key * this.way;
  }
}
