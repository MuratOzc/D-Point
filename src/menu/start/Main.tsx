import './main.css';
import { useState } from 'react';
import type { Game } from '../../play/Game.ts';
import { Board, Screen, Signs, Top, usePhone } from '../look/parts.tsx';
import { Options } from '../options/Options.tsx';
import { NameTag, useNaming } from './NameTag.tsx';

export const Logo = () => <h1 className="dpoint sh" aria-label="D Point"><i>D</i>POINT</h1>;
const TOP = { desk: '56rem', phone: '9.6rem' };

export function Main({ game, onPage }: { game: Game; onPage: (p: 'solo' | 'hangar') => void }) {
  const [settings, setSettings] = useState(false), naming = useNaming(), ph = usePhone(), writes = naming.now.text !== null;
  if (settings) return <Options game={game} kind="ground" onBack={() => setSettings(false)} />;
  return (
    <Screen name="main" shades="l" live={false} first='[data-k="online"]' y={() => { if (!writes) naming.open(); }} back={writes ? naming.stop : undefined}>
      <Logo />
      <Signs style={{ top: ph ? TOP.phone : TOP.desk }} of={[
        { id: 'online', name: 'Play online', onGo: naming.named(() => game.goOnline()) },
        { id: 'solo', name: 'Play solo', onGo: naming.named(() => onPage('solo')) },
        { id: 'vehicles', name: 'Vehicles', onGo: () => onPage('hangar') },
        { id: 'settings', name: 'Settings', onGo: () => setSettings(true) },
      ]} />
      <NameTag of={naming} />
    </Screen>
  );
}
export function Invited({ onGo, onBack }: { onGo: () => void; onBack: () => void }) {
  const naming = useNaming(), writes = naming.now.text !== null, join = naming.named(onGo);
  return (
    <Screen name="invited" shades="l b" first="[data-board]" board={join} back={writes ? naming.stop : onBack} y={() => { if (!writes) naming.open(); }}>
      <Top title="A friend is waiting for you" back="Not now" />
      <NameTag of={naming} />
      <Board className="onto">Join the battle</Board>
    </Screen>
  );
}
