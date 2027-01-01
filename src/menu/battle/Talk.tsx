import './talk.css';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { clamp } from '../../core/math.ts';
import type { RadioMsg } from '../../core/types/input.ts';
import type { Game } from '../../play/Game.ts';
import { CHAT_LIFE_S, PAGES, RADIO, type ChatLine } from '../../play/hud/feeds.ts';
import { codeOf, hits } from '../../play/input/keys.ts';
import { tapKey } from '../../play/input/pad/Pad.ts';
import { codeFor } from '../../play/input/touching.ts';
import { shown, store, waitS, type Screen } from '../../play/store.ts';
import { phrase, t, told } from '../../words/index.ts';
import { Key, useHand, usePhone } from '../look/parts.tsx';
import { uiSound, useWait } from '../parts.tsx';

const clockOf = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const wallS = () => performance.now() / 1000;

export function Chat({ game, screen }: { game: Game; screen: Screen }) {
  const feeds = game.hudOverlay.feeds, w = t().war, wait = useWait('chat'), { hand } = useHand(), phone = usePhone();
  const [open, setOpen] = useState(false), [all, setAll] = useState(() => feeds.chatAll), [text, setText] = useState('');
  const [rev, setRev] = useState(() => feeds.chatVersion), [now, setNow] = useState(wallS), [seenId, setSeenId] = useState(() => feeds.chat.at(-1)?.id ?? 0);
  const box = useRef<HTMLInputElement>(null), list = useRef<HTMLDivElement>(null), wrap = useRef<HTMLDivElement>(null);
  const inside = useRef(false), stick = useRef(true), openRef = useRef(false);
  openRef.current = open;

  const setChatOpen = (next: boolean) => {
    game.hudOverlay.chatOpen = next;
    if (!next) setText('');
    setOpen(next);
    if (next) setSeenId(feeds.chat.at(-1)?.id ?? 0);
  };
  const close = () => setChatOpen(false);
  const toggleAll = () => setAll((was) => { const next = !was; feeds.chatAll = next; return next; });

  useEffect(() => {
    const sync = () => {
      setRev(feeds.chatVersion);
      setNow(wallS());
      if (feeds.chat.length === 0 && !feeds.chatAll) setAll(false);
      if (openRef.current || screen === 'battle') setSeenId(feeds.chat.at(-1)?.id ?? 0);
    };
    sync();
    return feeds.onChat(sync);
  }, [feeds, screen]);

  useEffect(() => () => { game.hudOverlay.chatOpen = false; }, [game]);

  useEffect(() => {
    if (screen !== 'battle') return;
    const stop = new AbortController(), on = (e: Event) => {
      if (openRef.current || !hits(codeOf(e), 'chat') || e.target instanceof HTMLInputElement || store.get().escOpen) return;
      e.preventDefault();
      setChatOpen(true);
    };
    for (const ev of ['keydown', 'mousedown']) addEventListener(ev, on, { signal: stop.signal });
    return () => stop.abort();
  }, [screen]);

  useLayoutEffect(() => {
    game.hudOverlay.chatOpen = open;
    if (!open) return;
    box.current?.focus();
    stick.current = true;
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [game, open]);

  useLayoutEffect(() => {
    if (open && stick.current && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [open, rev]);

  useEffect(() => {
    if (!open) return;
    const stop = new AbortController(), o = { signal: stop.signal, capture: true };
    addEventListener('pointerdown', (e) => { if (!wrap.current?.contains(e.target as Node)) close(); }, o);
    addEventListener('wheel', (e) => {
      if (!list.current) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      list.current.scrollTop += e.deltaY;
    }, { ...o, passive: false });
    return () => stop.abort();
  }, [open]);

  const lines = feeds.chat, maxRecent = phone ? 3 : 6;
  const recent = open ? lines : lines.filter((l) => now - l.at < CHAT_LIFE_S).slice(-maxRecent);
  const fading = !open && recent.length > 0;
  useEffect(() => {
    if (!fading) return;
    const id = setInterval(() => setNow(wallS()), 150);
    return () => clearInterval(id);
  }, [fading]);

  if (!game.session || game.session.drill) return null;
  const myTeam = game.session.world.players.get(game.session.localPlayerId)?.team ?? 'blue';
  const unread = screen === 'battle' || open ? 0 : lines.filter((l) => !l.radio && l.id > seenId).length;
  const inMenu = screen !== 'battle';
  const allLabel = phrase`to all`;

  const row = (l: ChatLine) => {
    const a = open ? 1 : clamp((CHAT_LIFE_S - (now - l.at)) / 1.2, 0, 1);
    const side = l.team === null ? '' : l.team === myTeam ? 'us' : 'them';
    return (
      <div key={l.id} className={`chat-row ${l.radio ? 'is-radio' : ''} ${l.all ? 'is-all' : ''}`} style={open ? undefined : { opacity: a }}>
        {open && <time>{clockOf(l.time)}</time>}
        <b className={side}>{shown(l.who)}</b>
        {l.all && <em className="tag">{allLabel}</em>}
        <span>{shown(l.text)}</span>
      </div>
    );
  };

  const scrollBy = (dir: -1 | 1) => { if (list.current) list.current.scrollTop += dir * Math.max(80, list.current.clientHeight * 0.8); };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const msg = text.trim();
    if (msg && waitS('chat')) { uiSound('error'); return; }
    if (msg) game.session?.act({ type: 'chat', text: msg, teamOnly: !all });
    close();
  };

  return (
    <div ref={wrap} data-nodrag="" className={`chat-wrap ${inMenu ? `in-menu in-${screen}` : 'in-battle'} ${open ? 'open' : ''}`}
      onPointerDownCapture={() => { inside.current = true; requestAnimationFrame(() => { inside.current = false; }); }}>
      {(open || recent.length > 0) && (
        <div ref={list} className={`chat-log ${open ? 'scroll' : ''}`} onMouseDown={(e) => { if (hand === 'touch') e.preventDefault(); }} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 32; }}>
          {recent.length > 0 ? recent.map(row) : <p className="chat-empty">{w.noMessages}</p>}
        </div>
      )}
      {open ? (
        <form className={`chat ${all ? 'all' : 'team'} ${wait ? 'wait' : ''}`} onSubmit={submit}>
          <button type="button" tabIndex={-1} className="chan" onPointerDown={(e) => e.preventDefault()} onClick={toggleAll}>
            {all ? w.toEveryone : w.toTeam}{hand !== 'touch' && <span className="key">Tab</span>}
          </button>
          <input ref={box} value={text} maxLength={160} autoComplete="off" enterKeyHint="send" placeholder={w.typeMessage} aria-label={all ? w.toEveryone : w.toTeam}
            onChange={(e) => setText(e.target.value)}
            onBlur={() => { if (!inside.current && !wrap.current?.contains(document.activeElement)) close(); }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
              else if (e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); toggleAll(); }
              else if (e.key === 'PageUp') { e.preventDefault(); scrollBy(-1); }
              else if (e.key === 'PageDown') { e.preventDefault(); scrollBy(1); }
            }} />
          {inMenu && <button type="button" tabIndex={-1} className="chat-x" aria-label={t().common.close} onPointerDown={(e) => e.preventDefault()} onClick={close}>×</button>}
          {wait > 0 && <small>{w.tooManyMsg(wait)}</small>}
        </form>
      ) : inMenu && (
        <button type="button" tabIndex={-1} className={`chat-open ${unread ? 'has-new' : ''}`} onClick={() => setChatOpen(true)}>
          {w.chat}{unread > 0 && <i>{unread}</i>}
        </button>
      )}
    </div>
  );
}

