import type { Game } from '../Game.ts';
import { touching } from '../input/touching.ts';
import { typing } from '../input/Grip.ts';
import { store } from '../store.ts';
import { isOurs, tapKey } from '../input/pad/Pad.ts';
import { watchBack } from './back.ts';
import type { Touch } from './index.ts';
import { watchTaps } from './tap.ts';

const NUDGE_PX = 24, NUDGE_MS = 400, AGAIN_MS = 1500;

function goBack({ battle, life }: Game): void {
  const { screen, escOpen, scoreboard } = store.get();
  if (scoreboard && !escOpen) store.set({ scoreboard: false });
  else if (screen !== 'battle' || escOpen || battle.vehicle || life.ride.on || life.nuke.on || !life.skip()) tapKey('Escape');
}
export function watchTouch(game: Game): void {
  let touch: Touch | null = null, moved = 0, since = 0;
  const glass = matchMedia('(pointer: coarse)');
  const start = (): void => {
    import('./index.ts').then((m) => { if (touching.on) touch ??= new m.Touch(game); }, () => { setTimeout(() => { if (touching.on && !touch) start(); }, AGAIN_MS); });
  };
  const turn = (on: boolean) => {
    if (touching.on === on) return;
    touching.on = on;
    document.documentElement.toggleAttribute('data-touch', on || glass.matches);
    store.set({ touch: on });
    game.input.release();
    game.input.grip.drop();
    if (on) start();
    else {
      touch?.dispose();
      touch = null;
      const { screen, escOpen } = store.get();
      if (screen === 'battle' && !escOpen) game.overlays.takeMouse();
    }
  };
  watchTaps(window);
  touching.leave = () => turn(false);
  addEventListener('pointermove', (e) => {
    if (!touching.on || e.pointerType !== 'mouse') return;
    if (e.timeStamp - since > NUDGE_MS) { moved = 0; since = e.timeStamp; }
    moved += Math.abs(e.movementX) + Math.abs(e.movementY);
    if (moved > NUDGE_PX) turn(false);
  }, { capture: true, passive: true });
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') turn(true); else if (e.pointerType === 'mouse') turn(false); }, true);
  addEventListener('keydown', (e) => { if (e.code && !typing(e) && !isOurs(e)) turn(false); }, true);
  if (glass.matches) turn(true);
  if (glass.matches || /Android/.test(navigator.userAgent)) watchBack(() => goBack(game));
  // A finger may start the sound only when it leaves the glass, not when it lands.
  addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') game.audio.resume(); }, true);
}
