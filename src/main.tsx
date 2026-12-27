import './menu/look/look.css';
import { createRoot } from 'react-dom/client';
import { virtualPointer } from './dev/virtualPointer.ts';
import { Game } from './play/Game.ts';
import { reportSolo } from './play/session/soloReport.ts';
import { App } from './menu/App.tsx';
import './menu/styles/styles.css';

if (navigator.webdriver) virtualPointer();
const game = new Game(document.querySelector<HTMLCanvasElement>('#stage')!, document.querySelector<HTMLCanvasElement>('#hud')!);
(window as unknown as { game: Game }).game = game;
createRoot(document.querySelector('#root')!).render(<App game={game} />);
if (import.meta.env.PROD) reportSolo(game);
if (import.meta.env.DEV && new URLSearchParams(location.search).has('debug')) Object.assign(window, { debug: new (await import('./dev/debug/index.ts')).Debug(game), ready: true });
else void game.boot();
