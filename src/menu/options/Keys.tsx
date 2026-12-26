import { useCallback, useEffect, useState } from 'react';
import type { Game } from '../../play/Game.ts';
import { ACTIONS, SLOTS, assign, codeLabel, codeOf, codesOf, detailOf, graspOf, isChanged, noChoice, restore, rivals, type ActionId, type Grasp, type KeyChoice, type KeySeat, type Realm, type Use } from '../../play/input/keys.ts';
import { Choice, uiSound, useStore } from '../parts.tsx';
import './keys.css';

type Tab = Realm | 'rotor';
const TABS: { id: Tab; name: string }[] = [{ id: 'ground', name: 'Ground vehicles' }, { id: 'air', name: 'Aircraft' }, { id: 'rotor', name: 'Helicopters' }, { id: 'common', name: 'In any vehicle' }];
const REALM_NOTE = { ground: '', air: ' in aircraft', common: ' in any vehicle' };
const GRASPS: { id: Grasp; name: string }[] = [{ id: 'hold', name: 'Hold' }, { id: 'toggle', name: 'Toggle' }];
export const asking = { on: false };

/** The click that was chosen as a key must not also press what lies under the pointer. */
function eatClick() {
  const stop = new AbortController(), eat = (e: Event) => { e.preventDefault(); e.stopImmediatePropagation(); };
  for (const t of ['mouseup', 'click', 'auxclick', 'contextmenu']) addEventListener(t, (e) => { eat(e); if (t === 'mouseup') setTimeout(() => stop.abort(), 60); }, { capture: true, signal: stop.signal });
}
function useAsk(on: boolean, take: (code: string | null) => void) {
  useEffect(() => {
    if (!on) return;
    const stop = new AbortController(), o = { capture: true, passive: false, signal: stop.signal };
    let ctrl = 0;
    asking.on = true;
    const got = (e: Event) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      const code = codeOf(e);
      if (!code || (e instanceof KeyboardEvent && e.repeat)) return;
      clearTimeout(ctrl);
      if (code === 'ControlLeft') { ctrl = window.setTimeout(() => take(code), 40); return; }
      if (e.type === 'mousedown') eatClick();
      take(code === 'Escape' ? null : code);
    };
    for (const t of ['keydown', 'mousedown', 'wheel']) addEventListener(t, got, o);
    const leave = () => take(null);
    addEventListener('blur', leave, o);
    return () => { stop.abort(); clearTimeout(ctrl); asking.on = false; };
  }, [on, take]);
}

