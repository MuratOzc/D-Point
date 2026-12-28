import type { Game } from '../../play/Game.ts';
import { Sure } from '../look/parts.tsx';

export const AskReports = ({ game }: { game: Game }) => (
  <Sure title="Help the game run better?" yes="Yes, send reports" no="No, thanks" onYes={() => game.setSettings({ reports: 'yes' })} onNo={() => game.setSettings({ reports: 'off' })}
    note={<>Send anonymous reports on frame rate, errors and your device. You can turn this off in the settings. <a href="/privacy.html" target="_blank" rel="noopener">Privacy</a></>} />
);
