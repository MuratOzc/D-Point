import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { BotFill, LobbyInfo } from '../../core/types/lobby.ts';
import type { Era, MapId } from '../../core/types/ids.ts';
import { TEAMS, sideFull, sideOf, type Wish } from '../../net/sides.ts';
import { mapInfo } from '../../world/maps/list.ts';
import type { Game } from '../../play/Game.ts';
import { either } from '../../play/input/pad/layout.ts';
import { shown, store, type SoloSetup } from '../../play/store.ts';
import { SIDE_MAX } from '../../battle/match/size.ts';
import { Ask, TouchField } from '../Ask.tsx';
import { Logo } from '../Brand.tsx';
import { weatherKinds } from '../../world/weather.ts';
import { mapPicture } from './Maps.tsx';
import { Btn, Choice, Head, OneOf, TEAM_NAME, Toggle, uiSound, useEscape, useStore, useWait } from '../parts.tsx';
import { Country, CountrySwitch } from './Countries.tsx';
import { KindPick, More, SLED_MAP, Setup, SizePick, Tally, type Kind } from './Setup.tsx';
import { DAYTIME, DIFFICULTY, FILL, WEATHER } from '../words.ts';

export function Solo({ game, onEra }: { game: Game; onEra: (e: Era) => void }) {
  const { solo } = useStore(), set = (p: Partial<SoloSetup>): void => store.set({ solo: { ...store.get().solo, ...p } }), back = () => store.set({ screen: 'menu' });
  const map = mapInfo(solo.map), can = new Set<string>(['changing', ...weatherKinds(map.climate)]), weather = can.has(solo.weather) ? solo.weather : 'changing';
  const { own, foes } = solo, kind = solo.sleds ? 'sleds' : solo.era, sky = WEATHER.find((x) => x.id === weather)!.name.toLowerCase();
  const start = () => { set({ weather }); void game.startSolo(); };
  const pick = (k: Kind) => {
    if (k === 'sleds') return set({ sleds: true, map: SLED_MAP, home: solo.map });
    set({ sleds: false, era: k, ...(solo.sleds && solo.map === SLED_MAP && { map: solo.home ?? solo.map }) });
    onEra(k);
  };
  useEscape(back);
  return (
    <Setup title="Solo battle" map={solo.map} onMap={(id) => id && set({ map: id })} onBack={back}>
      <KindPick value={kind} map={solo.map} onChange={pick} />
      <div className="setup-set">
        <SizePick own={own} foes={foes} onChange={set} />
        <Choice label="Crews on both sides" value={solo.difficulty} options={DIFFICULTY} onChange={(difficulty) => set({ difficulty })} />
        <CountrySwitch era={solo.era} value={!!solo.countries} off={solo.sleds ? 'Not with sleds' : foes === 0 && 'Not without enemies'} onChange={(countries) => set({ countries })} />
      </div>
      <footer className="setup-go">
        <More title="More options" line={`Weather: ${sky}${weather === 'changing' ? '' : `, ${solo.daytime}`}`}>
          <Choice label={`Weather in ${map.name}`} value={weather} options={WEATHER.map((x) => ({ ...x, off: !can.has(x.id) }))} onChange={(x) => set({ weather: x })} />
          <Choice label="Time of day" value={solo.daytime} options={DAYTIME} off={weather === 'changing' && 'The day moves on by itself while the weather changes.'} onChange={(daytime) => set({ daytime })} />
          <Tally label="Your team, with you" value={own} min={1} max={SIDE_MAX} onChange={(n) => set({ own: n })} />
          <Tally label="Enemies" value={foes} min={0} max={SIDE_MAX} onChange={(n) => set({ foes: n })} />
        </More>
        <Btn kind="go" onClick={start}>Start battle</Btn>
      </footer>
    </Setup>
  );
}

