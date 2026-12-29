import type { CSSProperties, ReactNode } from 'react';
import { t } from '../../words/index.ts';
import { uiSound } from '../parts.tsx';
import { hands, type Acts } from './hands.ts';
import { Icon } from './signs.tsx';
import { Key, Screen, useHand } from './Screen.tsx';

export { Glyph, Hints, Key, Picture, Screen, Shades, Wait, useHand, usePhone, type Hint, type HintKey } from './Screen.tsx';
export { Icon, KindIcon, Man, kindGroup, kindName, kindOf, type Kind, type Sign } from './signs.tsx';
export { hands } from './hands.ts';

interface FieldProps extends Acts {
  /** A name of its own on this screen: the frame keeps to it. */
  k: string;
  /** Its group: moving into a group lands on the chosen one. */
  g?: string;
  on?: boolean; off?: boolean;
  /** A button of its own: moving onto it does nothing, Enter presses it. */
  press?: boolean;
  /** Moving onto it does not choose it, only a press does. */
  still?: boolean;
  bare?: boolean; seq?: boolean; grid?: boolean; loose?: boolean;
  onPick?: () => void;
  className?: string; style?: CSSProperties; label?: string; title?: string; children?: ReactNode;
}
const flag = (on: boolean | undefined) => (on ? '' : undefined);
/** Anything the frame can stand on. */
export function Field({ k, g, on, off, press, still, bare, seq, grid, loose, lr, slide, onPick, className = '', style, label, title, children }: FieldProps) {
  const pick = (detail: number) => {
    if (off) return;
    if (on && !press) { if (detail === 2) hands.board(); return; }
    if (onPick) uiSound(press ? 'click' : 'tab');
    onPick?.();
  };
  return (
    <button type="button" tabIndex={-1} className={`${className} ${on ? 'on' : ''}`} style={style} aria-label={label} title={title} aria-pressed={press ? undefined : !!on} aria-disabled={off || undefined}
      ref={(n) => { if (n) hands.acts.set(n, { lr, slide }); }}
      data-f="" data-k={k} data-g={g} data-off={flag(off)} data-press={flag(press)} data-live={still ? '0' : undefined} data-bare={flag(bare)} data-seq={flag(seq)} data-grid={flag(grid)} data-loose={flag(loose)} data-lr={flag(!!lr)}
      onClick={(e) => { if (!(e.target as Element).closest('[data-slide]')) pick(e.detail); }}>{children}</button>
  );
}
export const Opt = (p: FieldProps) => <Field {...p} className={`opt ${p.className ?? ''}`} />;

/** The board: with `onGo` a button of its own, without it the one the screen names in `board`. */
export function Board({ children, onGo, off, k = 'board', keys = 'Enter', pad = 'X', style, className = '' }: { children: ReactNode; onGo?: () => void; off?: boolean; k?: string; keys?: string; pad?: string; style?: CSSProperties; className?: string }) {
  const go = () => { if (off) return; if (!onGo) { hands.board(); return; } uiSound('click'); hands.dir = 1; onGo(); };
  return <button type="button" tabIndex={-1} className={`onward ${className}`} style={style} data-f="" data-board="" data-k={k} data-off={flag(off)} data-press={flag(!!onGo)} aria-disabled={off || undefined} onClick={go}><i /><span>{children}</span>{!off && <Key k={keys} p={pad} />}</button>;
}
export function Back({ children, aside }: { children?: ReactNode; aside?: boolean }) {
  const { hand } = useHand();
  return <button type="button" tabIndex={-1} className="backward" data-f={flag(!aside)} data-press="" data-bare="" data-k="back" onClick={() => hands.back()}>{hand === 'touch' ? <Icon name="back" /> : <Key k="Esc" p="B" />}<span>{children ?? t().common.back}</span></button>;
}
export const Title = ({ children }: { children: ReactNode }) => <h1 className="title sh">{children}</h1>;
export const Top = ({ title, back }: { title: string; back?: ReactNode }) => <><Back>{back}</Back><Title>{title}</Title></>;

export interface Choice<T extends string | number> { id: T; name: ReactNode; label?: string; wide?: number; gap?: boolean; off?: boolean; }
interface Choices<T extends string | number> { g: string; of: readonly Choice<T>[]; value: T | null; onPick: (id: T) => void; className?: string; style?: CSSProperties; }
export function Seg<T extends string | number>({ g, of, value, onPick, className = '', style }: Choices<T>) {
  return <div className={`seg ${className}`} style={style} role="group">{of.map((o) => <Opt key={o.id} k={`${g}-${o.id}`} g={g} on={o.id === value} off={o.off} label={o.label} style={o.wide ? { flex: o.wide } : undefined} onPick={() => onPick(o.id)}>{o.name}</Opt>)}</div>;
}
export function Tabs<T extends string | number>({ g, of, value, onPick, className = '', style, keys }: Choices<T> & { keys?: readonly [before: string, padBefore: string, after: string, padAfter: string] }) {
  return (
    <div className={`tabs ${className}`} style={style} role="group">
      {keys && <Key k={keys[0]} p={keys[1]} />}
      {of.map((o) => <Field key={o.id} className={`tab ${o.gap ? 'gap' : ''}`} k={`${g}-${o.id}`} g={g} on={o.id === value} off={o.off} label={o.label} onPick={() => onPick(o.id)}>{o.name}</Field>)}
      {keys && <Key k={keys[2]} p={keys[3]} />}
    </div>
  );
}
/** A line with a handle; `at` and what `onSlide` gets go from 0 to 1. */
export function Notch({ at, steps = 0, onSlide }: { at: number; steps?: number; onSlide: (f: number) => void }) {
  return (
    <span className="notch" data-slide="" ref={(n) => { if (n) hands.acts.set(n, { slide: onSlide }); }}>
      <i style={{ width: `${at * 100}%` }} />
      {steps > 1 && steps < 9 && Array.from({ length: steps }, (_, i) => <u key={i} style={{ left: `${(i / (steps - 1)) * 100}%` }} />)}
      <b style={{ left: `${at * 100}%` }} />
    </span>
  );
}
export const Pin = ({ of, side = '' }: { of: string; side?: 'us' | 'them' | '' }) => <span className={`pin ${side}`}>{of}</span>;

export interface SignWord { id: string; name: string; onGo: () => void; }
/** The large words of the main menu and of the pause: the board slides to the one under the hand. Give the screen `live={false}`. */
export const Signs = ({ of, style }: { of: readonly SignWord[]; style?: CSSProperties }) => (
  <div className="signs" style={style}>
    <div className="plate"><i /><Key k="Enter" p="A" /></div>
    {of.map((s) => <button key={s.id} type="button" tabIndex={-1} className="sh" data-f="" data-press="" data-bare="" data-k={s.id} onClick={() => { uiSound('click'); hands.dir = 1; s.onGo(); }}>{s.name}</button>)}
  </div>
);
/** Asks before something that cannot be taken back. */
export const Sure = ({ title, note, yes, no, onYes, onNo }: { title: string; note?: ReactNode; yes: string; no?: string; onYes: () => void; onNo: () => void }) => (
  <Screen name="sure" over shades="a" live={false} back={onNo} first='[data-k="no"]'>
    <div className="sure"><h1 className="sh">{title}</h1>{note && <p className="note">{note}</p>}<Signs of={[{ id: 'no', name: no ?? t().common.stay, onGo: onNo }, { id: 'yes', name: yes, onGo: onYes }]} style={{ position: 'relative', left: 0 }} /></div>
  </Screen>
);
