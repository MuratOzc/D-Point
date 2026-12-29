import './options.css';
import { useState, type RefObject } from 'react';
import { backdrop } from '../start/pictures.ts';
import type { Game } from '../../play/Game.ts';
import type { Realm } from '../../play/input/keys.ts';
import { t } from '../../words/index.ts';
import { Picture, Screen, Tabs, Top, useHand, usePhone } from '../look/parts.tsx';
import { useStore } from '../parts.tsx';
import { About } from './About.tsx';
import { ControllerPage } from './Controller.tsx';
import { GraphicsForm, GraphicsHelp } from './Graphics.tsx';
import { KeysPage, type Tab as KeysTab } from './Keys.tsx';
import { GameForm, MouseForm, SoundForm } from './Settings.tsx';

const TAB_IDS = ['graphics', 'sound', 'controls', 'game', 'about'] as const;
type Tab = (typeof TAB_IDS)[number];
type Kind = KeysTab | 'mouse' | 'pad';
const KIND_IDS: readonly Kind[] = ['ground', 'air', 'rotor', 'common', 'mouse', 'pad'];
const FULL = 62;
let last: Tab = 'graphics';

export function Options({ game, kind, onBack, way }: { game: Game; kind: Realm; onBack: () => void; way?: RefObject<() => void> }) {
  const { settings: s } = useStore(), { hand } = useHand(), [tab, setTab] = useState<Tab>(last), [of, setOf] = useState<Kind>(hand === 'touch' ? 'mouse' : kind), [at, setAt] = useState(''), ph = usePhone();
  const o = t().options, c = t().common;
  const tabs = TAB_IDS.map((id) => ({ id, name: o.tabs[id] }));
  const allKinds = KIND_IDS.map((id) => ({ id, name: o.kinds[id] }));
  const kinds = hand === 'touch' ? allKinds.slice(4).map((k) => (k.id === 'mouse' ? { ...k, name: o.kinds.aiming } : k)) : allKinds, now = kinds.some((k) => k.id === of) ? of : kinds[0]!.id, go = (next: Tab) => setTab(last = next);
  const turn = <T extends string>(list: readonly { id: T }[], cur: T, by: number, round = false) => { const n = list.length, i = list.findIndex((x) => x.id === cur) + by; return list[round ? (i + n) % n : Math.min(n - 1, Math.max(0, i))]!.id; };
  const controls = tab === 'controls', { tier } = game.picture.quality, looks = tab === 'graphics' ? { filter: `brightness(${s.graphics.brightness})`, transform: `scale(${Math.max(1, 1 + ((FULL - s.fov) / FULL) * 0.55)})` } : undefined;
  if (way) way.current = onBack;
  return (
    <>
      {!game.session && <Picture src={backdrop(`set-${tier}`)} drift={false} style={looks} />}
      <Screen name="settings" shades={game.session ? 'a' : ''} live={false} back={onBack} first=".body [data-f]" at={setAt} className={controls ? 'far' : tab === 'graphics' ? 'gfx' : ''} bump={(by) => go(turn(tabs, tab, by))} trig={controls ? (by, round) => setOf(turn(kinds, now, by, round)) : undefined}>
        <i className="shade ll" />
        <Top title={o.title} back={tab === 'graphics' && game.picture.stale ? c.apply : c.back} />
        <Tabs g="tab" className="t0" of={tabs} value={tab} onPick={go} keys={['Q', 'LB', 'E', 'RB']} />
        {controls && <Tabs g="kind" className="t1" of={kinds} value={now} onPick={setOf} keys={['', 'LT', 'Tab', 'RT']} />}
        <div className={`body scroll ${controls ? 'low' : ''}`} key={`${tab} ${controls ? now : ''}`}>
          {tab === 'graphics' && <GraphicsForm game={game} at={at} />}
          {tab === 'sound' && <SoundForm game={game} />}
          {tab === 'game' && <GameForm game={game} />}
          {tab === 'about' && <About />}
          {controls && (now === 'mouse' ? <MouseForm game={game} /> : now === 'pad' ? <ControllerPage game={game} /> : <KeysPage game={game} tab={now} pad={hand === 'pad'} />)}
        </div>
        {ph && tab === 'graphics' && <GraphicsHelp game={game} at={at} />}
      </Screen>
    </>
  );
}
