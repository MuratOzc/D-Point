import type { Game } from '../play/Game.ts';
import { t } from '../words/index.ts';
import { Opt } from './look/parts.tsx';
import { useStore } from './parts.tsx';

export function Slow({ game }: { game: Game }) {
  const { slow } = useStore();
  if (slow === null) return null;
  return (
    <aside className="slow" aria-label={t().start.slowLabel}>
      <p>{t().start.slowAsk(slow)}</p>
      <Opt k="slow-yes" press onPick={() => game.tuning.answer(true)}>{t().common.yes}</Opt>
      <Opt k="slow-no" press onPick={() => game.tuning.answer(false)}>{t().common.no}</Opt>
    </aside>
  );
}
