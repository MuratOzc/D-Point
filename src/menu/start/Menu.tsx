import { useEffect, useRef, useState } from 'react';
import type { Game } from '../../play/Game.ts';
import { either } from '../../play/input/pad/layout.ts';
import { store } from '../../play/store.ts';
import { Logo } from '../Brand.tsx';
import { Options } from '../options/Options.tsx';
import { anyName } from '../pad.ts';
import { uiSound, useStore } from '../parts.tsx';

export function Menu({ game, onPage }: { game: Game; onPage: (p: 'solo' | 'hangar') => void }) {
  const s = useStore(), [settings, setSettings] = useState(false), [need, setNeed] = useState(false), field = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!store.get().callsign) field.current?.focus(); }, []);
  const go = (f: () => void) => () => {
    if (s.pad && !store.get().callsign.trim()) store.set({ callsign: anyName() });
    if (store.get().callsign.trim().length < 2) { setNeed(true); uiSound('error'); field.current?.focus(); return; }
    store.set({ callsign: store.get().callsign.trim() });
    f();
  };
  const online = go(() => game.goOnline()), items = [
    { name: 'Play online', act: online },
    { name: 'Solo battle', act: go(() => onPage('solo')) },
    { name: 'Vehicles', act: () => onPage('hangar') },
    { name: 'Settings', act: () => setSettings(true) },
  ];
  if (settings) return <Options game={game} kind="ground" onBack={() => setSettings(false)} />;
  return (
    <main className="menu">
      <h1><Logo /></h1>
      <div className="menu-row">
        <nav>{items.map((i) => <button key={i.name} type="button" onMouseEnter={() => uiSound('hover')} onClick={() => { uiSound('click'); i.act(); }}>{i.name}</button>)}</nav>
        <label className={`callsign ${need ? 'bad' : ''}`}>
          <span>{need ? 'Two letters or more, please' : s.callsign ? 'Playing as' : 'Your name'}</span>
          <input ref={field} value={s.callsign} maxLength={18} spellCheck={false} autoComplete="off" placeholder={s.pad ? `Press ${either('', 'A')} for one` : 'Type it here'} onChange={(e) => { setNeed(false); store.set({ callsign: e.target.value.replace(/\s+/g, ' ') }); }} onKeyDown={(e) => { if (e.key === 'Enter') online(); }} />
        </label>
      </div>
    </main>
  );
}
