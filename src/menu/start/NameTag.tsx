import { useEffect, useRef, useState } from 'react';
import { t } from '../../words/index.ts';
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
    const name = (now.text ?? '').replace(/\s+/g, ' ').trim();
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
  return { now, open, stop, save, named, write: (text: string) => setNow((n) => ({ ...n, text: text.slice(0, MAX) })) };
}
export function NameTag({ of }: { of: ReturnType<typeof useNaming> }) {
  const { callsign } = useStore(), { hand } = useHand(), { text, then } = of.now, field = useRef<HTMLInputElement>(null), pad = hand === 'pad', s = t().start, c = t().common;
  useEffect(() => { if (text === null) return; if (pad) { field.current?.blur(); hands.putOn('l-ok'); } else { field.current?.focus({ preventScroll: true }); field.current?.select(); } }, [text === null, pad]);
  if (text === null) return <Field k="name" press loose className="name sh" onPick={() => of.open()} label={s.yourName}><span>{callsign ? shown(callsign) : s.yourName}</span><Icon name="pen" />{pad && <Key k="" p="Y" />}</Field>;
  const add = (ch: string) => of.write(text + (/[A-Z]/.test(ch) && text && !/[ _.-]$/.test(text) ? ch.toLowerCase() : ch));
  return (
    <>
      <div className="name edit">
        <input ref={field} value={text} maxLength={MAX} spellCheck={false} autoComplete="off" autoCapitalize="words" enterKeyHint="done" placeholder={s.yourName} aria-label={s.yourName} onChange={(e) => of.write(e.target.value)}
          onKeyDown={(e) => { if (e.nativeEvent.isComposing) return; if (e.key === 'Enter') of.save(); else if (e.key === 'Escape') of.stop(); else return; e.preventDefault(); e.stopPropagation(); }} onBlur={() => { if (!then && !store.get().pad && document.activeElement !== field.current) of.save(); }} />
        {!pad && <button type="button" tabIndex={-1} onPointerDown={(e) => e.preventDefault()} onClick={of.save} aria-label={c.done}>{hand === 'touch' ? <Icon name="check" /> : <Key k="Enter" />}</button>}
      </div>
      {then && <p className="name-need sh">{s.nameNeed}</p>}
      {pad && <div className="letters">{LETTERS.map((ch) => <Opt key={ch} k={`l${ch}`} g="ab" press loose onPick={() => add(ch)}>{ch}</Opt>)}
        <Opt k="l-sp" g="ab" press loose className="w3" onPick={() => add(' ')}>{s.space}</Opt><Opt k="l-del" g="ab" press loose className="w3" onPick={() => of.write(text.slice(0, -1))}>{s.del}</Opt><Opt k="l-ok" g="ab" press loose className="w4" onPick={of.save}>{c.done}</Opt></div>}
    </>
  );
}
