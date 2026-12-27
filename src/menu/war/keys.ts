import { hits } from '../../play/input/keys.ts';
import { store } from '../../play/store.ts';

export const openPause = (): void => store.set({ escOpen: true, scoreboard: false });
/** What a key does on every page between battles: the table and the pause. */
export function battleKey(code: string, down: boolean, e?: KeyboardEvent): boolean {
  if (!down) return false;
  if (code === 'Escape' && store.get().scoreboard) { store.set({ scoreboard: false }); return true; }
  if (code === 'PadMenu') { openPause(); return true; }
  if (code !== 'PadView' && !hits(code, 'scores')) return false;
  if (!e?.repeat) store.set({ scoreboard: !store.get().scoreboard });
  return true;
}
