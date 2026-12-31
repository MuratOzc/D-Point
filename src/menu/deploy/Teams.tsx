import { useLayoutEffect, useState, type ReactNode } from 'react';
import type { GameSession } from '../../battle/session.ts';
import { peopleOn, sideShut, sidesOpenS } from '../../battle/match/seats.ts';
import type { Bloc, Team } from '../../core/types/ids.ts';
import { BLOCS } from '../../content/blocs.ts';
import { BLOC_SIGN } from '../../play/hud/glyphs.ts';
import type { Game } from '../../play/Game.ts';
import { shown } from '../../play/store.ts';
import { t, told } from '../../words/index.ts';
import { otherSide } from '../../net/sides.ts';
import { Back, Field, Key, Man, Screen, hands, useHand, usePhone } from '../look/parts.tsx';
import { uiSound, useTick, useWait } from '../parts.tsx';
import { clockOf } from '../war/Score.tsx';
import { battleKey } from '../war/keys.ts';

const MANY = 16;
/** The same country always stands on the same hand, whichever team it is this time. */
export const leftTeam = (session: GameSession): Team => { const { blocs, era } = session.world; return blocs?.red === BLOCS[era][0] ? 'red' : 'blue'; };
export const Emblem = ({ of }: { of: Bloc | undefined }) => (of ? <svg className="sg" viewBox="0 0 24 24" aria-hidden="true"><path d={BLOC_SIGN[of]} /></svg> : null);

export function Teams({ game, session, onSide, onBack }: { game: Game; session: GameSession; onSide: (team: Team) => void; onBack: () => void }) {
  useTick(4);
  const phone = usePhone(), { hand } = useHand(), held = useWait('side'), w = session.world, me = w.players.get(session.localPlayerId)!, solo = session.mode === 'solo', joined = !me.choosing;
  const left = leftTeam(session), sides: readonly Team[] = [left, otherSide(left)], shut = sides.map((t) => sideShut(w, me, t)), free = Math.max(0, shut.findIndex((s) => !s)), [on, setOn] = useState(joined ? sides.indexOf(me.team) : free), { muster } = game;
  const many = Math.max(...sides.map((t) => [...w.players.values()].filter((p) => p.team === t).length)) > MANY, cap = phone ? (many ? 9 : 6) : many ? 32 : 12;
  useLayoutEffect(() => { muster.duel.begin(w.era, !!w.sleds); return () => muster.duel.end(); }, [muster, w.era, w.sleds]);
  const go = (i: number) => { if (held || shut[i]) { uiSound('error'); return; } onSide(sides[i]); };
  const over = (i: number) => { if (!shut[i]) { setOn(i); hands.putOn(`join${i}`); } };
  const c = t().common, d = t().deploy, head = w.phase === 'warmup' && !solo ? <><h1>{clockOf(w.clock)}</h1><p>{d.untilBattle}</p></> : joined && sidesOpenS(w, me) < Infinity ? <><h1>{clockOf(sidesOpenS(w, me))}</h1><p>{d.toChangeSides}</p></> : <h2>{solo ? d.chooseSide : d.chooseOnce}</h2>;
  return (
    <Screen name="teams" shades="t b" first={`[data-k="join${on}"]`} back={onBack} onKey={battleKey}>
      <i className={`sd sd${1 - on} ${hand === 'touch' ? '' : 'dark'}`} />
      <i className="cut" />
      <Back>{joined ? d.pause : c.leave}</Back>
      <div className="when sh">{head}</div>
      {sides.map((side, i) => {
        const all = [...w.players.values()].filter((p) => !p.choosing && p.team === side), people = peopleOn(w, side).sort((a, b) => Number(b === me) - Number(a === me)), mine = joined && me.team === side, list = people.slice(0, cap), bots = all.filter((p) => p.bot).length, more = people.length - list.length;
        const bloc = w.blocs?.[side], name = bloc ? c.blocs[bloc] : c.sides[side === 'blue' ? 'blue' : 'red'], why = shut[i] ? told(shut[i]) : null;
        return (
          <section key={side} className={`half h${i}`} onPointerEnter={() => { if (hand !== 'touch') over(i); }}>
            <Pick i={i} off={!!why} on={on === i} lr={(by) => over(by > 0 ? 1 : 0)} onGo={() => go(i)}><Emblem of={bloc} /><span>{why ?? (mine ? d.stayWith(name) : d.joinSide(name))}</span></Pick>
            {!solo && <p className={`cnt sh ${joined ? (mine ? 'us' : 'them') : ''}`}><Man />{c.ofTotal(people.length, w.places ?? all.length)}</p>}
            <div className={`nm sh ${many ? 'big' : ''}`}>{list.map((p) => <span key={p.id} className={p === me ? 'us' : ''}>{shown(p.name)}</span>)}{(more > 0 || bots > 0) && <span className="dim">{more > 0 ? d.andMore(more) : d.botsCount(bots, list.length > 0)}</span>}</div>
          </section>
        );
      })}
    </Screen>
  );
}
function Pick({ i, off, on, lr, onGo, children }: { i: number; off: boolean; on: boolean; lr: (by: 1 | -1) => void; onGo: () => void; children: ReactNode }) {
  return (
    <Field k={`join${i}`} g="side" press bare off={off} lr={lr} className="onward join" onPick={onGo}>
      <i />{children}{!off && (on ? <Key k="Enter" p="X" /> : <svg className="to" viewBox="0 0 24 24" aria-hidden="true"><path d={i ? 'M8 4l10 8-10 8z' : 'M16 4L6 12l10 8z'} /></svg>)}
    </Field>
  );
}
