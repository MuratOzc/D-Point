import { aheadOf } from '../../view/prepare/ahead.ts';
import type { Picture } from '../stage/picture.ts';
import { store } from '../store.ts';
import type { Battle } from './battle.ts';

const CHOSEN_MS = 800;

export function foresee(picture: Picture, battle: Battle): void {
  let { map } = store.get().solo, timer = 0;
  store.subscribe(() => {
    const { solo } = store.get();
    if (solo.map === map) return;
    map = solo.map;
    clearTimeout(timer);
    timer = window.setTimeout(() => { if (!battle.session && !picture.lost && store.get().screen !== 'loading') aheadOf(picture.renderer, picture.quality, map); }, CHOSEN_MS);
  });
}
