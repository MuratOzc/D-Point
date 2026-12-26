import { clamp } from '../core/math.ts';
import { STAMP_HZ } from './wire.ts';

const WINDOW_S = 3, SENDER_WINDOW_S = 10, BASE_DELAY = 0.1, MAX_DELAY = 0.35, LATEST_S = 0.3;

export class NetClock {
  server = 0;
  render = 0;
  delay = BASE_DELAY;
  private samples: { at: number; offset: number }[] = [];
  private offset = 0;
  started = false;
  private local = 0;
  private frame = 0.016;

  reset() { this.samples = []; this.started = false; }
  packet(at: number, time: number) {
    const offset = time - at;
    this.samples.push({ at, offset });
    while (this.samples[0].at < at - WINDOW_S) this.samples.shift();
    if (!this.started) { this.started = true; this.offset = offset; this.local = at; this.server = time; this.render = time - this.delay; }
  }
  latest() {
    let best = -Infinity;
    for (const s of this.samples) if (s.at > this.local - LATEST_S && s.offset > best) best = s.offset;
    return best > -Infinity ? this.local + best : this.server;
  }
  advance(now: number) {
    if (!this.started) return;
    const dt = clamp(now - this.local, 0, 0.25), jump = now - this.local > 0.25;
    this.local = now;
    if (!jump) this.frame += (dt - this.frame) * 0.05;
    let best = -Infinity;
    for (const s of this.samples) if (s.offset > best) best = s.offset;
    if (best > -Infinity) {
      const err = best - this.offset;
      this.offset += Math.abs(err) > 0.4 || jump ? err : clamp(err, -0.06 * dt, 0.06 * dt);
      const late = this.samples.map((s) => best - s.offset).sort((a, b) => a - b), p95 = late[Math.floor(late.length * 0.95)] ?? 0;
      // Messages wait for the running frame to finish; that part of the lateness is never visible.
      const want = clamp(0.055 + Math.max(0, p95 - this.frame) * 1.15, BASE_DELAY, MAX_DELAY);
      this.delay += clamp(want - this.delay, -Math.max(0.02, (this.delay - want) * 0.25) * dt, 0.12 * dt);
    }
    const server = now + this.offset, render = server - this.delay;
    this.server = jump || server > this.server || this.server - server > 1 ? server : this.server;
    this.render = jump || render > this.render || this.render - render > 1 ? render : this.render;
  }
}

/** Judging a pose by its arrival instead would turn uplink jitter into jumps on every other screen. */
export class SenderClock {
  private samples: { at: number; offset: number }[] = [];
  private stamp = 0;
  private sent = 0;
  private offset = 0;

  time(stamp: number, at: number, begun = at) {
    const last = this.samples[this.samples.length - 1], dt = last ? at - last.at : 0;
    if (!last || dt > 2) { this.samples = []; this.sent = 0; this.offset = begun; }
    else this.sent += ((stamp - this.stamp) & 0xffffff) / STAMP_HZ;
    this.stamp = stamp;
    this.samples.push({ at, offset: at - this.sent });
    while (this.samples[0].at < at - SENDER_WINDOW_S) this.samples.shift();
    // Below zero the server has lost time. Mended slowly, such losses add up until the vehicle jumps.
    const err = Math.min(...this.samples.map((s) => s.offset)) - this.offset, rate = err < 0 || at - this.samples[0].at < 1.5 ? 0.1 : 0.01;
    this.offset += Math.abs(err) > 0.25 ? err : clamp(err, -rate * dt, rate * dt);
    return clamp(this.sent + this.offset, at - 0.25, at + 0.05);
  }
}
