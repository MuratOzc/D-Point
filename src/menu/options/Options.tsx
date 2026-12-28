import './options.css';
import { useState, type RefObject } from 'react';
import { backdrop } from '../start/pictures.ts';
import type { Game } from '../../play/Game.ts';
import type { Realm } from '../../play/input/keys.ts';
import { Opt, Picture, Screen, Tabs, Top, useHand } from '../look/parts.tsx';
import { useStore } from '../parts.tsx';
import { About } from './About.tsx';
import { ControllerPage } from './Controller.tsx';
import { GraphicsForm } from './Graphics.tsx';
import { KeysPage, type Tab as KeysTab } from './Keys.tsx';
import { GameForm, MouseForm, SoundForm } from './Settings.tsx';

const TABS = [{ id: 'graphics', name: 'Graphics' }, { id: 'sound', name: 'Sound' }, { id: 'controls', name: 'Controls' }, { id: 'game', name: 'Game' }, { id: 'about', name: 'About' }] as const;
type Tab = (typeof TABS)[number]['id'];
type Kind = KeysTab | 'mouse' | 'pad';
const KINDS: readonly { id: Kind; name: string }[] = [{ id: 'ground', name: 'Tanks' }, { id: 'air', name: 'Aircraft' }, { id: 'rotor', name: 'Helicopters' }, { id: 'common', name: 'Everywhere' }, { id: 'mouse', name: 'Mouse' }, { id: 'pad', name: 'Controller' }];
const FULL = 62;
let last: Tab = 'graphics';

export function Options({ game, kind, onBack, way }: { game: Game; kind: Realm; onBack: () => void; way?: RefObject<() => void> }) {
  const { settings: s } = useStore(), { hand } = useHand(), [tab, setTab] = useState<Tab>(last), [of, setOf] = useState<Kind>(hand === 'touch' ? 'mouse' : kind), [more, setMore] = useState(s.graphics.preset === 'custom');
  const kinds = hand === 'touch' ? KINDS.slice(4).map((k) => (k.id === 'mouse' ? { ...k, name: 'Aiming' } : k)) : KINDS, now = kinds.some((k) => k.id === of) ? of : kinds[0]!.id, go = (t: Tab) => setTab(last = t);
  const turn = <T extends string>(list: readonly { id: T }[], at: T, by: number, round = false) => { const n = list.length, i = list.findIndex((x) => x.id === at) + by; return list[round ? (i + n) % n : Math.min(n - 1, Math.max(0, i))]!.id; };
  const controls = tab === 'controls', { tier } = game.picture.quality, looks = tab === 'graphics' ? { filter: `brightness(${s.graphics.brightness})`, transform: `scale(${Math.max(1, 1 + ((FULL - s.fov) / FULL) * 0.55)})` } : undefined;
  if (way) way.current = onBack;
  return (
    <>
      {!game.session && <Picture src={backdrop(`set-${tier}`)} drift={false} style={looks} />}
      <Screen name="settings" shades={game.session ? 'a' : ''} live={false} back={onBack} first=".body [data-f]" className={controls ? 'far' : ''} bump={(by) => go(turn(TABS, tab, by))} trig={controls ? (by, round) => setOf(turn(kinds, now, by, round)) : undefined}>
        <i className="shade ll" />
        <Top title="Settings" back={tab === 'graphics' && game.picture.stale ? 'Apply' : 'Back'} />
        <Tabs g="tab" className="t0" of={TABS} value={tab} onPick={go} keys={['Q', 'LB', 'E', 'RB']} />
        {controls && <Tabs g="kind" className="t1" of={kinds} value={now} onPick={setOf} keys={['', 'LT', 'Tab', 'RT']} />}
        <div className={`body scroll ${controls ? 'low' : ''}`} key={`${tab} ${controls ? now : ''}`}>
          {tab === 'graphics' && <GraphicsForm game={game} more={more} />}
          {tab === 'sound' && <SoundForm game={game} />}
          {tab === 'game' && <GameForm game={game} />}
          {tab === 'about' && <About />}
          {controls && (now === 'mouse' ? <MouseForm game={game} /> : now === 'pad' ? <ControllerPage game={game} /> : <KeysPage game={game} tab={now} pad={hand === 'pad'} />)}
        </div>
        {tab === 'graphics' && <Opt k="more" press className="corner" onPick={() => setMore(!more)}>{more ? 'Less' : 'More'}</Opt>}
      </Screen>
    </>
  );
}
