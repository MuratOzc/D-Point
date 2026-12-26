import { useEffect, useRef, useState } from 'react';
import type { Game } from '../../play/Game.ts';
import { either } from '../../play/input/pad/layout.ts';
import { store } from '../../play/store.ts';
import { Ask } from '../Ask.tsx';
import { Logo } from '../Brand.tsx';
import { Options } from '../options/Options.tsx';
import { anyName } from '../pad.ts';
import { uiSound, useStore } from '../parts.tsx';

export function Menu({ game, onPage }: { game: Game; onPage: (p: 'solo' | 'hangar') => void }) {
  const s = useStore(), [settings, setSettings] = useState(false), [need, setNeed] = useState(false), [ask, setAsk] = useState<{ typing: boolean; confirm: string; then: () => void } | null>(null), field = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!store.get().callsign && !store.get().touch) field.current?.focus(); }, []);
  const go = (f: () => void, name: string) => () => {
    if (s.pad && !store.get().callsign.trim()) store.set({ callsign: anyName() });
    if (store.get().callsign.trim().length < 2) { if (store.get().touch) { setAsk({ typing: false, confirm: name, then: f }); return; } setNeed(true); uiSound('error'); field.current?.focus(); return; }
    store.set({ callsign: store.get().callsign.trim() });
    f();
  };
  const online = go(() => game.goOnline(), 'Play online'), items = [
    { name: 'Play online', act: online },
    { name: 'Solo battle', act: go(() => onPage('solo'), 'Solo battle') },
    { name: 'Vehicles', act: () => onPage('hangar') },
    { name: 'Settings', act: () => setSettings(true) },
  ];
  if (settings) return <Options game={game} kind="ground" onBack={() => setSettings(false)} />;
  return (
    <main className="menu">
      <h1><Logo /></h1>
      <div className="menu-row">
        <nav>{items.map((i) => <button key={i.name} type="button" onMouseEnter={() => uiSound('hover')} onClick={() => { uiSound('click'); i.act(); }}>{i.name}</button>)}</nav>
        {s.touch ? <div className="callsign"><span>{s.callsign ? 'Playing as' : 'Your name'}</span><button type="button" className={`typed ${s.callsign ? '' : 'vacant'}`} onClick={() => { uiSound('click'); setAsk({ typing: true, confirm: 'Done', then: () => {} }); }}>{s.callsign || 'Tap to type'}</button></div> : <label className={`callsign ${need ? 'bad' : ''}`}>
          <span>{need ? 'Two letters or more, please' : s.callsign ? 'Playing as' : 'Your name'}</span>
          <input ref={field} value={s.callsign} maxLength={18} spellCheck={false} autoComplete="off" placeholder={s.pad ? `Press ${either('', 'A')} for one` : 'Type it here'} onChange={(e) => { setNeed(false); store.set({ callsign: e.target.value.replace(/\s+/g, ' ') }); }} onKeyDown={(e) => { if (e.key === 'Enter') online(); }} />
        </label>}
      </div>
      {ask && <Ask title="What should your team call you?" value={s.callsign} max={18} least={2} hint="Your name, two letters or more" confirm={ask.confirm} typing={ask.typing} onBack={() => setAsk(null)} onDone={(callsign) => { store.set({ callsign }); setAsk(null); ask.then(); }} />}
    </main>
  );
}
