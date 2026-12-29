import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { t } from '../../words/index.ts';
import { useStore } from '../parts.tsx';
import { hands, type Hands, type Place } from './hands.ts';
import { Arrows, PadSign, Turn } from './signs.tsx';

const PHONE_PX = 560, TABLET_PX = 1100, coarse = matchMedia('(pointer: coarse)');
function size(): void { const { classList } = document.documentElement; classList.toggle('ph', Math.min(innerWidth, innerHeight) <= (coarse.matches ? TABLET_PX : PHONE_PX)); }
size();
addEventListener('resize', size);
export function usePhone(): boolean {
  const now = () => document.documentElement.classList.contains('ph'), [ph, set] = useState(now);
  useEffect(() => { const on = () => set(now()); addEventListener('resize', on); return () => removeEventListener('resize', on); }, []);
  return ph;
}
export function useHand(): { hand: 'keys' | 'pad' | 'touch'; ps: boolean } {
  const { pad, touch } = useStore();
  return { hand: pad ? 'pad' : touch ? 'touch' : 'keys', ps: pad === 'ps' };
}

export type Shade = 'l' | 'll' | 'r' | 't' | 'b' | 'a';
export const Shades = ({ of }: { of: string }) => <>{of.split(' ').filter(Boolean).map((s) => <i key={s} className={`shade ${s}`} />)}</>;

/** One whole screen: its shades, its words and what the hands do on it. The screen that came last, or an `over` one, has the hands. */
export function Screen({ name, shades = '', over = false, hints, className = '', children, onKey, ...rest }: Omit<Hands, 'key'> & { name: string; onKey?: Hands['key']; shades?: string; over?: boolean; hints?: readonly Hint[]; className?: string; children?: ReactNode }) {
  const el = useRef<HTMLElement>(null), place = useRef<Place>(null), does: Hands = { ...rest, key: onKey }, [dir] = useState(() => hands.dir);
  useLayoutEffect(() => {
    const p: Place = place.current = { name, over, el: el.current!, does };
    return hands.enter(p);
  }, [name, over]);
  useLayoutEffect(() => { place.current!.does = does; if (hands.now === place.current) hands.refocus(); });
  return (
    <main ref={el} className={`scr s-${name} ${over ? 'over' : ''} ${className}`} data-dir={dir}>
      <Shades of={shades} />
      {children}
      {hints && <Hints of={hints} />}
    </main>
  );
}

export type HintKey = 'dpad' | 'lr' | 'turn' | readonly [key: string, pad: string];
export type Hint = readonly [HintKey, string];
/** A key or a button, whichever the player's hand is on; nothing for a finger. */
export function Key({ k, p = '' }: { k: string; p?: string }) {
  const { hand, ps } = useHand();
  if (hand === 'touch' || !(hand === 'pad' ? p : k)) return null;
  return hand === 'pad' ? <PadSign name={p} ps={ps} /> : <span className="key">{k}</span>;
}
export function Glyph({ of }: { of: HintKey }) {
  const { hand } = useHand(), pad = hand === 'pad';
  if (typeof of !== 'string') return <Key k={of[0]} p={of[1]} />;
  return of === 'turn' ? <Turn pad={pad} /> : <Arrows way={of} pad={pad} />;
}
export function Hints({ of }: { of: readonly Hint[] }) {
  if (useHand().hand === 'touch') return null;
  return <div className="hints sh">{of.map(([k, word]) => <span key={word}><Glyph of={k} />{word}</span>)}</div>;
}

const WAIT_MS = 300;
export function Wait({ on, children }: { on: boolean; children: ReactNode }) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => setLate(true), WAIT_MS);
    return () => { clearTimeout(t); setLate(false); };
  }, [on]);
  return on && late ? <p className="say await" role="status">{children}<i /></p> : null;
}

/** The picture behind a screen; a new one fades over the old one. */
export function Picture({ src, pos, drift = true, style, silent = false }: { src: string; pos?: string; drift?: boolean; style?: CSSProperties; silent?: boolean }) {
  const [layers, setLayers] = useState([src]), [done, setDone] = useState('');
  useEffect(() => {
    let live = true;
    const im = new Image(), show = () => { if (!live) return; setDone(src); setLayers((l) => (l.at(-1) === src ? l : [...l.slice(-1), src])); };
    im.src = src;
    im.decode().then(show, show);
    return () => { live = false; };
  }, [src]);
  return <><div className="pics" style={style}>{layers.map((s) => <i key={s} className={drift ? 'drift' : ''} style={{ backgroundImage: `url(${s})`, backgroundPosition: pos }} />)}</div><Wait on={!silent && done !== src}>{t().start.loadingPicture}</Wait></>;
}
