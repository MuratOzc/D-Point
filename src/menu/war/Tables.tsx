import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import type { GameSession } from '../../battle/session.ts';
import { sideName } from '../../battle/match/seats.ts';
import { freeRoam } from '../../battle/match/size.ts';
import type { PlayerState, WorldState } from '../../core/types/state.ts';
import type { Team } from '../../core/types/ids.ts';
import { otherSide } from '../../net/sides.ts';
import { shown } from '../../play/store.ts';
import { Icon, usePhone } from '../look/parts.tsx';
import { useTick } from '../parts.tsx';
import { ownTeam, sideOf } from './Score.tsx';

type Column = readonly [name: string, of: (p: PlayerState) => number];
const SCORE: Column = ['Score', (p) => Math.round(p.score)], KILLS: Column = ['Kills', (p) => p.kills], LOST: Column = ['Lost', (p) => p.deaths];
const WIDE: readonly Column[] = [SCORE, KILLS, ['Assists', (p) => p.assists], ['Sites', (p) => p.captures], LOST], NARROW: readonly Column[] = [SCORE, KILLS, LOST];
const SMALL_ROWS = 16;

export const ranked = (w: Pick<WorldState, 'players'>, team: Team): PlayerState[] => [...w.players.values()].filter((p) => !p.choosing && p.team === team).sort((a, b) => b.score - a.score || b.kills - a.kills || a.name.localeCompare(b.name));

function Side({ session, team }: { session: GameSession; team: Team }) {
  const w = session.world, columns = usePhone() ? NARROW : WIDE;
  return (
    <table className="tb">
      <thead><tr><th scope="col"><b className={sideOf(team, ownTeam(session))}>{sideName(w, team, ownTeam(session))}{!freeRoam(w) && ` ${Math.max(0, Math.ceil(w.tickets[team]))}`}</b></th>{columns.map(([name]) => <th key={name} scope="col">{name}</th>)}</tr></thead>
      <tbody>{ranked(w, team).map((p) => (
        <tr key={p.id} className={p.id === session.localPlayerId ? 'me' : p.bot ? 'bot' : ''}><th scope="row">{shown(p.name)}{p.bot && <Icon name="bot" />}</th>{columns.map(([name, of]) => <td key={name}>{of(p)}</td>)}</tr>
      ))}</tbody>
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
