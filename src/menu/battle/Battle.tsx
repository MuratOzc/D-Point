import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { GameSession } from '../../battle/session.ts';
import type { RadioMsg } from '../../core/types/input.ts';
import type { Team, VehicleId } from '../../core/types/ids.ts';
import { traded } from '../../content/blocs.ts';
import { getDef, startsForward } from '../../content/index.ts';
import type { Game } from '../../play/Game.ts';
import { RADIO, WHEEL } from '../../play/hud/feeds.ts';
import { codeOf, hits } from '../../play/input/keys.ts';
import { lookOf, shown, store, waitS } from '../../play/store.ts';
import { verdictOf } from '../../play/verdict.ts';
import { TEAMS } from '../../net/sides.ts';
import { freeRoam } from '../../battle/match/size.ts';
import { useArrows } from '../arrows.ts';
import { Country } from '../start/Countries.tsx';
import { MapVote } from '../start/Maps.tsx';
import { Head, Mark, OneOf, TEAM_NAME, copyText, uiSound, useStore, useTick, useWait } from '../parts.tsx';
import { asking } from '../options/Keys.tsx';
import { Options } from '../options/Options.tsx';
import { Slow } from '../Slow.tsx';

export function Table({ session, team }: { session: GameSession; team: Team }) {
  const w = session.world, list = [...w.players.values()].filter((p) => p.team === team).sort((a, b) => b.score - a.score || b.kills - a.kills), online = session.mode === 'online';
  return (
    <table className={`board ${team}`}>
      <caption><b>{TEAM_NAME[team]}</b><Country bloc={w.blocs?.[team]} />{!freeRoam(w) && <span>{Math.max(0, Math.ceil(w.tickets[team]))} tickets</span>}</caption>
      <thead><tr><th>Player</th><th className="num">Score</th><th className="num">Kills</th><th className="num">Assists</th><th className="num">Sites</th><th className="num">Lost</th>{online && <th className="num">Ping</th>}</tr></thead>
      <tbody>{list.map((p) => {
        const v = p.vehicleId === null ? undefined : w.vehicles.get(p.vehicleId), id = v ? v.alive && v.defId : p.fielded, def = id ? getDef(id) : null;
        return (
          <tr key={p.id} className={`${p.id === session.localPlayerId ? 'self' : ''} ${def ? '' : 'out'}`}>
            <th scope="row"><i>{def && <Mark cls={def.cls} />}</i>{shown(p.name)}{online && p.bot && <small>bot</small>}</th><td className="num">{Math.round(p.score)}</td><td className="num">{p.kills}</td><td className="num">{p.assists}</td><td className="num">{p.captures}</td><td className="num">{p.deaths}</td>{online && <td className="num">{p.bot ? '' : p.ping}</td>}
          </tr>
        );
      })}</tbody>
    </table>
  );
}
export function Scoreboard({ game }: { game: Game }) {
  useTick(3);
  const s = game.session;
  if (!s) return null;
  const sides = (['blue', 'red'] as const).filter((t) => !freeRoam(s.world) || t === s.world.players.get(s.localPlayerId)?.team);
  return <div className="scoreboard">{sides.map((t) => <Table key={t} session={s} team={t} />)}</div>;
}

