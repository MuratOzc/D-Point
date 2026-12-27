import { getDef } from '../../content/index.ts';
import type { Game } from '../../play/Game.ts';
import { useTick } from '../parts.tsx';
import { useLook } from './useLook.ts';

export function Lost({ game }: { game: Game }) {
  useTick(10);
  const l = game.life.loss;
  useLook(!!l);
  if (!l) return null;
  return <div className="scr s-lost"><i className="shade b" /><div className="ol sh"><h1>{getDef(l.def).short} {l.left ? 'left' : 'lost'}</h1><p>{l.why || `${l.kills} ${l.kills === 1 ? 'kill' : 'kills'}`}</p></div></div>;
}
