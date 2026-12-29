import './talk.css';
import { useEffect, useRef, useState } from 'react';
import type { RadioMsg } from '../../core/types/input.ts';
import type { Game } from '../../play/Game.ts';
import { PAGES, RADIO } from '../../play/hud/feeds.ts';
import { codeOf, hits } from '../../play/input/keys.ts';
import { tapKey } from '../../play/input/pad/Pad.ts';
import { codeFor } from '../../play/input/touching.ts';
import { store, waitS } from '../../play/store.ts';
import { t, told } from '../../words/index.ts';
import { Key, useHand } from '../look/parts.tsx';
import { uiSound, useWait } from '../parts.tsx';

export function Chat({ game }: { game: Game }) {
  const [open, setOpen] = useState(false), [all, setAll] = useState(false), [text, setText] = useState(''), box = useRef<HTMLInputElement>(null), wait = useWait('chat'), { hand } = useHand(), w = t().war;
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
      <button type="button" tabIndex={-1} onPointerDown={(e) => e.preventDefault()} onClick={() => setAll(!all)}>{all ? w.toEveryone : w.toTeam}{hand !== 'touch' && <span className="key">Tab</span>}</button>
      <input ref={box} value={text} maxLength={120} autoComplete="off" enterKeyHint="send" aria-label={all ? w.toEveryone : w.toTeam} onChange={(e) => setText(e.target.value)} onBlur={close} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } if (e.key === 'Tab') { e.preventDefault(); setAll(!all); } }} />
      {wait > 0 && <small>{w.tooManyMsg(wait)}</small>}
    </form>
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
