import type { VehicleState } from '../../src/core/types/state.ts';
import { sameSteps, type Steps } from '../../src/net/poses.ts';
import { getDef } from '../../src/content/index.ts';
import { SNAP_HZ, encodeSnapshot, encodeVehicle, stepsOf, type TimedFx } from '../../src/net/protocol.ts';
import { TICK, type MatchSim } from '../../src/battle/match/index.ts';
import { eyeOf, vehicleOf, type Seat, type Seats } from './seat.ts';
import type { Post } from './post.ts';
import type { Sightings } from './sightings.ts';

const SNAP_TICKS = Math.round(1 / TICK / SNAP_HZ), REFRESH_TICKS = 60;
const FX_BACKLOG = 600;

export function sendSnapshots(sim: MatchSim, seats: Seats, sight: Sightings, post: Post, tick: number) {
  const w = sim.world, steps = new Map<number, Steps>(), encoded = new Map<Steps, Map<Steps | null, Uint8Array>>();
  for (const s of seats.values()) {
    if (!s.ready || s.cid === null) continue;
    if (s.busy) { if (s.fx.length > FX_BACKLOG) s.fx.splice(0, s.fx.length - FX_BACKLOG); continue; }
    const me = vehicleOf(w, s), eye = eyeOf(w, s), out: Uint8Array[] = [];
    for (const v of w.vehicles.values()) {
      const slot = sight.slotOf(v.id);
      if (slot === undefined || !s.known.has(v.id) || (v === me && v.alive)) continue;
      const last = s.sent.get(slot), age = last ? tick - last.tick : Infinity;
      if (age < interval(s, eye, v)) continue;
      let now = steps.get(v.id);
      if (!now) { steps.set(v.id, (now = stepsOf(v, getDef(v.defId).kind === 'air', w.time, sim.poseAge(v.id)))); encoded.set(now, new Map()); }
      if (last && age < REFRESH_TICKS && sameSteps(last.steps, now)) continue;
      const base = last?.steps ?? null, made = encoded.get(now)!;
      let b = made.get(base);
      if (!b) made.set(base, (b = encodeVehicle(slot, w.time, now, base)));
      s.sent.set(slot, { tick: tick, steps: now });
      out.push(b);
    }
    const fx: TimedFx[] = s.fx.map((f) => ({ ago: Math.min(255, tick - f.tick), bytes: f.bytes }));
    s.fx = [];
    post.send([s.cid], encodeSnapshot(w.time, out, fx, s.echo && { ...s.echo, heldMs: performance.now() - s.echo.at }));
    s.echo = null;
  }
}

function interval(s: Seat, me: VehicleState | undefined, v: VehicleState) {
  if (!me) return SNAP_TICKS * 2;
  const dx = v.pos.x - me.pos.x, dy = v.pos.y - me.pos.y, dz = v.pos.z - me.pos.z, d = Math.hypot(dx, dy, dz);
  if (d < 900 || dx * s.aim.x + dy * s.aim.y + dz * s.aim.z > d * 0.985) return SNAP_TICKS;
  return d < 2200 ? SNAP_TICKS * 2 : d < 5000 ? SNAP_TICKS * 3 : SNAP_TICKS * 4;
}
