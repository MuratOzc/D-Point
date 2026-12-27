import { useEffect, useRef, useState } from 'react';
import type { RadioMsg } from '../../core/types/input.ts';
import type { Game } from '../../play/Game.ts';
import { RADIO, WHEEL } from '../../play/hud/feeds.ts';
import { codeOf, hits } from '../../play/input/keys.ts';
import { store, waitS } from '../../play/store.ts';
import { uiSound, useStore, useWait } from '../parts.tsx';
import { Lost } from '../war/Lost.tsx';
import { Pause } from '../war/Pause.tsx';
import { Scores } from '../war/Scores.tsx';
import { Watch } from '../war/Watch.tsx';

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
      {s.scoreboard && !s.escOpen && <Scores game={game} />}
      {game.life.ride.on && <Watch game={game} />}
      <Lost game={game} />
      {s.escOpen && <Pause game={game} onResume={() => game.resume()} />}
    </>
  );
}
