import './slow.css';
import type { Game } from '../play/Game.ts';
import { uiSound, useStore } from './parts.tsx';

export function Slow({ game }: { game: Game }) {
  const { slow } = useStore();
  if (slow === null) return null;
  const answer = (yes: boolean) => { uiSound('click'); game.tuning.answer(yes); };
  return (
    <aside className="slow" aria-label="The game is slow">
      <p>The game runs at {slow} frames a second. Lower the resolution when it is slow?</p>
      <button type="button" className="btn btn-line" onMouseEnter={() => uiSound('hover')} onClick={() => answer(true)}>Yes</button>
      <button type="button" className="btn btn-line" onMouseEnter={() => uiSound('hover')} onClick={() => answer(false)}>No</button>
    </aside>
  );
}
