import { useEffect, useRef, useState } from 'react';
import { Field, Icon, Key, Opt, hands, useHand } from '../look/parts.tsx';
import { shown, store } from '../../play/store.ts';
import { uiSound, useStore } from '../parts.tsx';

const MAX = 18, LEAST = 2, NAMES = ['Gunner', 'Driver', 'Pilot', 'Loader', 'Scout', 'Ranger'];
const LETTERS = [...'1234567890QWERTYUIOPASDFGHJKL_ZXCVBNM-.\''];
/** A name for a player who has no keyboard at hand. */
export const anyName = (): string => `${NAMES[Math.floor(Math.random() * NAMES.length)]} ${100 + Math.floor(Math.random() * 900)}`;

export interface Naming { text: string | null; then?: () => void; }
/** What a screen with a name on it needs: whether the name is being written, and a door that only opens with one. */
export function useNaming() {
  const [now, setNow] = useState<Naming>({ text: null }), { pad } = useStore();
  const open = (then?: () => void) => setNow({ text: store.get().callsign, then });
  const stop = () => { setNow({ text: null }); hands.putOn('name'); };
  const save = () => {
    const name = (now.text ?? '').trim();
    if (name.length < LEAST) { if (name || now.then) uiSound('error'); if (!now.then) stop(); return; }
    store.set({ callsign: name });
    stop();
    now.then?.();
  };
  const named = (go: () => void) => () => {
    if (pad && !store.get().callsign.trim()) store.set({ callsign: anyName() });
    if (store.get().callsign.trim().length < LEAST) { hands.dir = 0; open(go); return; }
    go();
  };
  return { now, open, stop, save, named, write: (text: string) => setNow((n) => ({ ...n, text: text.replace(/\s+/g, ' ').slice(0, MAX) })) };
}
export function NameTag({ of }: { of: ReturnType<typeof useNaming> }) {
  const { callsign } = useStore(), { hand } = useHand(), { text, then } = of.now, field = useRef<HTMLInputElement>(null), pad = hand === 'pad';
  useEffect(() => { if (text === null) return; if (pad) { field.current?.blur(); hands.putOn('l-ok'); } else { field.current?.focus({ preventScroll: true }); field.current?.select(); } }, [text === null, pad]);
  if (text === null) return <Field k="name" press loose className="name sh" onPick={() => of.open()} label="Your name"><span>{callsign ? shown(callsign) : 'Your name'}</span><Icon name="pen" />{pad && <Key k="" p="Y" />}</Field>;
  const add = (c: string) => of.write(text + (/[A-Z]/.test(c) && text && !/[ _.-]$/.test(text) ? c.toLowerCase() : c));
  return (
    <>
      <div className="name edit">
        <input ref={field} value={text} maxLength={MAX} spellCheck={false} autoComplete="off" autoCapitalize="words" enterKeyHint="done" placeholder="Your name" aria-label="Your name" onChange={(e) => of.write(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') of.save(); else if (e.key === 'Escape') of.stop(); else return; e.preventDefault(); e.stopPropagation(); }} onBlur={() => { if (!then && !store.get().pad) of.save(); }} />
        {!pad && <button type="button" tabIndex={-1} onPointerDown={(e) => e.preventDefault()} onClick={of.save} aria-label="Done">{hand === 'touch' ? <Icon name="check" /> : <Key k="Enter" />}</button>}
      </div>
      {then && <p className="name-need sh">Two letters or more, then on you go.</p>}
      {pad && <div className="letters">{LETTERS.map((c) => <Opt key={c} k={`l${c}`} g="ab" press loose onPick={() => add(c)}>{c}</Opt>)}
        <Opt k="l-sp" g="ab" press loose className="w3" onPick={() => add(' ')}>Space</Opt><Opt k="l-del" g="ab" press loose className="w3" onPick={() => of.write(text.slice(0, -1))}>Delete</Opt><Opt k="l-ok" g="ab" press loose className="w4" onPick={of.save}>Done</Opt></div>}
    </>
  );
}
