import type { WeaponDef } from '../../core/types/weapons.ts';

const BACK_S = 0.08, HOME_S = 0.7;

/** How far the barrel has slid back after a shot, in metres. */
export class Stroke {
  back = 0;
  private readonly length: number;
  private time = Infinity;
  private backS = BACK_S;
  private homeS = HOME_S;

  constructor(length: number) { this.length = length; }
  fire({ kind, rpm, muzzles }: WeaponDef) {
    if ((kind !== 'cannon' && kind !== 'autocannon') || this.time < this.backS + this.homeS) return;
    const cycle = rpm ? Math.min(BACK_S + HOME_S, (60 / rpm) * muzzles.length * 0.9) : BACK_S + HOME_S;
    this.backS = Math.min(BACK_S, cycle * 0.25);
    this.homeS = cycle - this.backS;
    this.time = 0;
  }
  step(dt: number) {
    this.time += dt;
    const out = Math.min(1, this.time / this.backS), home = Math.min(1, Math.max(0, this.time - this.backS) / this.homeS);
    this.back = this.length * (home > 0 ? 1 - home * home * (3 - 2 * home) : Math.sin((out * Math.PI) / 2));
  }
  reset() { this.time = Infinity; this.back = 0; }
}