interface Told { text: string; before: KeyChoice | null; }
export function KeysPage({ game, kind }: { game: Game; kind: Realm }) {
  const { settings } = useStore(), { keys } = settings, [tab, setTab] = useState<Tab>(kind), realm = tab === 'rotor' ? 'air' : tab, [ask, setAsk] = useState<{ id: ActionId; slot: number } | null>(null), [told, setTold] = useState<Told | null>(null);
  const wordsOf = (u: Use) => (tab === 'rotor' && u.rotor) || u.text;
  const quote = (s: KeySeat) => `"${wordsOf(detailOf(s))}"${s.realm === realm ? '' : REALM_NOTE[s.realm]}`;
  const say = (did: string, next: KeyChoice, lost: KeySeat[], more = '') => {
    const names = lost.map((l) => `${quote(l)} ${codesOf(l.id, l.realm, next).length ? 'has lost it' : 'has lost it and is on no key now'}`);
    setTold({ text: `${[did, ...names].join('. ')}.${more}`, before: keys });
    game.setSettings({ keys: next });
  };
  const take = useCallback((code: string | null) => {
    setAsk(null);
    if (!ask || code === null) return;
    uiSound('click');
    const r = assign(keys, { realm, id: ask.id }, ask.slot, code);
    say(`${codeLabel(code)} is now ${quote({ realm, id: ask.id })}`, r.keys, r.lost, code.startsWith('Control') ? ' Careful: outside full screen the browser closes the page on Ctrl and W.' : '');
  }, [ask, keys, realm]);
  useAsk(ask !== null, take);
  const grasp = (id: ActionId, how: Grasp) => { uiSound('tab'); game.setSettings({ grasps: { ...settings.grasps, [id]: how } }); };
  const rows = ACTIONS.filter((a) => a[realm] && !(tab === 'rotor' && a[realm].rotor === null)), groups = [...new Set(rows.map((a) => a[realm]!.group))];
  const untouched = Object.values(keys).every((r) => !Object.keys(r).length) && !Object.keys(settings.grasps).length;
  return (
    <div className="keys-page">
      <header>
        <Choice label="Keys for" value={tab} options={TABS} onChange={(t) => { setAsk(null); setTold(null); setTab(t); }} wide />
        <button type="button" className="btn btn-line" disabled={untouched} onClick={() => { uiSound('back'); setTold({ text: 'Every key is back where the game had it.', before: keys }); game.setSettings({ keys: noChoice(), grasps: {} }); }}>Everything back to default</button>
        <p className={`keys-told ${ask ? 'asks' : ''}`} role="status">
          {ask ? 'Press a key or a mouse button, or turn the wheel. Shift, Alt and Ctrl count on their own. Esc keeps it as it was.' : told ? told.text : tab === 'rotor' ? 'The mouse points the nose: down to fly ahead, up to brake. The keys are the same ones as in aircraft, so a change counts for both.' : 'Click a key to change it. Esc always opens and closes the menu.'}
          {!ask && told?.before && <button type="button" onClick={() => { uiSound('back'); game.setSettings({ keys: told.before! }); setTold(null); }}>Undo</button>}
        </p>
      </header>
      <div className="keys-list"><div>
        {groups.map((g) => (
          <section key={g}>
            <h3>{g}</h3>
            <ul>{rows.filter((a) => a[realm]!.group === g).map((a) => {
              const use = a[realm]!, words = wordsOf(use), codes = codesOf(a.id, realm), seat = { realm, id: a.id };
              const clash = [...new Set(codes.flatMap((c) => rivals(keys, seat, c)).map(quote))];
              return (
                <li key={a.id} className={codes.length ? '' : 'none'} data-action={a.id}>
                  <div><span>{words.replace(' %', '\u00a0%')}</span>{use.held && <small>Hold the key</small>}{!codes.length && <small className="bad">On no key</small>}{clash.length > 0 && <small className="bad">Same key as {clash.join(' and ')}</small>}</div>
                  {use.grasp && <span className="grasp" role="radiogroup" aria-label={`${words}: hold or toggle`}>{GRASPS.map((o) => <button key={o.id} type="button" role="radio" aria-checked={graspOf(a.id) === o.id} onClick={() => grasp(a.id, o.id)}>{o.name}</button>)}</span>}
                  {Array.from({ length: SLOTS }, (_, i) => {
                    const on = ask?.id === a.id && ask.slot === i, code = codes[i];
                    return (
                      <span key={i} style={{ gridColumn: 4 + i }} className={`slot ${on ? 'on' : ''} ${code ? '' : 'vacant'}`}>
                        <button type="button" aria-label={`${words}, ${i ? 'second key' : 'key'}: ${code ? codeLabel(code) : 'none'}`} onClick={() => { uiSound('click'); setTold(null); setAsk({ id: a.id, slot: i }); }}>{on ? 'Press a key' : code ? codeLabel(code) : '+'}</button>
                        {code && !on && <button type="button" className="off" title="Take this key off" aria-label={`Take ${codeLabel(code)} off`} onClick={() => { uiSound('back'); say(`${codeLabel(code)} is free`, assign(keys, seat, i, null).keys, []); }}>×</button>}
                      </span>
                    );
                  })}
                  <button type="button" className="back-one" title="Back to default" aria-label={`${words}: back to default`} disabled={!isChanged(keys, seat)} onClick={() => { uiSound('back'); const r = restore(keys, seat); say(`${quote(seat)} is back to default`, r.keys, r.lost); }}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3v4h4M3.4 7A5.2 5.2 0 1 1 3 9.6" fill="none" stroke="currentColor" strokeWidth="1.7" /></svg></button>
                </li>
              );
            })}</ul>
          </section>
        ))}
      </div></div>
    </div>
  );
}
