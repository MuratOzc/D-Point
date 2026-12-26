import { useEffect, useId, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { UiSound } from '../sound/index.ts';
import type { Spam } from '../core/types/input.ts';
import type { Team, VehicleClass } from '../core/types/ids.ts';
import type { Game } from '../play/Game.ts';
import { CLASS_MARK } from '../play/hud/glyphs.ts';
import { store, waitS, type ClientState } from '../play/store.ts';

export const useStore = (): ClientState => useSyncExternalStore(store.subscribe, store.get);
export function useTick(hz: number): number {
  const [n, set] = useState(0);
  useEffect(() => { const t = setInterval(() => set((x) => x + 1), 1000 / hz); return () => clearInterval(t); }, [hz]);
  return n;
}
export function useWait(what: Spam): number {
  const ms = (useStore().waits[what] ?? 0) - performance.now(), [, look] = useState(0);
  useEffect(() => { if (ms <= 0) return; const t = setTimeout(() => look((n) => n + 1), ms % 1000); return () => clearTimeout(t); });
  return waitS(what);
}
let sound: ((s: UiSound) => void) | null = null;
export const bindSound = (g: Game): void => { sound = (s) => g.audio.ui(s); };
export const uiSound = (s: UiSound): void => sound?.(s);

export function Btn({ children, onClick, kind = 'plain', disabled, title, className = '' }: { children: ReactNode; onClick: () => void; kind?: 'plain' | 'go' | 'line'; disabled?: boolean; title?: string; className?: string }) {
  return (
    <button type="button" className={`btn btn-${kind} ${className}`} disabled={disabled} title={title} onMouseEnter={() => uiSound('hover')} onClick={() => { uiSound('click'); onClick(); }}>{children}</button>
  );
}
export function OneOf({ of, show, className = 'note' }: { of: readonly string[]; show: string; className?: string }) {
  return <span className={`one-of ${className}`}><span>{show}</span>{of.map((t) => <span key={t} aria-hidden="true">{t}</span>)}</span>;
}
export function Choice<T extends string>({ label, value, options, onChange, wide, off }: { label: string; value: T; options: { id: T; name: string; note?: string; off?: boolean }[]; onChange: (v: T) => void; wide?: boolean; off?: string | false }) {
  const id = useId(), notes = options.flatMap((o) => o.note ?? []), note = off || options.find((o) => o.id === value)?.note;
  return (
    <fieldset className={`choice ${wide ? 'choice-wide' : ''} ${off ? 'off' : ''}`} disabled={!!off}>
      <legend>{label}</legend>
      <div className="choice-row">
        {options.map((o) => (
          <label key={o.id} className={o.off ? 'no' : o.id === value && !off ? 'on' : ''}>
            <input type="radio" disabled={o.off} name={id} checked={o.id === value} onChange={() => { uiSound('tab'); onChange(o.id); }} />
            <span>{o.name}</span>
          </label>
        ))}
      </div>
      {note && <OneOf of={notes} show={note} />}
    </fieldset>
  );
}
export function Slider({ label, value, min, max, step, show, onChange, note }: { label: string; value: number; min: number; max: number; step: number; show: (v: number) => string; onChange: (v: number) => void; note?: string }) {
  const f = (value - min) / (max - min);
  return (
    <label className="slider">
      <span className="slider-head"><span>{label}</span><output>{show(value)}</output></span>
      <input type="range" min={min} max={max} step={step} value={value} style={{ '--f': f } as React.CSSProperties} onChange={(e) => onChange(Number(e.target.value))} />
      {note && <span className="note">{note}</span>}
    </label>
  );
}
export function Toggle({ label, value, onChange, off }: { label: string; value: boolean; onChange: (v: boolean) => void; off?: boolean }) {
  return (
    <label className={`toggle ${off ? 'off' : ''}`}>
      <span>{label}</span>
      <input type="checkbox" checked={value} disabled={off} onChange={(e) => { uiSound('click'); onChange(e.target.checked); }} />
      <i aria-hidden="true">{value ? 'On' : 'Off'}</i>
    </label>
  );
}
export function Mark({ cls, className = '' }: { cls: VehicleClass; className?: string }) {
  const m = CLASS_MARK[cls];
  return <svg className={`mark ${className}`} viewBox="0 0 24 24" aria-hidden="true">{m.solid && <path d={m.solid} fill="currentColor" />}<path d={m.d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>;
}
export const TEAM_NAME: Record<Team, string> = { blue: 'Blue', red: 'Red' };
export function Head({ title, onBack, due, children }: { title: string; onBack?: () => void; due?: string | false; children?: ReactNode }) {
  return (
    <header className="head">
      {onBack && <button type="button" className={`back ${due ? 'due' : ''}`} onClick={() => { uiSound('back'); onBack(); }}><svg viewBox="0 0 24 12" aria-hidden="true"><path d="M8 1 2 6l6 5M2 6h21" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>{due || 'Back'}</button>}
      <h1>{title}</h1>
      {children}
    </header>
  );
}
export function useEscape(f: () => void): void {
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === 'Escape') f(); };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  });
}
export function copyText(text: string): boolean {
  const from = document.activeElement, box = document.createElement('textarea');
  box.value = text;
  box.readOnly = true;
  box.style.cssText = 'position:fixed;opacity:0';
  document.body.append(box);
  box.select();
  const ok = document.execCommand('copy');
  box.remove();
  if (from instanceof HTMLElement) from.focus();
  return ok;
}
