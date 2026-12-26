import { clamp } from '../core/math.ts';
import { NetClock } from './clock.ts';
import { STAMP_HZ } from './wire.ts';
import type { Echo } from './protocol/snapshot.ts';

export const now = () => performance.now() / 1000;

export class Timing {
  readonly clock = new NetClock();
  rtt = 0;
  /** Server time of the own poses minus `pace`. The clock may be off by half a second after the server stalled; two hulls that meet need the very dates the server gave them. */
  private lead: number | null = null;
  heard = 0;
  framed = 0;
  /** Motion must run on this and not on the wall clock, or work done before `update` makes it uneven. */
  pace = 0;

  restart(at: number) {
    this.clock.reset();
    this.clock.packet(now(), at);
    this.lead = null;
    this.heard = at;
  }
  hear(s: { time: number; echo: Echo | null }) {
    // Packets read right after a stall (map upload, hidden tab) say nothing about the network.
    if (now() - this.framed < 0.3 || !this.clock.started) this.clock.packet(now(), s.time);
    if (s.echo && now() - this.framed < 0.3) {
      const trip = ((now() * STAMP_HZ - s.echo.stamp) & 0xffffff) / STAMP_HZ - s.echo.heldMs / 1000;
      if (trip > 0 && trip < 5) {
        this.rtt = this.rtt ? this.rtt + (trip - this.rtt) * 0.1 : trip;
      }
    }
    this.heard = s.time;
    if (s.echo) this.lead = s.echo.dated - this.pace + ((this.pace * STAMP_HZ - s.echo.stamp) & 0xffffff) / STAMP_HZ;
  }
  frame(dt: number) {
    const from = this.pace;
    this.framed = now();
    this.pace += dt;
    const off = this.framed - this.pace;
    // Followed gently: a picture drawn a little late must not make the own vehicle leap.
    this.pace += Math.abs(off) > 0.25 ? off : clamp(off, -0.05 * dt, 0.05 * dt);
    this.clock.advance(this.pace);
    return this.pace - from;
  }
  get own(): number { return this.lead === null ? this.clock.server + this.rtt : this.pace + this.lead; }
}
