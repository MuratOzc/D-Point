import './main.css';
import { useState } from 'react';
import type { Game } from '../../play/Game.ts';
import type { Hangar } from '../../view/scenes/hangar.ts';
import { t } from '../../words/index.ts';
import { Board, Screen, Signs, Top, usePhone } from '../look/parts.tsx';
import { NoCard } from '../NoCard.tsx';
import { Options } from '../options/Options.tsx';
import { NameTag, useNaming } from './NameTag.tsx';

export const Logo = () => <h1 className="dpoint sh" aria-label="D Point"><i>D</i>POINT</h1>;
const TURN_PX = 620;
const TOP = { desk: '56rem', phone: '9.6rem' };

export function Main({ game, hangar, onPage }: { game: Game; hangar: Hangar | null; onPage: (p: 'solo' | 'hangar') => void }) {
  const [settings, setSettings] = useState(false), naming = useNaming(), ph = usePhone(), writes = naming.now.text !== null, s = t().start;
  if (settings) return <Options game={game} kind="ground" onBack={() => setSettings(false)} />;
  return (
    <Screen name="main" shades="l" live={false} first='[data-k="online"]' y={() => { if (!writes) naming.open(); }} back={writes ? naming.stop : undefined} stick={(x, y) => hangar?.turn(x * TURN_PX, y * TURN_PX)}>
      <Logo />
      <Signs style={{ top: ph ? TOP.phone : TOP.desk }} of={[
        { id: 'online', name: s.playOnline, onGo: naming.named(() => game.goOnline()) },
        { id: 'solo', name: s.playSolo, onGo: naming.named(() => onPage('solo')) },
        { id: 'vehicles', name: s.vehicles, onGo: () => onPage('hangar') },
        { id: 'settings', name: s.settings, onGo: () => setSettings(true) },
      ]} />
      <NameTag of={naming} />
      <NoCard game={game} />
    </Screen>
  );
}
export function Invited({ hangar, onGo, onBack }: { hangar: Hangar | null; onGo: () => void; onBack: () => void }) {
  const naming = useNaming(), writes = naming.now.text !== null, join = naming.named(onGo), s = t().start;
  return (
    <Screen name="invited" shades="l b" first="[data-board]" board={join} back={writes ? naming.stop : onBack} y={() => { if (!writes) naming.open(); }} stick={(x, y) => hangar?.turn(x * TURN_PX, y * TURN_PX)}>
      <Top title={s.invitedTitle} back={s.notNow} />
      <NameTag of={naming} />
      <Board className="onto">{s.joinBattle}</Board>
    </Screen>
  );
}
