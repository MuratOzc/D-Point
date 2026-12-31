import './online.css';
import { useEffect, useState } from 'react';
import { asset } from '../../core/files.ts';
import type { Era } from '../../core/types/ids.ts';
import type { BattleSize, LobbyInfo } from '../../core/types/lobby.ts';
import { SIZES } from '../../battle/match/size.ts';
import { isFull, leftS, quickest } from '../../net/battles.ts';
import type { Game } from '../../play/Game.ts';
import { store } from '../../play/store.ts';
import { t, told } from '../../words/index.ts';
import { Board, Field, Man, Picture, Screen, Top, usePhone } from '../look/parts.tsx';
import { useStore, useTick, useWait } from '../parts.tsx';
import { battlePicture, holdPicture, scenicPicture, scenicTile, tilePicture } from './pictures.ts';

const ERAS: readonly Era[] = ['ww2', 'modern'], LIST_MS = 3000;
const versus = (n: BattleSize) => `${n} v ${n}`;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const when = (b: LobbyInfo) => {
  const o = t().start.online;
  return b.asleep ? o.startsWhenJoin : b.phase === 'battle' ? o.timeLeft(clock(leftS(b))) : b.phase === 'warmup' ? t().common.startsIn(clock(leftS(b))) : o.nextMapIn(clock(leftS(b)));
};
const Crowd = ({ of }: { of: LobbyInfo }) => <span className="crowd"><Man />{isFull(of) ? t().start.online.full : `${of.players}/${of.max}`}</span>;

function Tile({ b, on, onPick }: { b: LobbyInfo; on: boolean; onPick: () => void }) {
  return (
    <Field k={b.id} g="battle" className="tile" on={on} off={isFull(b)} onPick={onPick} style={{ gridArea: `${b.era}-${b.size}` }}>
      <span className="im" style={{ backgroundImage: `url(${tilePicture(b.era, b.playing)})` }} />
      <span className="sz sh">{versus(b.size!)}</span>
      <b className="sh">{t().common.maps[b.playing]}</b>
      <span className="ln sh"><Crowd of={b} /><span>{when(b)}</span></span>
    </Field>
  );
}
function EventTile({ b, on, onPick }: { b: LobbyInfo; on: boolean; onPick: () => void }) {
  const c = t().common, o = t().start.online;
  return (
    <Field k={b.id} g="battle" className="tile ev" on={on} off={isFull(b)} onPick={onPick} style={{ gridArea: 'event' }}>
      <span className="im" style={{ backgroundImage: `url(${scenicTile(b.playing)})` }} />
      <span className="sleds" aria-hidden="true">
        <img className="s1" src={asset('cards/nkl42.webp')} alt="" />
        <img className="s2" src={asset('cards/nkl26.webp')} alt="" />
      </span>
      <span className="tag sh">{o.event}</span>
      <span className="sz sh">{versus(b.size!)}</span>
      <b className="sh">{t().start.solo.sledsOnly}</b>
      <span className="ln sh"><span className="who"><span className="place">{c.maps[b.playing]}</span><Crowd of={b} /></span><span>{when(b)}</span></span>
    </Field>
  );
}
export function Online({ game }: { game: Game }) {
  useTick(1);
  const c = t().common, o = t().start.online, s = useStore(), ph = usePhone(), wait = useWait('join'), rename = useWait('name'), [picked, setPicked] = useState<string | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => { const timer = setInterval(() => game.lobby.refresh(), LIST_MS); return () => clearInterval(timer); }, [game]);
  useEffect(() => { for (const b of s.lobbies) if (b.official) holdPicture(b.playing); }, [s.lobbies]);
  const live = s.netStatus === 'online', list = live ? s.lobbies.filter((b) => b.official && b.size && SIZES.includes(b.size)) : [], event = list.find((b) => b.sleds) ?? null, usual = list.filter((b) => !b.sleds), best = quickest(list), own = list.find((b) => b.id === picked && !isFull(b)), at = own ?? best ?? list.find((b) => !isFull(b)) ?? null;
  const join = () => { if (!at || busy || wait) return; setBusy(true); void game.joinLobby(at.id).finally(() => setBusy(false)); };
  const back = () => { game.lobby.disconnect(); store.set({ screen: 'menu' }); };
  const why = game.lobby.lastError, stale = !!why?.includes('Reload'), gone = s.netStatus === 'lost' || s.netStatus === 'offline';
  const retry = () => { if (stale) location.reload(); else game.goOnline(); };
  return (
    <>
      <Picture src={at?.sleds ? scenicPicture(at.playing) : battlePicture(at?.era ?? 'ww2', at?.playing ?? 'valley')} pos={at?.sleds ? '50% 50%' : '30% 50%'} />
      <Screen name="online" shades="a t b" board={gone ? retry : join} back={back} first="[data-board]">
        <Top title={t().start.playOnline} />
        {list.length > 0 && <div className={`battles ${event ? 'has-ev' : ''}`}>
          {event && <span className="era ev sh" style={{ gridArea: 'event-name' }}>{o.event}</span>}
          {event && <EventTile b={event} on={event.id === at?.id} onPick={() => setPicked(event.id)} />}
          {ERAS.map((e) => <span key={e} className="era sh" style={{ gridArea: `${e}-name` }}>{c.eras[e]}</span>)}
          <span className="small sh">{o.noAircraft}</span>
          {usual.map((b) => <Tile key={b.id} b={b} on={b.id === at?.id} onPick={() => setPicked(b.id)} />)}
        </div>}
        {!list.length && <p className="net sh" role="status">{gone ? (why ? told(why) : o.noAnswer) : live ? o.noBattle : o.contacting}</p>}
        {at && <div className="info sh"><h1>{c.maps[at.playing]}</h1><p>{at.sleds ? t().start.solo.sledsOnly : c.eras[at.era]}, {versus(at.size!)}<Crowd of={at} />{!ph && when(at)}</p></div>}
        {at && !ph && <p className="fill sh">{rename ? o.renameIn(rename) : o.botsFill}</p>}
        <Board className="join" off={gone ? false : !at || busy || wait > 0}>{gone ? (stale ? c.reload : c.tryAgain) : wait ? c.againIn(wait) : busy ? o.joining : at && at !== best ? o.join : o.quickJoin}</Board>
      </Screen>
    </>
  );
}
