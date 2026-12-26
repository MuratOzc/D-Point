import type { GameSession } from '../../battle/session.ts';
import type { Team } from '../../core/types/ids.ts';
import type { Game } from '../../play/Game.ts';
import { TEAMS, sideFull } from '../../net/sides.ts';
import { shown } from '../../play/store.ts';
import { Country } from '../start/Countries.tsx';
import { SIDES_LOCKED, sidesOpenS } from '../../battle/match/seats.ts';
import { TEAM_NAME, uiSound, useStore, useTick, useWait } from '../parts.tsx';

const SHOWN = 4;
export function Sides({ game, session }: { game: Game; session: GameSession }) {
  useTick(2);
  const wait = useWait('side'), { lobby } = useStore(), all = [...session.world.players.values()], me = session.world.players.get(session.localPlayerId);
  if (!lobby || !me) return null;
  const people = (t: Team) => all.filter((p) => !p.bot && p.team === t), others = { blue: people('blue').filter((p) => p !== me).length, red: people('red').filter((p) => p !== me).length };
  const w = session.world, open = sidesOpenS(w, me) > 0, left = Math.ceil(sidesOpenS(w, { fought: true })), clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  const rule = left > 0 ? `You can change sides for another ${clock}` : open ? 'Choose before you take your first vehicle. After that your side is locked' : SIDES_LOCKED;
  const choose = (side: Team | 'auto') => { uiSound('tab'); game.chooseTeam(side); };
  return (
    <section className="plate sides" aria-label="Sides">
      <div>{TEAMS.map((t) => {
        const mine = t === me.team, why = mine ? null : !open ? 'Locked' : wait ? `Too many changes. Again in ${wait} s` : sideFull(lobby, others, t), list = people(t), bots = all.filter((p) => p.bot && p.team === t).length, more = list.length - SHOWN;
        return (
          <section key={t} className={t}>
            <button type="button" aria-pressed={mine} disabled={mine || !!why} onMouseEnter={() => uiSound('hover')} onClick={() => choose(t)}><b>{TEAM_NAME[t]}</b><Country bloc={w.blocs?.[t]} /><span>{mine ? 'Your side' : why ?? 'Fight here'}</span></button>
            <ul>
              {list.slice(0, more > 0 ? SHOWN - 1 : SHOWN).map((p) => <li key={p.id} className={p === me ? 'self' : ''}>{shown(p.name)}</li>)}
              {more > 0 && <li className="rest">and {more + 1} more</li>}
              {bots > 0 && <li className="rest">{list.length ? 'and ' : ''}{bots === 1 ? '1 bot' : `${bots} bots`}</li>}
            </ul>
          </section>
        );
      })}</div>
      {open && <button type="button" className="either" disabled={wait > 0} onClick={() => choose('auto')}>Either side, wherever I am needed</button>}
      {left < Infinity && <p className={`note rule ${left > 0 ? '' : 'shut'}`}>{rule}</p>}
      {open && me.deaths > 0 && <p className="note">Changing sides takes ten seconds. You keep your points.</p>}
    </section>
  );
}
