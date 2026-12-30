import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import type { GameSession } from '../../battle/session.ts';
import { freeRoam } from '../../battle/match/size.ts';
import type { PlayerState, WorldState } from '../../core/types/state.ts';
import type { Team } from '../../core/types/ids.ts';
import { otherSide } from '../../net/sides.ts';
import { shown } from '../../play/store.ts';
import { t } from '../../words/index.ts';
import { Icon, usePhone } from '../look/parts.tsx';
import { useTick } from '../parts.tsx';
import { pingText, pingTone } from './ping.ts';
import { ownTeam, sideOf } from './Score.tsx';

type Column = readonly [id: string, name: string, of: (p: PlayerState) => number | string];
const SMALL_ROWS = 16;

export const ranked = (w: Pick<WorldState, 'players'>, team: Team): PlayerState[] => [...w.players.values()].filter((p) => !p.choosing && p.team === team).sort((a, b) => b.score - a.score || b.kills - a.kills || a.name.localeCompare(b.name));

function Side({ session, team }: { session: GameSession; team: Team }) {
  const w = session.world, own = ownTeam(session), words = t(), wr = words.war, bloc = w.blocs?.[team], name = bloc ? words.common.blocs[bloc] : words.common.sides[team === own ? 'blue' : 'red'], online = session.mode === 'online';
  const scoreCol: Column = ['score', wr.score, (p) => Math.round(p.score)], killsCol: Column = ['kills', wr.kills, (p) => p.kills], lostCol: Column = ['lost', wr.lost, (p) => p.deaths], pingCol: Column = ['ping', wr.ping, pingText];
  const base: readonly Column[] = usePhone() ? [scoreCol, killsCol, lostCol] : [scoreCol, killsCol, ['assists', wr.assists, (p) => p.assists], ['sites', wr.sites, (p) => p.captures], lostCol];
  const columns: readonly Column[] = online ? [...base, pingCol] : base;
  return (
    <table className={`tb ${online ? 'has-ping' : ''}`}>
      <thead><tr><th scope="col"><b className={sideOf(team, own)}>{name}{!freeRoam(w) && ` ${Math.max(0, Math.ceil(w.tickets[team]))}`}</b></th>{columns.map(([id, label]) => <th key={id} scope="col">{label}</th>)}</tr></thead>
      <tbody>{ranked(w, team).map((p) => {
        const me = p.id === session.localPlayerId;
        return <tr key={p.id} className={me ? 'me' : p.bot ? 'bot' : ''}><th scope="row">{shown(p.name)}{p.bot && <Icon name="bot" />}</th>{columns.map(([id, , of]) => <td key={id} className={id === 'ping' ? pingTone(p, me) : undefined}>{of(p)}</td>)}</tr>;
      })}</tbody>
    </table>
  );
}
/** Both sides beside each other; the rows grow lower so that 32 of them still fit. */
export function Tables({ session, className = '' }: { session: GameSession; className?: string }) {
  useTick(2);
  const box = useRef<HTMLDivElement>(null), w = session.world, own = ownTeam(session), sides = freeRoam(w) ? [own] : [own, otherSide(own)], rows = Math.max(...sides.map((t) => ranked(w, t).length), 1);
  useLayoutEffect(() => { const el = box.current!, me = el.querySelector<HTMLElement>('.me'); if (me && el.scrollHeight > el.clientHeight + 2) el.scrollTop = me.offsetTop - el.clientHeight / 2; }, []);
  return <div ref={box} className={`tbs scroll ${rows > SMALL_ROWS ? 'big' : ''} ${className}`} style={{ '--n': rows } as CSSProperties}>{sides.map((t) => <Side key={t} session={session} team={t} />)}</div>;
}
