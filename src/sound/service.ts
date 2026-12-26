import type { SoundName } from '../content/sounds/names.ts';
import { inside, vary, type Stage } from './stage.ts';

const KEY = -30, IDLE_S = 0.6;
const JOBS = [
  { part: 'repair', name: 'svc_repair', lufs: -33, gap: [0.9, 2.4], pan: -0.45 },
  { part: 'rearm', name: 'svc_arm', lufs: -32, gap: [2.6, 4.6], pan: 0.4 },
] as const satisfies readonly { part: string; name: SoundName; lufs: number; gap: readonly [number, number]; pan: number }[];

export class Service {
  private readonly was = { repair: 1, rearm: 1, fuel: 1 };
  private readonly moved = { repair: -9, rearm: -9, fuel: -9 };
  private readonly due = [0, 0];
  private busy = false;

  update(s: Stage) {
    const v = s.own, now = v?.service;
    if (!v || !now) { this.busy = false; this.forget(); return; }
    for (const k of ['repair', 'rearm', 'fuel'] as const) {
      if (now[k] > this.was[k]) this.moved[k] = s.now;
      this.was[k] = now[k];
    }
    if (now.left <= 0) {
      if (this.busy) s.voices.play({ name: 'svc_done', lufs: -27, bus: 'crew', prio: 12 });
      this.busy = false;
      return;
    }
    this.busy = true;
    const muffled = inside(s), lp = muffled ? 2600 : 12000;
    JOBS.forEach((j, i) => {
      if (s.now - this.moved[j.part] > IDLE_S || s.now < this.due[i]) return;
      this.due[i] = s.now + j.gap[0] + (j.gap[1] - j.gap[0]) * Math.random();
      s.voices.play({ name: j.name, lufs: j.lufs, bus: 'crew', rate: vary(0.06), pan: j.pan * (0.5 + Math.random()), lp, prio: 4 });
    });
    if (now.fuel < 1 && s.now - this.moved.fuel < IDLE_S) s.loops.want(KEY, 'svc_fuel', 'crew', -39, 1, muffled ? 1800 : 7000, 0.3);
  }
  private forget() { this.was.repair = this.was.rearm = this.was.fuel = 1; }
  reset() {
    this.busy = false;
    this.forget();
    this.due.fill(0);
    Object.assign(this.moved, { repair: -9, rearm: -9, fuel: -9 });
  }
}
