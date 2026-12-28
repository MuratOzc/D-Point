import type { MapId, Team, VehicleId } from '../../src/core/types/ids.ts';
import type { MatchPhase, WorldState } from '../../src/core/types/state.ts';
import type { Duel } from './lines.ts';

export interface NoteMan { seat: string; cid: number | null; name: string; team: Team; driving: VehicleId | null; used: Partial<Record<VehicleId, number>>; score: number; kills: number; deaths: number; assists: number; captures: number; }
export interface BattleNote { match: number; from: number; map: MapId; secs: number; phase: MatchPhase; winner: Team | null; end: WorldState['endReason']; bots: number; men: NoteMan[]; duels: Duel[]; }

export class BattleLog {
  private match = -1;
  private from = 0;
  private secs = 0;
  private readonly men = new Map<string, NoteMan>();

  note(match: number, w: WorldState, seats: Iterable<{ id: string; cid: number | null }>, duels: Duel[] = []): BattleNote {
    if (match !== this.match) { this.match = match; this.from = Date.now(); this.secs = w.time; this.men.clear(); }
    const dt = w.phase === 'ended' ? 0 : w.time - this.secs;
    this.secs += dt;
    for (const m of this.men.values()) m.driving = null;
    for (const s of seats) {
      const p = w.players.get(s.id), v = p?.vehicleId == null ? undefined : w.vehicles.get(p.vehicleId);
      if (!p) continue;
      const m = this.men.get(s.id), used = m?.used ?? {}, driving = v?.alive ? v.defId : null;
      if (driving) used[driving] = (used[driving] ?? 0) + dt;
      this.men.set(s.id, { seat: s.id, cid: s.cid ?? m?.cid ?? null, name: p.name, team: p.team, driving, used, score: p.score, kills: p.kills, deaths: p.deaths, assists: p.assists, captures: p.captures });
    }
    let bots = 0;
    for (const p of w.players.values()) if (p.bot) bots++;
    return { match, from: this.from, map: w.mapId, secs: this.secs, phase: w.phase, winner: w.winner, end: w.endReason, bots, men: [...this.men.values()], duels };
  }
}
