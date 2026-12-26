import './ask.css';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Head, uiSound } from './parts.tsx';

interface Question { title: string; value: string; max: number; least?: number; hint?: string; confirm: string; digits?: boolean; onDone: (text: string) => void; }

export function Ask({ title, value, max, least = 0, hint, confirm, digits, typing, onDone, onBack }: Question & { typing: boolean; onBack: () => void }) {
  const [text, setText] = useState(value), sheet = useRef<HTMLDivElement>(null), field = useRef<HTMLInputElement>(null), ready = text.trim().length >= least;
  useLayoutEffect(() => {
    if (typing) { field.current!.focus({ preventScroll: true }); field.current!.select(); }
    const view = window.visualViewport, stop = new AbortController(), fit = () => { if (view) Object.assign(sheet.current!.style, { top: `${view.offsetTop}px`, height: `${view.height}px` }); };
    fit();
    for (const t of ['resize', 'scroll']) view?.addEventListener(t, fit, { signal: stop.signal });
    return () => stop.abort();
  }, []);
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onBack(); } };
    addEventListener('keydown', on, true);
    return () => removeEventListener('keydown', on, true);
  });
  return createPortal(
    <div className="ask" ref={sheet} role="dialog" aria-label={title}>
      <form onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); if (ready) onDone(text.trim()); }}>
        <Head title={title} onBack={onBack} />
        <input ref={field} value={text} maxLength={max} placeholder={hint} aria-label={title} spellCheck={false} autoComplete="off" autoCapitalize={digits ? 'off' : 'words'} inputMode={digits ? 'numeric' : 'text'} enterKeyHint={least ? 'go' : 'done'} onChange={(e) => setText(digits ? e.target.value.replace(/\D/g, '') : e.target.value.replace(/\s+/g, ' '))} />
        <button type="submit" className="btn btn-go" disabled={!ready} onClick={() => uiSound('click')}>{confirm}</button>
      </form>
    </div>, document.querySelector('#root')!);
}
export function TouchField({ className = '', label, empty, ...question }: Question & { className?: string; label?: string; empty?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={`${className} typed ${question.value ? '' : 'vacant'}`} aria-label={label ?? question.title} onClick={() => { uiSound('click'); setOpen(true); }}>{question.value || empty}</button>
      {open && <Ask {...question} typing onBack={() => setOpen(false)} onDone={(text) => { setOpen(false); question.onDone(text); }} />}
    </>
  );
}
