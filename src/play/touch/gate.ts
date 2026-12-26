import type { Game } from '../Game.ts';
import { touching } from '../input/touching.ts';
import { typing } from '../input/Grip.ts';
import type { Touch } from './index.ts';

export function watchTouch(game: Game): void {
  let touch: Touch | null = null;
  const turn = (on: boolean) => {
    if (touching.on === on) return;
    touching.on = on;
    document.documentElement.toggleAttribute('data-touch', on);
    game.input.release();
    game.input.grip.drop();
    if (on) void import('./index.ts').then((m) => { if (touching.on) touch ??= new m.Touch(game); });
    else { touch?.dispose(); touch = null; }
  };
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') turn(true); else if (e.pointerType === 'mouse') turn(false); }, true);
  addEventListener('keydown', (e) => { if (e.code && !typing(e)) turn(false); }, true);
  if (matchMedia('(hover: none) and (pointer: coarse)').matches) turn(true);
  // A finger may start the sound only when it leaves the glass, not when it lands.
  addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') game.audio.resume(); }, true);
}
