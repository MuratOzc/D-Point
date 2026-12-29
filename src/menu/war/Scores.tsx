import type { Game } from '../../play/Game.ts';
import { store } from '../../play/store.ts';
import { t } from '../../words/index.ts';
import { Icon, Key, useHand } from '../look/parts.tsx';
import { useTick } from '../parts.tsx';
import { Tables } from './Tables.tsx';
import { useLook } from './useLook.ts';

export function Scores({ game }: { game: Game }) {
  const { hand } = useHand();
  useTick(5);
  useLook();
  if (!game.session) return null;
  return (
    <div className="scr scores">
      <i className="shade a2" />
      <Tables session={game.session} className="ft" />
      <button type="button" tabIndex={-1} className="clx" aria-label={t().common.close} onClick={() => store.set({ scoreboard: false })}>{hand === 'keys' && <Key k="Tab" />}<Icon name="shut" /></button>
    </div>
  );
}
