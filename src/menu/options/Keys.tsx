import { useCallback, useEffect, useState } from 'react';
import type { Game } from '../../play/Game.ts';
import { ACTIONS, codeOf, codesOf, detailOf, rivals, type ActionId, type KeyChoice, type KeySeat, type Realm, type Use } from '../../play/input/keys.ts';
import { Field, Opt, hands } from '../look/parts.tsx';
import { uiSound, useStore } from '../parts.tsx';
import { controller, keyboard, type Device } from './devices.ts';
import { shortName } from './short.ts';

export type Tab = Realm | 'rotor';
const REALM_NOTE = { ground: '', air: ' in aircraft', common: ' in any vehicle' };
export const asking = { on: false };

/** The click that was chosen as a key must not also press what lies under the pointer. */
function eatClick() {
  const stop = new AbortController(), eat = (e: Event) => { e.preventDefault(); e.stopImmediatePropagation(); };
  for (const t of ['mouseup', 'click', 'auxclick', 'contextmenu']) addEventListener(t, (e) => { eat(e); if (t === 'mouseup') setTimeout(() => stop.abort(), 60); }, { capture: true, signal: stop.signal });
}
function useAsk(on: boolean, take: (code: string | null) => void, mine: Device['mine']) {
  useEffect(() => {
    if (!on) return;
    const stop = new AbortController(), o = { capture: true, passive: false, signal: stop.signal };
    let ctrl = 0;
    asking.on = hands.asleep = true;
    const got = (e: Event) => {
      if ((e.target as Element | null)?.closest?.('[data-nokey]')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const code = codeOf(e);
      if (!code || (e instanceof KeyboardEvent && e.repeat) || (code !== 'Escape' && !mine(code))) return;
      clearTimeout(ctrl);
      if (code === 'ControlLeft') { ctrl = window.setTimeout(() => take(code), 40); return; }
      if (e.type === 'mousedown') eatClick();
      take(code === 'Escape' ? null : code);
    };
    for (const t of ['keydown', 'mousedown', 'wheel']) addEventListener(t, got, o);
    const leave = (e: Event) => { if (e.target === window) take(null); };
    addEventListener('blur', leave, o);
    return () => { stop.abort(); clearTimeout(ctrl); asking.on = hands.asleep = false; };
  }, [on, take, mine]);
}

interface Told { text: string; before: KeyChoice | null; }
export function KeysPage({ game, tab, pad }: { game: Game; tab: Tab; pad: boolean }) {
  const { settings } = useStore(), dev = (pad ? controller : keyboard)(game, settings), { table, noun, words: named } = dev, realm = tab === 'rotor' ? 'air' : tab, [ask, setAsk] = useState<{ id: ActionId; slot: number } | null>(null), [told, setTold] = useState<Told | null>(null);
  const wordsOf = (u: Use) => (tab === 'rotor' && u.rotor) || u.text;
  const quote = (s: KeySeat) => `"${wordsOf(detailOf(s))}"${s.realm === realm ? '' : REALM_NOTE[s.realm]}`;
  const say = (did: string, next: KeyChoice, lost: KeySeat[], more = '') => {
    const names = lost.map((l) => `${quote(l)} ${codesOf(l.id, l.realm, next).length && dev.slots > 1 ? 'has lost it' : `has lost it and is on no ${noun} now`}`);
    setTold({ text: `${[did, ...names].join('. ')}.${more}`, before: dev.saved });
    dev.save(next);
  };
  const take = useCallback((code: string | null) => {
    setAsk(null);
    if (!ask || code === null) return;
    uiSound('click');
    const r = dev.assign({ realm, id: ask.id }, ask.slot, code);
    say(`${named(code)} is now ${quote({ realm, id: ask.id })}`, r.keys, r.lost, dev.warn(code));
  }, [ask, dev.saved, realm]);
  useAsk(ask !== null, take, dev.mine);
  useEffect(() => { dev.waiting(ask !== null); return () => dev.waiting(false); }, [ask]);
  const rows = ACTIONS.filter((a) => a[realm] && !(tab === 'rotor' && a[realm].rotor === null)), groups = [...new Set(rows.map((a) => a[realm]!.group))];
  const seat = ask && { realm, id: ask.id }, use = seat && detailOf(seat), code = seat && codesOf(seat.id, realm, table)[ask.slot];
  const off = () => { if (!seat || !code) return; setAsk(null); say(`${named(code)} is free`, dev.assign(seat, ask.slot, null).keys, []); };
  const old = () => { if (!seat) return; setAsk(null); const r = dev.restore(seat); say(`${quote(seat)} is back to default`, r.keys, r.lost); };
  const all = () => { setTold({ text: `Every ${noun} is back where the game had it.`, before: dev.saved }); dev.clear(); };
  return (
    <>
      <div className="told" role="status">
        <p>{ask ? <><b>{use!.where ? `${wordsOf(use!)}, only ${use!.where === 'sight' ? 'in the sight' : 'outside'}` : wordsOf(use!)}</b>{dev.asks}</> : told ? told.text : dev.hint(tab)}</p>
        {ask ? <span data-nokey="">
          {use!.grasp && <button type="button" tabIndex={-1} onClick={() => { uiSound('tab'); dev.grasp(ask.id, dev.graspOf(ask.id) === 'hold' ? 'toggle' : 'hold'); }}>{dev.graspOf(ask.id) === 'hold' ? 'Works while held' : 'Works as a switch'}</button>}
          {code && <button type="button" tabIndex={-1} onClick={off}>Take {named(code)} off</button>}
          {dev.changed(seat!) && <button type="button" tabIndex={-1} onClick={old}>Back to default</button>}
        </span> : <span>
          {told?.before && <Opt k="undo" press onPick={() => { dev.save(told.before!); setTold(null); }}>Undo</Opt>}
          {!dev.untouched && <Opt k="reset" press onPick={all}>Put all {noun}s back</Opt>}
        </span>}
      </div>
      <div className="keys">
        {groups.map((g) => (
          <section key={g}>
            <h2>{g}</h2>
            {rows.filter((a) => a[realm]!.group === g).map((a) => {
              const words = wordsOf(a[realm]!), codes = codesOf(a.id, realm, table), clash = [...new Set(codes.flatMap((c) => rivals(table, { realm, id: a.id }, c)).map(quote))], slots = Math.min(dev.slots, codes.length + 1), choose = (slot: number) => { setTold(null); setAsk({ id: a.id, slot }); };
              return (
                <div key={a.id} className={`kr ${clash.length ? 'bad' : ''}`} data-action={a.id} title={clash.length ? `Same ${noun} as ${clash.join(' and ')}` : words}>
                  <span>{shortName(a.id, tab === 'rotor')}</span>
                  {Array.from({ length: slots }, (_, i) => {
                    const on = ask?.id === a.id && ask.slot === i, c = codes[i];
                    return <Field key={i} k={`${a.id}-${i}`} g={`${g}-${i}`} loose press className={`kc ${on ? 'ask' : ''} ${c ? '' : i ? 'free' : 'none'}`} label={`${words}, ${i ? `second ${noun}` : noun}: ${c ? named(c) : 'none'}`} onPick={() => choose(i)}>{on ? `Press a ${noun}` : c ? dev.label(c) : i ? '+' : 'None'}</Field>;
                  })}
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </>
  );
}
