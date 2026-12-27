import { useEffect, useState, useSyncExternalStore } from 'react';
import type { UiSound } from '../sound/index.ts';
import type { Spam } from '../core/types/input.ts';
import type { Game } from '../play/Game.ts';
import { store, waitS, type ClientState } from '../play/store.ts';

export const useStore = (): ClientState => useSyncExternalStore(store.subscribe, store.get);
export function useTick(hz: number): number {
  const [n, set] = useState(0);
  useEffect(() => { const t = setInterval(() => set((x) => x + 1), 1000 / hz); return () => clearInterval(t); }, [hz]);
  return n;
}
export function useWait(what: Spam): number {
  const ms = (useStore().waits[what] ?? 0) - performance.now(), [, look] = useState(0);
  useEffect(() => { if (ms <= 0) return; const t = setTimeout(() => look((n) => n + 1), ms % 1000); return () => clearTimeout(t); });
  return waitS(what);
}
let sound: ((s: UiSound) => void) | null = null;
export const bindSound = (g: Game): void => { sound = (s) => g.audio.ui(s); };
export const uiSound = (s: UiSound): void => sound?.(s);

export function copyText(text: string): boolean {
  const from = document.activeElement, box = document.createElement('textarea');
  box.value = text;
  box.readOnly = true;
  box.style.cssText = 'position:fixed;opacity:0';
  document.body.append(box);
  box.select();
  const ok = document.execCommand('copy');
  box.remove();
  if (from instanceof HTMLElement) from.focus();
  return ok;
}
