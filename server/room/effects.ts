import type { SimEvent } from '../../src/core/types/events.ts';
import { SNAP_HZ, encodeFx, type ShellTable, type FxRecord } from '../../src/net/protocol.ts';
import { TICK, type MatchSim } from '../../src/battle/match/index.ts';
import type { Agenda } from './agenda.ts';
import { vehicleOf, type Fx, type Seat, type Seats } from './seat.ts';

const SNAP_TICKS = Math.round(1 / TICK / SNAP_HZ);

export class Effects {
  private readonly live = new Map<number, { guided: boolean; owner: number }>();
  private readonly sim: MatchSim;
  private readonly seats: Seats;
  private readonly table: ShellTable;
  private readonly agenda: Agenda;
  constructor(sim: MatchSim, seats: Seats, table: ShellTable, agenda: Agenda) {
    this.sim = sim;
    this.seats = seats;
    this.table = table;
    this.agenda = agenda;
  }

  shells(events: SimEvent[]) {
    const w = this.sim.world, shots = events.filter((e) => e.t === 'shot');
    for (const b of w.shells.values()) {
      if (this.live.has(b.id)) continue;
      const guided = b.def.type === 'NUKE' || (b.def.guidance !== undefined && b.def.guidance.kind !== 'none');
      this.live.set(b.id, { guided, owner: b.ownerId });
      const i = shots.findIndex((e) => e.vehicleId === b.ownerId && e.shell.id === b.def.id), shot = i < 0 ? null : shots.splice(i, 1)[0];
      this.queue({ k: 'shell', id: b.id, def: b.def, ownerId: b.ownerId, team: b.team, weapon: shot?.weapon ?? null, pos: b.pos, vel: b.vel, age: b.age }, b.ownerId, b.pos, b.def.caliberMm < 24);
    }
    for (const e of shots) this.queue({ k: 'shot', ownerId: e.vehicleId, weapon: e.weapon, def: e.shell, pos: e.pos, dir: e.dir }, e.vehicleId, { x: e.pos[0], z: e.pos[2] }, e.shell.caliberMm < 24);
    for (const [id, l] of this.live) {
      const b = w.shells.get(id);
      if (!b) { this.live.delete(id); this.queue({ k: 'gone', id }, l.owner, { x: 0, z: 0 }, false); }
      else if (l.guided && this.agenda.tick % SNAP_TICKS === 0) this.queue({ k: 'guide', id, pos: b.pos, vel: b.vel, targetId: b.targetId ?? 0 }, l.owner, b.pos, false);
    }
  }
  event(e: SimEvent) {
    if (e.t === 'impact' || e.t === 'armorHit' || e.t === 'explosion' || e.t === 'flare') this.queue({ k: 'event', e }, -1, { x: e.pos[0], z: e.pos[2] }, e.t === 'impact' && e.shell.caliberMm < 24);
  }
  private queue(r: FxRecord, owner: number, p: { x: number; z: number }, small: boolean) {
    const f: Fx = { tick: this.agenda.tick, bytes: encodeFx(r, this.table), owner, x: p.x, z: p.z, small };
    for (const s of this.seats.values()) if (s.ready && this.wants(s, f)) s.fx.push(f);
  }
  private wants(s: Seat, f: Fx) {
    const v = vehicleOf(this.sim.world, s);
    if (!f.small || !v || f.owner === v.id) return true;
    const d = Math.hypot(f.x - v.pos.x, f.z - v.pos.z);
    return d < 2500 || (d < 6000 && (this.agenda.tick + f.bytes[1]) % 3 === 0);
  }
}
