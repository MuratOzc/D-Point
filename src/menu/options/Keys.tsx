import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { Game } from '../../play/Game.ts';
import { ACTIONS, codeOf, codesOf, detailOf, rivals, type ActionId, type Grasp, type KeyChoice, type KeySeat, type Realm, type Use } from '../../play/input/keys.ts';
import type { Settings } from '../../play/store.ts';
import { Choice, uiSound, useStore } from '../parts.tsx';
import { keyboard, type Device } from './devices.ts';
import './keys.css';

export type Tab = Realm | 'rotor';
const TABS: { id: Tab; name: string }[] = [{ id: 'ground', name: 'Ground vehicles' }, { id: 'air', name: 'Aircraft' }, { id: 'rotor', name: 'Helicopters' }, { id: 'common', name: 'In any vehicle' }];
const REALM_NOTE = { ground: '', air: ' in aircraft', common: ' in any vehicle' };
const GRASPS: { id: Grasp; name: string }[] = [{ id: 'hold', name: 'Hold' }, { id: 'toggle', name: 'Toggle' }];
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
    asking.on = true;
    const got = (e: Event) => {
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
    const leave = () => take(null);
    addEventListener('blur', leave, o);
    return () => { stop.abort(); clearTimeout(ctrl); asking.on = false; };
  }, [on, take, mine]);
}

interface Told { text: string; before: KeyChoice | null; }
export function KeysPage({ game, kind, device = keyboard, children }: { game: Game; kind: Realm; device?: (game: Game, s: Settings) => Device; children?: (tab: Tab) => ReactNode }) {
  const { settings } = useStore(), dev = device(game, settings), { table, noun, words: named } = dev, [tab, setTab] = useState<Tab>(kind), realm = tab === 'rotor' ? 'air' : tab, [ask, setAsk] = useState<{ id: ActionId; slot: number } | null>(null), [told, setTold] = useState<Told | null>(null);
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
  const grasp = (id: ActionId, how: Grasp) => { uiSound('tab'); dev.grasp(id, how); };
  const rows = ACTIONS.filter((a) => a[realm] && !(tab === 'rotor' && a[realm].rotor === null)), groups = [...new Set(rows.map((a) => a[realm]!.group))];
  return (
    <div className={`keys-page keys-${noun}s`}>
      <header>
        <Choice label={noun === 'key' ? 'Keys for' : 'Buttons for'} value={tab} options={TABS} onChange={(t) => { setAsk(null); setTold(null); setTab(t); }} wide />
        <button type="button" className="btn btn-line" disabled={dev.untouched} onClick={() => { uiSound('back'); setTold({ text: `Every ${noun} is back where the game had it.`, before: dev.saved }); dev.clear(); }}>Everything back to default</button>
        <p className={`keys-told ${ask ? 'asks' : ''}`} role="status">
          {ask ? dev.asks : told ? told.text : dev.hint(tab)}
          {!ask && told?.before && <button type="button" onClick={() => { uiSound('back'); dev.save(told.before!); setTold(null); }}>Undo</button>}
        </p>
      </header>
      {children?.(tab)}
      <div className="keys-list"><div>
        {groups.map((g) => (
          <section key={g}>
            <h3>{g}</h3>
            <ul>{rows.filter((a) => a[realm]!.group === g).map((a) => {
              const use = a[realm]!, words = wordsOf(use), codes = codesOf(a.id, realm, table), seat = { realm, id: a.id };
              const clash = [...new Set(codes.flatMap((c) => rivals(table, seat, c)).map(quote))];
              return (
                <li key={a.id} className={codes.length ? '' : 'none'} data-action={a.id}>
                  <div><span>{words.replace(' %', '\u00a0%')}</span>{use.held && <small>Hold the {noun}</small>}{!codes.length && <small className={noun === 'key' ? 'bad' : ''}>On no {noun}</small>}{clash.length > 0 && <small className="bad">Same {noun} as {clash.join(' and ')}</small>}</div>
                  {use.grasp && <span className="grasp" role="radiogroup" aria-label={`${words}: hold or toggle`}>{GRASPS.map((o) => <button key={o.id} type="button" role="radio" aria-checked={dev.graspOf(a.id) === o.id} onClick={() => grasp(a.id, o.id)}>{o.name}</button>)}</span>}
                  {Array.from({ length: dev.slots }, (_, i) => {
                    const on = ask?.id === a.id && ask.slot === i, code = codes[i];
                    return (
                      <span key={i} style={{ gridColumn: 4 + i }} className={`slot ${on ? 'on' : ''} ${code ? '' : 'vacant'}`}>
                        <button type="button" aria-label={`${words}, ${i ? `second ${noun}` : noun}: ${code ? named(code) : 'none'}`} onClick={() => { uiSound('click'); setTold(null); setAsk({ id: a.id, slot: i }); }}>{on ? `Press a ${noun}` : code ? dev.label(code) : '+'}</button>
                        {code && !on && <button type="button" className="off" title={`Take this ${noun} off`} aria-label={`Take ${named(code)} off`} onClick={() => { uiSound('back'); say(`${named(code)} is free`, dev.assign(seat, i, null).keys, []); }}>×</button>}
                      </span>
                    );
                  })}
                  <button type="button" className="back-one" title="Back to default" aria-label={`${words}: back to default`} disabled={!dev.changed(seat)} onClick={() => { uiSound('back'); const r = dev.restore(seat); say(`${quote(seat)} is back to default`, r.keys, r.lost); }}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3v4h4M3.4 7A5.2 5.2 0 1 1 3 9.6" fill="none" stroke="currentColor" strokeWidth="1.7" /></svg></button>
                </li>
              );
            })}</ul>
          </section>
        ))}
      </div></div>
    </div>
  );
}
