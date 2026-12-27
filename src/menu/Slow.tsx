import type { Game } from '../play/Game.ts';
import { Opt } from './look/parts.tsx';
import { useStore } from './parts.tsx';

export function Slow({ game }: { game: Game }) {
  const { slow } = useStore();
  if (slow === null) return null;
  return (
    <aside className="slow" aria-label="The game is slow">
      <p>The game runs at {slow} frames a second. Lower the resolution when it is slow?</p>
      <Opt k="slow-yes" press onPick={() => game.tuning.answer(true)}>Yes</Opt>
      <Opt k="slow-no" press onPick={() => game.tuning.answer(false)}>No</Opt>
    </aside>
  );
}
