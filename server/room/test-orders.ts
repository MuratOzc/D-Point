import { getDef } from '../../src/content/index.ts';
import type { MatchSim } from '../../src/battle/match/index.ts';
import type { TestOrder } from '../roomTypes.ts';
import type { Agenda } from './agenda.ts';

export function obey(o: TestOrder, sim: MatchSim, agenda: Agenda, teleport: (playerId: string, x: number, z: number, yaw: number) => void) {
  const w = sim.world, p = [...w.players.values()].find((x) => x.name === o.player);
  if (o.tickets) Object.assign(w.tickets, o.tickets);
  if (o.clock !== undefined) w.clock = o.clock;
  if (!p) return;
  if (o.sp !== undefined) p.sp = o.sp;
  if (o.kills !== undefined) p.kills = o.kills;
  if (o.into) {
    if (p.vehicleId !== null) sim.destroy(p.vehicleId, 'crew');
    Object.assign(p, { sp: 5000, respawnAt: 0 });
    sim.spawn(p.id, o.into, { point: getDef(o.into).kind === 'air' ? 'air' : 1 });
  }
  const v = p.vehicleId === null ? undefined : w.vehicles.get(p.vehicleId);
  if (!o.at || !v) return;
  teleport(p.id, ...o.at);
  v.invulnerableUntil = 0;
  agenda.players = agenda.stats = true;
}
