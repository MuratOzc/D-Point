import './online.css';
import { useEffect, useState } from 'react';
import type { Era } from '../../core/types/ids.ts';
import type { BattleSize, LobbyInfo } from '../../core/types/lobby.ts';
import { SIZES } from '../../battle/match/size.ts';
import { isFull, leftS, quickest } from '../../net/battles.ts';
import type { Game } from '../../play/Game.ts';
import { store } from '../../play/store.ts';
import { mapInfo } from '../../world/maps/list.ts';
import { Board, Field, Man, Picture, Screen, Top, usePhone } from '../look/parts.tsx';
import { useStore, useTick, useWait } from '../parts.tsx';
import { ERA_NAME } from '../words.ts';
import { battlePicture, holdPicture, tilePicture } from './pictures.ts';

const ERAS: readonly Era[] = ['ww2', 'modern'], LIST_MS = 3000;
const versus = (n: BattleSize) => `${n} v ${n}`;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const when = (b: LobbyInfo) => (b.asleep ? 'Starts when you join' : b.phase === 'battle' ? `${clock(leftS(b))} left` : b.phase === 'warmup' ? `Starts in ${clock(leftS(b))}` : `Next map in ${clock(leftS(b))}`);
const Crowd = ({ of }: { of: LobbyInfo }) => <span className="crowd"><Man />{isFull(of) ? 'Full' : `${of.players}/${of.max}`}</span>;

function Tile({ b, on, onPick }: { b: LobbyInfo; on: boolean; onPick: () => void }) {
  return (
    <Field k={b.id} g="battle" className="tile" on={on} off={isFull(b)} onPick={onPick} style={{ gridArea: `${b.era}-${b.size}` }}>
      <span className="im" style={{ backgroundImage: `url(${tilePicture(b.era, b.playing)})` }} />
      <span className="sz sh">{versus(b.size!)}</span>
      <b className="sh">{mapInfo(b.playing).name}</b>
      <span className="ln sh"><Crowd of={b} /><span>{when(b)}</span></span>
    </Field>
  );
}
export function Online({ game }: { game: Game }) {
  useTick(1);
  const s = useStore(), ph = usePhone(), wait = useWait('join'), rename = useWait('name'), [picked, setPicked] = useState<string | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => { const t = setInterval(() => game.lobby.refresh(), LIST_MS); return () => clearInterval(t); }, [game]);
  useEffect(() => { for (const b of s.lobbies) if (b.official && b.map) holdPicture(b.map); }, [s.lobbies]);
  const live = s.netStatus === 'online', list = live ? s.lobbies.filter((b) => b.official && b.size && SIZES.includes(b.size)) : [], best = quickest(list), own = list.find((b) => b.id === picked && !isFull(b)), at = own ?? best;
  const join = () => { if (!at || busy || wait) return; setBusy(true); void game.joinLobby(at.id).finally(() => setBusy(false)); };
  const back = () => { game.lobby.disconnect(); store.set({ screen: 'menu' }); };
  const why = game.lobby.lastError, stale = !!why?.includes('Reload'), gone = s.netStatus === 'lost' || s.netStatus === 'offline';
  const retry = () => { if (stale) location.reload(); else game.goOnline(); };
  return (
    <>
      <Picture src={battlePicture(at?.era ?? 'ww2', at?.playing ?? 'valley')} pos="30% 50%" />
      <Screen name="online" shades="a t b" board={gone ? retry : join} back={back} first="[data-board]">
        <Top title="Play online" />
        {list.length > 0 && <div className="battles">
          {ERAS.map((e) => <span key={e} className="era sh" style={{ gridArea: `${e}-name` }}>{ERA_NAME[e]}</span>)}
          <span className="small sh">6 v 6: no aircraft</span>
          {list.map((b) => <Tile key={b.id} b={b} on={b.id === at?.id} onPick={() => setPicked(b.id)} />)}
        </div>}
        {!list.length && <p className="net sh" role="status">{gone ? (why ?? 'The server did not answer. Check your connection.') : live ? 'No battle is running right now.' : 'Contacting the server'}</p>}
        {at && <div className="info sh"><h1>{mapInfo(at.playing).name}</h1><p>{ERA_NAME[at.era]}, {versus(at.size!)}<Crowd of={at} />{!ph && when(at)}</p></div>}
        {at && !ph && <p className="fill sh">{rename ? `Others see your new name in ${rename} s` : 'Bots fill the empty places.'}</p>}
        <Board className="join" off={gone ? false : !at || busy || wait > 0}>{gone ? (stale ? 'Reload' : 'Try again') : wait ? `Again in ${wait} s` : busy ? 'Joining' : at && own && own !== best ? 'Join' : 'Quick join'}</Board>
      </Screen>
    </>
  );
}