function Chat({ game }: { game: Game }) {
  const [open, setOpen] = useState(false), [all, setAll] = useState(false), [text, setText] = useState(''), box = useRef<HTMLInputElement>(null), wait = useWait('chat');
  useEffect(() => {
    const stop = new AbortController(), on = (e: Event) => {
      if (!hits(codeOf(e), 'chat') || e.target instanceof HTMLInputElement || store.get().escOpen) return;
      e.preventDefault();
      setOpen(true);
    };
    for (const t of ['keydown', 'mousedown']) addEventListener(t, on, { signal: stop.signal });
    return () => stop.abort();
  }, []);
  useEffect(() => { game.hudOverlay.chatOpen = open; if (open) box.current?.focus(); }, [game, open]);
  if (!open) return null;
  const close = () => { setText(''); setOpen(false); };
  return (
    <form className={`chat ${wait ? 'wait' : ''}`} onSubmit={(e) => { e.preventDefault(); const t = text.trim(); if (t && waitS('chat')) { uiSound('error'); return; } if (t) game.session?.act({ type: 'chat', text: t, teamOnly: !all }); close(); }}>
      <span>{all ? 'To everyone' : 'To your team'}</span>
      <input ref={box} value={text} maxLength={120} autoComplete="off" onChange={(e) => setText(e.target.value)} onBlur={close} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } if (e.key === 'Tab') { e.preventDefault(); setAll(!all); } }} />
      <small>{wait ? `Too many messages. Again in ${wait} s` : 'Tab switches'}</small>
    </form>
  );
}
function Radio({ game }: { game: Game }) {
  const [open, setOpen] = useState(false), [on, setOn] = useState(-1), live = useRef({ open: false, on: -1, x: 0, y: 0 }), wait = useWait('radio');
  useEffect(() => {
    const s = live.current, stop = new AbortController(), o = { signal: stop.signal, capture: true };
    const show = (v: boolean) => { s.open = v; s.on = -1; s.x = s.y = 0; setOpen(v); setOn(-1); };
    const send = (msg: RadioMsg | undefined) => { if (msg && waitS('radio')) uiSound('error'); else if (msg) { game.session?.act({ type: 'radio', msg }); uiSound('click'); } show(false); };
    const press = (e: Event) => { if (hits(codeOf(e), 'radio') && !store.get().escOpen) show(true); };
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (!e.repeat) press(e);
      const d = /^Digit([1-9])$/.exec(e.code);
      if (s.open && d) { e.stopImmediatePropagation(); send(RADIO[Number(d[1]) - 1].msg); }
    }, o);
    for (const t of ['keyup', 'mouseup']) addEventListener(t, (e) => { if (s.open && hits(codeOf(e), 'radio')) { if (s.on >= 0) send(WHEEL[s.on]); else show(false); } }, o);
    addEventListener('mousedown', press, o);
    addEventListener('mousemove', (e) => {
      if (!s.open) return;
      e.stopImmediatePropagation();
      s.x += e.movementX;
      s.y += e.movementY;
      const r = Math.hypot(s.x, s.y);
      if (r > 90) { s.x *= 90 / r; s.y *= 90 / r; }
      const n = r < 24 ? -1 : Math.floor(((Math.atan2(s.y, s.x) + Math.PI / 2 + Math.PI * 2) % (Math.PI * 2)) / ((Math.PI * 2) / WHEEL.length));
      if (n !== s.on) { s.on = n; setOn(n); }
    }, o);
    addEventListener('blur', () => show(false), o);
    return () => stop.abort();
  }, [game]);
  if (!open) return null;
  return (
    <ol className={`radio ${wait ? 'wait' : ''}`} aria-label="Radio messages">
      {WHEEL.map((msg, i) => {
        const a = ((i + 0.5) / WHEEL.length) * Math.PI * 2, right = i < WHEEL.length / 2, low = i === (WHEEL.length - 1) / 2, row = right ? i : WHEEL.length - 1 - i, n = RADIO.findIndex((m) => m.msg === msg);
        return <li key={msg} className={`${low ? 'low' : ''} ${i === on ? 'on' : ''}`} style={{ [right ? 'left' : 'right']: `${50 + Math.abs(Math.sin(a)) * 20}%`, top: `${((row + 0.5) / WHEEL.length) * 200}%` }}>{n < 9 && <b>{n + 1}</b>}{RADIO[n].text}</li>;
      })}
      {wait > 0 ? <p role="status">Too much radio<b>{wait} s</b></p> : on >= 0 && <i style={{ transform: `rotate(${((on + 0.5) / WHEEL.length) * 360}deg)` }} />}
    </ol>
  );
}
function LobbyPage({ game }: { game: Game }) {
  useTick(2);
  const { lobby } = useStore(), s = game.session, [copied, setCopied] = useState(false), [sure, setSure] = useState<string | null>(null);
  if (!lobby || !s) return null;
  const everyone = [...s.world.players.values()], all = everyone.filter((p) => !p.bot);
  return (
    <div className="seating">
      <h2>{shown(lobby.name)}</h2>
      <p className="note">{lobby.private ? 'Private. Only people with this link can join.' : 'Open to everyone. A friend can also use this link.'} Whoever follows it fights on your side{lobby.private ? '' : ' while there is room'}.</p>
      <div className="link"><input readOnly value={lobby.invite} aria-label="Invite link" onFocus={(e) => e.target.select()} /><button type="button" className="btn btn-line" onClick={() => { uiSound('click'); setCopied(copyText(lobby.invite)); }}><OneOf className="" of={['Copied', 'Copy link']} show={copied ? 'Copied' : 'Copy link'} /></button></div>
      <div className="seats-two">{(['blue', 'red'] as const).map((team) => (
        <section key={team}>
          <h3 className={team}>{TEAM_NAME[team]}<Country bloc={s.world.blocs?.[team]} /></h3>
          {!everyone.some((p) => p.team === team) && <p className="note">Nobody yet</p>}
          <ul>{all.filter((p) => p.team === team).map((p) => (
            <li key={p.id} className={p.id === s.localPlayerId ? 'self' : ''}><span>{shown(p.name)}</span><small>{Math.round(p.ping)} ms</small>
              {lobby.host && p.id !== s.localPlayerId && <button type="button" className={sure === p.id ? 'sure' : ''} onBlur={() => setSure(null)} onClick={() => { if (sure !== p.id) { uiSound('click'); setSure(p.id); return; } uiSound('back'); game.kick(p.id); setSure(null); }}><OneOf className="" of={['Remove', 'Really remove?']} show={sure === p.id ? 'Really remove?' : 'Remove'} /></button>}
            </li>
          ))}</ul>
          {everyone.some((p) => p.bot && p.team === team) && <p className="note">{everyone.filter((p) => p.bot && p.team === team).length} bots</p>}
        </section>
      ))}</div>
      {lobby.host && <p className="note">You host this lobby. A removed player cannot come back for five minutes.</p>}
    </div>
  );
}
export function EscMenu({ game, onResume }: { game: Game; onResume: () => void }) {
  const [tab, setTab] = useState<'lobby' | 'settings' | null>(null), v = game.hudFrame?.vehicle, solo = game.session?.mode === 'solo', drill = game.session?.drill;
  const nav = useRef<HTMLElement>(null), leave = useRef(() => {});
  useEffect(() => nav.current?.querySelector('button')?.focus(), []);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || asking.on) return;
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (tab === 'settings') leave.current(); else if (tab) setTab(null); else onResume();
    };
    addEventListener('keydown', on, true);
    return () => removeEventListener('keydown', on, true);
  }, [tab, onResume]);
  const item = (name: string, act: () => void, on = false) => <button type="button" className={on ? 'on' : ''} onMouseEnter={() => uiSound('hover')} onClick={() => { uiSound('click'); act(); }}>{name}</button>;
  return (
    <div className="esc">
      <nav className="esc-nav" ref={nav}>
        <h1>{solo ? 'Paused' : 'Menu'}</h1>
        <p className="note">{solo ? 'The battle waits for you.' : 'The battle goes on while this is open.'}</p>
        {item('Resume', onResume)}
        {!solo && item('Lobby', () => setTab(tab === 'lobby' ? null : 'lobby'), tab === 'lobby')}
        {item('Settings', () => setTab('settings'))}
        {v && !drill && item('Leave vehicle', () => game.bail())}
        {item(drill ? 'End test drive' : 'Leave battle', () => game.leave())}
      </nav>
      {!tab && <Slow game={game} />}
      {tab === 'lobby' && <div className="esc-page" tabIndex={-1}><LobbyPage game={game} /></div>}
      {tab === 'settings' && <Options game={game} kind={game.hudFrame?.def?.kind ?? 'ground'} onBack={() => setTab(null)} way={leave} />}
    </div>
  );
}
function Grab({ game }: { game: Game }) {
  const { mouse, pad } = useStore(), solo = game.session?.mode === 'solo';
  if (pad || (mouse !== 'click' && mouse !== 'asking')) return null;
  return (
    <div className={`grab grab-${mouse}`} role="status">
      <p><b>{mouse === 'asking' ? 'Taking the mouse back' : solo ? 'Click or press a key to go on' : 'Click to take the controls'}</b><span>{solo ? 'The battle waits for you.' : 'The battle goes on without your hand on the mouse.'}</span></p>
    </div>
  );
}
export function Battle({ game }: { game: Game }) {
  const s = useStore();
  return (
    <>
      {!s.escOpen && <><Grab game={game} /><Chat game={game} /><Radio game={game} /></>}
      {s.scoreboard && !s.escOpen && <Scoreboard game={game} />}
      {s.escOpen && <EscMenu game={game} onResume={() => game.resume()} />}
    </>
  );
}
const PLACE = ['first', 'second', 'third'];
const ordinal = (n: number) => PLACE[n - 1] ?? `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
function useParade(game: Game, id: VehicleId | null | undefined, team: Team | undefined, on: boolean) {
  useLayoutEffect(() => {
    if (!on || !id || !team) return;
    const { muster } = game, def = getDef(id);
    Object.assign(muster.frame, { left: 0.34, right: 0.98, top: 0.08, bottom: 0.72 });
    muster.begin();
    muster.show({ id, look: lookOf(def), team, point: startsForward(def) ? 0 : 'runway', mix: null });
    muster.focus('whole');
    return () => muster.end();
  }, [game, id, team, on]);
}
export function Results({ game }: { game: Game }) {
  useTick(4);
  const { ballot, lobby } = useStore(), wait = useWait('side'), [all, setAll] = useState(false), row = useRef<HTMLDivElement>(null);
  const s = game.session, me = s?.world.players.get(s.localPlayerId), own = me && (s!.world.vehicles.get(me.vehicleId ?? -1)?.defId ?? me.fielded), [ride] = useState(own);
  useParade(game, ride, me?.team, s?.world.endReason !== 'nuke');
  useArrows(row, false);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key === 'Tab') { e.preventDefault(); if (!e.repeat) { uiSound('tab'); setAll((x) => !x); } }
      if (e.key === 'Escape') setAll(false);
      if (e.key.startsWith('Arrow') && document.activeElement === document.body) { e.preventDefault(); row.current?.querySelector('button')?.focus(); }
    };
    addEventListener('keydown', on, true);
    return () => removeEventListener('keydown', on, true);
  }, []);
  if (!s || !me) return null;
  const w = s.world, { title, why } = verdictOf(w, me.team), next = w.blocs && traded(w.blocs), mates = [...w.players.values()].filter((p) => p.team === me.team), place = 1 + mates.filter((p) => p.score > me.score).length;
  const left = Math.max(0, Math.ceil(w.clock)), toggle = (v: boolean) => { uiSound('tab'); setAll(v); };
  return (
    <main className="results">
      {all ? (
        <div className="results-all">
          <Head title={title} onBack={() => toggle(false)}>
            {lobby && <div className="next-side"><p>Next battle on</p>{TEAMS.map((t) => <button key={t} type="button" className={t} aria-pressed={lobby.team === t} disabled={wait > 0} title={wait ? `Too many changes. Again in ${wait} s` : undefined} onClick={() => { uiSound('tab'); game.chooseTeam(t); }}>{TEAM_NAME[t]}<Country bloc={next?.[t]} /></button>)}</div>}
          </Head>
          <div className="results-tables"><Table session={s} team="blue" /><Table session={s} team="red" /></div>
        </div>
      ) : (
        <div className="results-front">
          <h1>{title}</h1>
          <p className="results-why">{why} You came {ordinal(place)}{mates.length > 1 ? ' in your team' : ''} with {me.kills || 'no'} {me.kills === 1 ? 'kill' : 'kills'}.</p>
          <div className="results-row" ref={row}>
            <p className="results-clock">Next battle<b>{left} s</b></p>
            {ballot && <MapVote ballot={ballot} onVote={(id) => game.vote(id)} />}
            <button type="button" className="results-end" title="Tab" onMouseEnter={() => uiSound('hover')} onClick={() => toggle(true)}>All players</button>
            <button type="button" onMouseEnter={() => uiSound('hover')} onClick={() => { uiSound('click'); game.leave(); }}>Leave</button>
          </div>
        </div>
      )}
    </main>
  );
}
