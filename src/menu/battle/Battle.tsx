import type { Game } from '../../play/Game.ts';
import { t } from '../../words/index.ts';
import { useStore } from '../parts.tsx';
import { Lost } from '../war/Lost.tsx';
import { Pause } from '../war/Pause.tsx';
import { Scores } from '../war/Scores.tsx';
import { Watch } from '../war/Watch.tsx';
import { Chat, Radio } from './Talk.tsx';

function Grab({ game }: { game: Game }) {
  const { mouse, pad } = useStore(), solo = game.session?.mode === 'solo', w = t().war;
  if (pad || (mouse !== 'click' && mouse !== 'asking')) return null;
  return (
    <div className={`grab grab-${mouse}`} role="status">
      <p><b>{mouse === 'asking' ? w.takingMouse : solo ? w.clickSolo : w.clickOnline}</b><span>{solo ? w.waitSolo : w.waitOnline}</span></p>
    </div>
  );
}
export function Battle({ game }: { game: Game }) {
  const s = useStore();
  return (
    <>
      {!s.escOpen && <><Grab game={game} /><Chat game={game} /><Radio game={game} /></>}
      {s.scoreboard && !s.escOpen && <Scores game={game} />}
      {game.life.ride.on && <Watch game={game} />}
      <Lost game={game} />
      {s.escOpen && <Pause game={game} onResume={() => game.resume()} />}
    </>
  );
}
