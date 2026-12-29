import type { Game } from '../../play/Game.ts';
import { t } from '../../words/index.ts';
import { Sure } from '../look/parts.tsx';

export const AskReports = ({ game }: { game: Game }) => {
  const s = t().start;
  return (
    <Sure title={s.reportsTitle} yes={s.reportsYes} no={s.reportsNo} onYes={() => game.setSettings({ reports: 'yes' })} onNo={() => game.setSettings({ reports: 'off' })}
      note={<>{s.reportsNote} <a href="/privacy.html" target="_blank" rel="noopener">{s.privacy}</a></>} />
  );
};
