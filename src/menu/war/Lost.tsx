import { getDef } from '../../content/index.ts';
import type { Game } from '../../play/Game.ts';
import { t } from '../../words/index.ts';
import { useTick } from '../parts.tsx';
import { useLook } from './useLook.ts';

export function Lost({ game }: { game: Game }) {
  useTick(10);
  const l = game.life.loss;
  useLook(!!l);
  if (!l) return null;
  const w = t().war;
  return <div className="scr s-lost"><i className="shade b" /><div className="ol sh"><h1>{getDef(l.def).short} {l.left ? w.leftWord : w.lostWord}</h1><p>{l.why || `${l.kills} ${w.killWord(l.kills)}`}</p></div></div>;
}