const NAMES = 3, GRADE = { easy: 'Easy bots', mixed: '', hard: 'Hard bots', off: 'Players only' } as const;
const apart = (l: LobbyInfo) => [!l.official && `Hosted by ${shown(l.host)}`, l.sleds ? 'Sleds only' : l.era === 'modern' && 'Modern', GRADE[l.bots], l.map && 'Always this map', !l.blocs && !l.sleds && 'Every vehicle for both sides'].filter(Boolean).join(', ');
function Lobby({ l, onJoin, busy }: { l: LobbyInfo; onJoin: (side: Wish) => void; busy: boolean }) {
  const full = l.players >= l.max, people = { blue: l.sides.blue.length, red: l.sides.red.length };
  const join = (side: Wish) => { uiSound('join'); onJoin(side); };
  return (
    <li className={full ? 'full' : ''}>
      <button type="button" className="lob" disabled={full || busy} onMouseEnter={() => uiSound('hover')} onClick={() => join('auto')}>
        <i className="shot" style={mapPicture(l.playing)} />
        <span><b>{shown(l.name)}</b><p>{mapInfo(l.playing).name}<i>, {l.phase === 'battle' ? <><em className="blue">{Math.ceil(l.tickets.blue)}</em> to <em className="red">{Math.ceil(l.tickets.red)}</em></> : l.phase === 'warmup' ? 'starts soon' : 'next one soon'}</i></p><small>{apart(l)}</small></span>
        <strong>{full ? 'Full' : 'Join'}</strong>
      </button>
      {TEAMS.map((t) => {
        const why = full ? 'Full' : sideFull({ ...l, private: false }, people, t), names = l.sides[t], more = names.length - NAMES;
        return (
          <button key={t} type="button" className={`lob-side ${t}`} disabled={!!why || busy} title={why ?? `Fight for ${TEAM_NAME[t]}`} onMouseEnter={() => uiSound('hover')} onClick={() => join(t)}>
            <b>{TEAM_NAME[t]}</b><i>{people[t]} of {sideOf(l.max)}</i><Country bloc={l.blocs?.[t]} /><span>{`${names.slice(0, NAMES).map(shown).join(', ')}${more > 0 ? ` and ${more} more` : ''}`}</span>
          </button>
        );
      })}
    </li>
  );
}
const SEEN = 'Everyone can see it in the list and join.', HIDDEN = 'Nobody sees it in the list. You get a link for your friends.';
function Create({ game, onBack, run }: { game: Game; onBack: () => void; run: (p: Promise<void>) => void }) {
  const s = useStore(), own = `${s.callsign}'s lobby`, [o, setO] = useState({ name: '', kind: 'ww2' as Kind, countries: true, side: 10, map: null as MapId | null, home: null as MapId | null, hidden: false, bots: 'mixed' as BotFill }), name = useRef<HTMLInputElement>(null), live = s.netStatus === 'online', sleds = o.kind === 'sleds', era = o.kind === 'sleds' ? 'ww2' : o.kind;
  useEscape(onBack);
  useEffect(() => { if (!s.touch) name.current?.focus(); }, []);
  const open = (e: FormEvent) => { e.preventDefault(); uiSound('join'); run(game.createLobby({ name: o.name.trim() || own, era, sleds, countries: o.countries, max: o.side * 2, map: o.map, private: o.hidden, bots: o.bots })); };
  const pick = (kind: Kind) => setO({ ...o, kind, ...(kind === 'sleds' ? { map: SLED_MAP, home: o.map } : sleds && o.map === SLED_MAP ? { map: o.home } : {}) });
  return (
    <Setup title="Create a lobby" changing map={o.map} onMap={(map) => setO({ ...o, map })} onBack={onBack}>
      <KindPick value={o.kind} map={o.map} onChange={pick} />
      <form className="setup-form" onSubmit={open}>
        <div className="setup-set">
          {s.touch ? <div className="field"><span>Name of the lobby</span><TouchField title="Name of the lobby" value={o.name} empty={own} hint={own} max={28} confirm="Done" onDone={(name) => setO({ ...o, name })} /></div> : <label className="field"><span>Name of the lobby</span><input ref={name} value={o.name} maxLength={28} placeholder={own} onChange={(e) => setO({ ...o, name: e.target.value })} /></label>}
          <Choice label="Bots in the empty places" value={o.bots} options={[{ id: 'off', name: 'None', note: 'An empty place stays empty.' }, ...FILL]} onChange={(bots) => setO({ ...o, bots })} />
          <CountrySwitch era={era} value={o.countries} off={sleds && 'Not with sleds'} onChange={(countries) => setO({ ...o, countries })} />
        </div>
        <footer className="setup-go">
          <More title="More options" line={`${o.hidden ? 'Private' : 'Open to everyone'}, ${o.side === 1 ? '1 place' : `${o.side} places`} on each side`}>
            <div><Toggle label="Private" value={o.hidden} onChange={(hidden) => setO({ ...o, hidden })} /><OneOf of={[SEEN, HIDDEN]} show={o.hidden ? HIDDEN : SEEN} /></div>
            <Tally label="Places on each side" value={o.side} min={1} max={12} onChange={(side) => setO({ ...o, side })} />
          </More>
          <button type="submit" className="btn btn-go" disabled={!live}>{live ? 'Open the lobby' : 'Not connected'}</button>
        </footer>
      </form>
    </Setup>
  );
}
export function Online({ game }: { game: Game }) {
  const s = useStore(), [busy, setBusy] = useState(false), [create, setCreate] = useState(false);
  const back = () => { game.lobby.disconnect(); store.set({ screen: 'menu' }); };
  useEffect(() => { const t = setInterval(() => game.lobby.refresh(), 3000); return () => clearInterval(t); }, [game]);
  const run = (p: Promise<void>) => { setBusy(true); void p.finally(() => setBusy(false)); };
  if (create) return <Create game={game} onBack={() => setCreate(false)} run={run} />;
  return <Lobbies game={game} busy={busy} onBack={back} onCreate={() => setCreate(true)} onJoin={(l, side) => run(game.joinLobby(l.id, side))} name={s.callsign} />;
}
function Lobbies({ game, busy, name, onBack, onCreate, onJoin }: { game: Game; busy: boolean; name: string; onBack: () => void; onCreate: () => void; onJoin: (l: LobbyInfo, side: Wish) => void }) {
  const s = useStore(), join = useWait('join'), make = useWait('create'), rename = useWait('name'), live = s.netStatus === 'online', why = game.lobby.lastError, seated = s.lobbies.reduce((n, l) => n + l.players, 0);
  const none = live && s.lobbies.length === 0, create = <Btn kind="line" disabled={!live || busy || make > 0} onClick={onCreate}>Create lobby</Btn>;
  const slow = join ? `You joined too often. Again in ${join} s` : make ? `You created too many lobbies. Again in ${make} s` : rename ? `You changed your name too often. Others see the new one in ${rename} s` : null;
  useEscape(onBack);
  return (
    <main className="split lobbies">
      <div className="split-side">
        <Head title="Lobbies" onBack={onBack} />
        <p className={`net net-${s.netStatus} ${slow ? 'net-slow' : ''}`} role="status">{live && slow ? `${slow}.` : live ? <>Playing as <b>{name}</b><br />{seated === 1 ? '1 player' : `${seated} players`} online</> : s.netStatus === 'connecting' ? 'Contacting the server' : 'Not connected'}</p>
        {!none && create}
      </div>
      <div className="split-main">
      {live && s.lobbies.length > 0 && <ul className="lobby-list">{s.lobbies.map((l) => <Lobby key={l.id} l={l} busy={busy || join > 0} onJoin={(side) => onJoin(l, side)} />)}</ul>}
      {none && <div className="empty"><p>No lobby is open. Create one and others can join it from this list.</p>{create}</div>}
      {s.netStatus === 'connecting' && <p className="empty">Contacting the server. This takes a few seconds.</p>}
      {(s.netStatus === 'lost' || s.netStatus === 'offline') && (
        <div className="empty">
          <p>{why ? why.replace(/([^.])$/, '$1.') : 'The server did not answer. Check your connection, then try again.'}</p>
          {why?.includes('Reload') ? <Btn kind="line" onClick={() => location.reload()}>Reload</Btn> : <Btn kind="line" onClick={() => game.goOnline()}>Try again</Btn>}
        </div>
      )}
      </div>
    </main>
  );
}
export function Invited({ onGo, onBack }: { onGo: () => void; onBack: () => void }) {
  const s = useStore(), ready = s.callsign.trim().length >= 2, field = useRef<HTMLInputElement>(null), [ask, setAsk] = useState<{ typing: boolean } | null>(null);
  const join = () => { uiSound('join'); onGo(); };
  useEscape(onBack);
  useEffect(() => { if (!s.touch) field.current?.focus(); }, []);
  return (
    <main className="split invite"><form className="split-side invited" onSubmit={(e) => { e.preventDefault(); if (!ready) { if (s.touch) setAsk({ typing: false }); else uiSound('error'); return; } store.set({ callsign: s.callsign.trim() }); join(); }}>
      <Logo />
      <h2>A friend is waiting for you</h2>
      {s.touch ? <div className="callsign"><span>Your name</span><button type="button" className={`typed ${s.callsign ? '' : 'vacant'}`} onClick={() => { uiSound('click'); setAsk({ typing: true }); }}>{s.callsign || 'Tap to type'}</button></div> : <label className="callsign"><span>What should your team call you?</span><input ref={field} value={s.callsign} maxLength={18} spellCheck={false} autoComplete="off" placeholder={s.pad ? `Press ${either('', 'A')} for one` : undefined} onChange={(e) => store.set({ callsign: e.target.value.replace(/\s+/g, ' ') })} /></label>}
      <p><button type="submit" className="btn btn-go" disabled={!ready && !s.touch}>Join the battle</button><Btn kind="line" onClick={onBack}>Not now</Btn></p>
    </form>{ask && <Ask title="What should your team call you?" value={s.callsign} max={18} least={2} hint="Your name, two letters or more" confirm="Join the battle" typing={ask.typing} onBack={() => setAsk(null)} onDone={(callsign) => { store.set({ callsign }); setAsk(null); join(); }} />}</main>
  );
}
