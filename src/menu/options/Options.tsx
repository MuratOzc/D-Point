import { useState, type RefObject } from 'react';
import type { Game } from '../../play/Game.ts';
import type { Realm } from '../../play/input/keys.ts';
import { GraphicsForm } from './Graphics.tsx';
import { ControllerPage } from './Controller.tsx';
import { KeysPage } from './Keys.tsx';
import { Goal, InterfaceForm, MouseForm, SoundForm } from './Settings.tsx';
import { Head, uiSound, useEscape, useStore } from '../parts.tsx';
import './options.css';

const TABS = ['Graphics', 'Sound', 'Mouse', 'Controls', 'Controller', 'Interface', 'How to win'] as const;
type Tab = (typeof TABS)[number];
let last: Tab = 'Graphics';

export function Options({ game, kind, onBack, way }: { game: Game; kind: Realm; onBack: () => void; way?: RefObject<() => void> }) {
  const [tab, setTab] = useState<Tab>(last), [more, setMore] = useState(false), { touch } = useStore(), deep = touch && more, go = (t: Tab): void => { uiSound('tab'); setMore(false); setTab(last = t); };
  const back = () => { if (deep) setMore(false); else onBack(); };
  if (way) way.current = back;
  useEscape(back);
  return (
    <main className="split options">
      <div className="split-side">
        <Head title={deep ? 'More graphics' : 'Settings'} onBack={back} due={tab === 'Graphics' && game.picture.stale && 'Go back to apply'} />
        <nav className="words">{TABS.filter((t) => !touch || t !== 'Controls').map((t) => <button key={t} type="button" className={t === tab ? 'on' : ''} aria-pressed={t === tab} onMouseEnter={() => uiSound('hover')} onClick={() => go(t)}>{touch && t === 'Mouse' ? 'Aiming' : t}</button>)}</nav>
      </div>
      <div className="split-main" key={`${tab} ${deep}`}>
        {tab === 'Graphics' && <GraphicsForm game={game} deep={deep} onDeep={() => setMore(true)} />}
        {tab === 'Sound' && <SoundForm game={game} />}
        {tab === 'Mouse' && <MouseForm game={game} />}
        {tab === 'Controls' && <KeysPage game={game} kind={kind} />}
        {tab === 'Controller' && <ControllerPage game={game} kind={kind} />}
        {tab === 'Interface' && <InterfaceForm game={game} />}
        {tab === 'How to win' && <Goal />}
      </div>
    </main>
  );
}
