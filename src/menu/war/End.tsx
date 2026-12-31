import { useEffect, useLayoutEffect, useState } from 'react';
import type { GameSession } from '../../battle/session.ts';
import type { Era, MapId } from '../../core/types/ids.ts';
import { getDef, startsForward } from '../../content/index.ts';
import type { PlayerState } from '../../core/types/state.ts';
import type { Ballot } from '../../net/protocol.ts';
import type { Game } from '../../play/Game.ts';
import { lookOf } from '../../play/store.ts';
import { verdictOf } from '../../play/verdict.ts';
import { t } from '../../words/index.ts';
import { Back, Board, Field, Icon, Screen, Sure } from '../look/parts.tsx';
import { uiSound, useStore, useTick, useWait } from '../parts.tsx';
import { holdPicture, scenicTile, tilePicture } from '../start/pictures.ts';
import { battleKey } from './keys.ts';
import { clockOf } from './Score.tsx';
import { Tables, ranked } from './Tables.tsx';

const WORD_MS = 1500, FRAME = { left: 0.2, right: 0.86, top: 0.12, bottom: 0.86 };

function useParade(game: Game, session: GameSession, on: boolean) {
  const [ride] = useState(() => { const me = session.world.players.get(session.localPlayerId); return me && { team: me.team, id: session.world.vehicles.get(me.vehicleId ?? -1)?.defId ?? me.fielded ?? null }; });
  useLayoutEffect(() => {
    if (!on || !ride?.id) return;
    const { muster } = game, def = getDef(ride.id);
    Object.assign(muster.frame, FRAME);
    muster.begin();
    muster.show({ id: def.id, look: lookOf(def), team: ride.team, point: startsForward(def) ? 0 : 'runway' });
    return () => muster.end();
  }, [game, ride, on]);
}
function Vote({ era, sleds, ballot, pick, onPick }: { era: Era; sleds?: boolean; ballot: Ballot; pick: MapId; onPick: (id: MapId) => void }) {
  const words = t();
  return <>{ballot.maps.map((id, i) => (
    <Field key={id} k={`n-${id}`} g="next" className="nx" on={id === pick} label={words.war.votesLabel(words.common.maps[id], ballot.votes[i] ?? 0)} onPick={() => onPick(id)}>
      <i className="im" style={{ backgroundImage: `url(${sleds ? scenicTile(id) : tilePicture(era, id)})` }} /><b className="sh">{words.common.maps[id]}</b>{ballot.mine === id && <u><Icon name="check" />{words.war.yourVote}</u>}
      <span className="dots">{Array.from({ length: ballot.votes[i] ?? 0 }, (_, n) => <i key={n} />)}</span>
    </Field>
  ))}</>;
}
export function End({ game }: { game: Game }) {
  const s = game.session, me = s?.world.players.get(s.localPlayerId);
  return s && me ? <Ended game={game} s={s} me={me} /> : null;
}
function Ended({ game, s, me }: { game: Game; s: GameSession; me: PlayerState }) {
  useTick(4);
  const { ballot } = useStore(), wait = useWait('vote'), w = s.world, [word, setWord] = useState(true), [picked, setPick] = useState<MapId | null>(null), [leaving, setLeaving] = useState(false);
  useParade(game, s, w.endReason !== 'nuke');
  useEffect(() => { ballot?.maps.forEach(holdPicture); }, [ballot]);
  useEffect(() => { const t = setTimeout(() => setWord(false), WORD_MS); return () => clearTimeout(t); }, []);
  const { title } = verdictOf(w, me.team), words = t(), mates = ranked(w, me.team), place = mates.findIndex((p) => p === me) + 1, pick = picked ?? ballot?.mine ?? ballot?.maps[0] ?? null, voted = ballot !== null && ballot.mine === pick;
  const skip = () => { if (word) { setWord(false); return true; } return false; };
  const vote = () => { if (skip() || !pick || voted) return; if (wait) { uiSound('error'); return; } game.vote(pick); };
  return (
    <>
      <Screen name="end" first={`[data-k="n-${pick}"]`} calm={600} board={vote} back={() => { if (!skip()) setLeaving(true); }} onKey={(code, down) => battleKey(code, down && code === 'PadMenu')} tap={skip}>
        <i className={`shade a2 ${word ? 'no' : ''}`} />
        <h1 className={`res sh ${word ? 'mid' : ''}`}>{words.war.verdict[title]}</h1>
        {!word && (
          <>
            <div className="mine sh in2"><b>{me.kills}<small>{words.war.killWord(me.kills)}</small></b><b>{words.war.ordinal(place)}<small>{words.war.ofTeam(mates.length)}</small></b></div>
            <Tables session={s} className="in2" />
            <div className="nxt in3">
              <div className="nh sh"><h2>{words.war.nextMap}</h2><h1>{clockOf(w.clock)}</h1></div>
              {ballot && pick && <Vote era={w.era} sleds={w.sleds} ballot={ballot} pick={pick} onPick={setPick} />}
            </div>
            {ballot && (voted ? <div className="voted"><Icon name="check" />{words.war.voted}</div> : <Board className="go">{wait ? words.common.againInNum(wait) : ballot.mine ? words.war.changeVote : words.war.vote}</Board>)}
            <Back>{words.common.leave}</Back>
          </>
        )}
      </Screen>
      {leaving && <Sure title={words.common.leaveBattleQ} yes={words.common.leaveBattle} onYes={() => game.leave()} onNo={() => setLeaving(false)} />}
    </>
  );
}
