import type { GameSession } from '../../battle/session.ts';
import { freeRoam } from '../../battle/match/size.ts';
import type { ZoneState } from '../../core/types/state.ts';
import type { Team } from '../../core/types/ids.ts';
import { otherSide } from '../../net/sides.ts';
import { t } from '../../words/index.ts';
import { useTick } from '../parts.tsx';

export const clockOf = (s: number): string => { const t = Math.max(0, Math.ceil(s)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
export const ownTeam = (s: GameSession): Team => s.world.players.get(s.localPlayerId)?.team ?? 'blue';
export const sideOf = (team: Team | null, own: Team): 'us' | 'them' | '' => (team === null ? '' : team === own ? 'us' : 'them');

export function SitePin({ site, own }: { site: ZoneState; own: Team }) {
  const side = sideOf(site.owner, own), held = Math.abs(site.control), taker = sideOf(site.control > 0 ? 'blue' : 'red', own);
  return <span className={`pin ${side}`}>{!side && held > 0.02 && <i className={taker} style={{ height: `${held * 100}%` }} />}<em>{site.id}</em></span>;
}
export function Score({ session }: { session: GameSession }) {
  useTick(4);
  const w = session.world, own = ownTeam(session), points = (t: Team) => Math.max(0, Math.ceil(w.tickets[t]));
  if (freeRoam(w)) return null;
  return (
    <div className="score sh">
      <b className="us">{points(own)}</b>
      {w.zones.map((z) => <SitePin key={z.id} site={z} own={own} />)}
      <b className="them">{points(otherSide(own))}</b>
      <span>{w.phase === 'ended' ? t().common.battleOver : w.phase === 'warmup' ? t().common.startsIn(clockOf(w.clock)) : clockOf(w.clock)}</span>
    </div>
  );
}