const COLS = 2, ROWS = 3, TAP_MS = 350, STAYS_MS = 8000, THROW_PX = 90, REST_PX = 24;
const PAD_KEYS = ['Up', 'Right', 'Down', 'Left', 'A', 'Y'];
/** Which field a throw of the mouse or the stick points at. */
export function thrown(x: number, y: number): number {
  if (Math.hypot(x, y) < REST_PX) return -1;
  const row = Math.max(0, Math.min(ROWS - 1, Math.floor(((y / THROW_PX + 1) / 2) * ROWS)));
  return row * COLS + (x < 0 ? 0 : 1);
}
export function Radio({ game }: { game: Game }) {
  const [now, setNow] = useState({ open: false, on: -1, page: 0 }), live = useRef({ open: false, on: -1, page: 0, x: 0, y: 0, held: false, at: 0 }), wait = useWait('radio'), { hand } = useHand();
  const show = (open: boolean) => { const s = live.current; Object.assign(s, { open, on: -1, page: 0, x: 0, y: 0, at: performance.now() }); if (!open) s.held = false; setNow({ open, on: -1, page: 0 }); };
  const turn = () => { const s = live.current; s.page = (s.page + 1) % PAGES.length; s.on = -1; s.x = s.y = 0; s.at = performance.now(); uiSound('tab'); setNow({ open: true, on: -1, page: s.page }); };
  const send = (msg: RadioMsg | undefined) => { if (msg && waitS('radio')) uiSound('error'); else if (msg) { game.session?.act({ type: 'radio', msg }); uiSound('click'); } show(false); };
  const does = useRef({ show, turn, send });
  useEffect(() => { does.current = { show, turn, send }; });
  useEffect(() => {
    const s = live.current, stop = new AbortController(), o = { signal: stop.signal, capture: true }, mine = (e: Event) => { e.preventDefault(); e.stopImmediatePropagation(); };
    const press = (e: Event) => {
      if (!hits(codeOf(e), 'radio') || store.get().escOpen) return;
      if (s.open) { does.current.show(false); return; }
      does.current.show(true);
      s.held = true;
    };
    const pick = (i: number) => { const msg = PAGES[s.page]![i]; if (msg) does.current.send(msg); };
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (!e.repeat) press(e);
      if (!s.open) return;
      const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code), button = /^Pad2?(\w+)$/.exec(e.code)?.[1], at = button ? PAD_KEYS.indexOf(button) : -1;
      if (digit) { mine(e); if (digit[1] === '0') does.current.turn(); else pick(Number(digit[1]) - 1); }
      else if (at >= 0) { mine(e); pick(at); }
      else if (button === 'X') { mine(e); does.current.turn(); }
      else if (e.code === 'Escape') { mine(e); does.current.show(false); }
    }, o);
    for (const t of ['keyup', 'mouseup']) addEventListener(t, (e) => {
      if (!s.open || !s.held || !hits(codeOf(e), 'radio')) return;
      s.held = false;
      if (s.on >= 0) pick(s.on); else if (performance.now() - s.at > TAP_MS) does.current.show(false);
    }, o);
    addEventListener('mousedown', press, o);
    addEventListener('wheel', (e) => { if (s.open) { e.stopImmediatePropagation(); does.current.turn(); } }, o);
    addEventListener('mousemove', (e) => {
      if (!s.held) return;
      e.stopImmediatePropagation();
      s.x += e.movementX;
      s.y += e.movementY;
      const r = Math.hypot(s.x, s.y);
      if (r > THROW_PX) { s.x *= THROW_PX / r; s.y *= THROW_PX / r; }
      const to = thrown(s.x, s.y), on = PAGES[s.page]![to] ? to : -1;
      if (on !== s.on) { s.on = on; setNow({ open: true, on, page: s.page }); }
    }, o);
    addEventListener('blur', () => { if (s.open) does.current.show(false); }, o);
    const timer = setInterval(() => { if (s.open && !s.held && performance.now() - s.at > STAYS_MS) does.current.show(false); }, 500);
    return () => { stop.abort(); clearInterval(timer); };
  }, [game]);
  if (!now.open) return null;
  const w = t().war;
  return (
    <div className={`radio ${wait ? 'wait' : ''}`} role="group" aria-label={w.radioMessages}>
      {wait > 0 && <p role="status">{w.tooMuchRadio(wait)}</p>}
      {PAGES[now.page]!.map((msg, i) => <button key={msg} type="button" tabIndex={-1} className={`opt ${i === now.on ? 'on' : ''}`} onClick={() => send(msg)}><Key k={String(i + 1)} p={PAD_KEYS[i]} />{told(RADIO[msg])}</button>)}
      <button type="button" tabIndex={-1} className="opt" onClick={turn}><Key k="0" p="X" />{t().common.more}</button>
      {hand === 'touch' && <button type="button" tabIndex={-1} className="opt" onClick={() => { show(false); tapKey(codeFor('chat')); }}>{w.write}</button>}
    </div>
  );
}
