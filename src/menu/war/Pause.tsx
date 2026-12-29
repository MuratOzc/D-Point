import { useEffect, useRef, useState } from 'react';
import { freeRoam } from '../../battle/match/size.ts';
import type { Game } from '../../play/Game.ts';
import { shown } from '../../play/store.ts';
import { t } from '../../words/index.ts';
import { Icon, Opt, Screen, Signs, Sure } from '../look/parts.tsx';
import { Options } from '../options/Options.tsx';
import { asking } from '../options/Keys.tsx';
import { copyText, useStore, useTick } from '../parts.tsx';
import { Slow } from '../Slow.tsx';
import { clockOf } from './Score.tsx';
import { Tables } from './Tables.tsx';

const COPIED_MS = 1600;
function Invite({ link }: { link: string }) {
  const [done, setDone] = useState(false);
  useEffect(() => { if (!done) return; const t = setTimeout(() => setDone(false), COPIED_MS); return () => clearTimeout(t); }, [done]);
  return <Opt k="invite" press className="inv" onPick={() => setDone(copyText(link))}><Icon name={done ? 'check' : 'copy'} />{done ? t().common.copied : t().war.copyInvite}</Opt>;
}
/** The host of a private battle can send players away. */
function Guests({ game }: { game: Game }) {
  const { lobby } = useStore(), s = game.session!, [out, setOut] = useState<{ id: string; name: string } | null>(null), guests = [...s.world.players.values()].filter((p) => !p.bot && p.id !== s.localPlayerId);
  if (!lobby?.host || !guests.length) return null;
  const w = t().war;
  return (
    <>
      <div className="guests">{guests.map((p) => <Opt key={p.id} k={`out-${p.id}`} press onPick={() => setOut(p)}>{w.removeName(shown(p.name))}</Opt>)}</div>
      {out && <Sure title={w.removeAsk(shown(out.name))} no={w.keep} yes={w.remove} onYes={() => { game.kick(out.id); setOut(null); }} onNo={() => setOut(null)} />}
    </>
  );
}
export function Pause({ game, onResume }: { game: Game; onResume: () => void }) {
  useTick(4);
  const [page, setPage] = useState<'settings' | 'leave' | null>(null), { lobby } = useStore(), leave = useRef(() => {}), s = game.session;
  useEffect(() => {
    if (page !== 'settings') return;
    const on = (e: KeyboardEvent) => { if (e.key !== 'Escape' || asking.on) return; e.stopImmediatePropagation(); if (!e.repeat) leave.current(); };
    addEventListener('keydown', on, true);
    return () => removeEventListener('keydown', on, true);
  }, [page]);
  if (!s) return null;
  if (page === 'settings') return <Options game={game} kind={game.hudFrame?.def?.kind ?? 'ground'} onBack={() => setPage(null)} way={leave} />;
  const w = s.world, alive = !!game.vehicle, roam = freeRoam(w), drill = s.drill, words = t(), end = drill ? words.war.endTestDrive : words.common.leaveBattle;
  return (
    <>
      <Screen name="pause" shades="l" live={false} first='[data-k="resume"]' back={onResume} onKey={(code, down) => { if (down && code === 'PadMenu') { onResume(); return true; } return false; }}>
        <i className="shade a2" />
        <Signs of={[{ id: 'resume', name: words.war.resume, onGo: onResume }, { id: 'settings', name: words.start.settings, onGo: () => setPage('settings') }, ...(alive && !drill ? [{ id: 'wreck', name: words.war.leaveVehicle, onGo: () => game.bail() }] : []), { id: 'leave', name: end, onGo: () => (drill ? game.leave() : setPage('leave')) }]} />
        {!drill && <Tables session={s} className="ps in2" />}
        {!roam && !drill && <div className="left sh in3">{clockOf(w.clock)}<span>{s.mode === 'solo' ? words.war.battleWaits : words.war.battleGoesOn}</span></div>}
        {lobby && <Invite link={lobby.invite} />}
        <Guests game={game} />
        <Slow game={game} />
      </Screen>
      {page === 'leave' && <Sure title={words.common.leaveBattleQ} yes={words.common.leaveBattle} onYes={() => game.leave()} onNo={() => setPage(null)} />}
    </>
  );
}
