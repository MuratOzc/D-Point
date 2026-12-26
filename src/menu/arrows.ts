import { useEffect, type RefObject } from 'react';

const DIR: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
export function useArrows(box: RefObject<HTMLElement | null>, press = true): void {
  useEffect(() => {
    const on = (e: KeyboardEvent): void => {
      const d = DIR[e.key], el = box.current, from = document.activeElement;
      if (!d || !el || !(from instanceof HTMLButtonElement) || !el.contains(from)) return;
      const a = from.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
      let best: HTMLButtonElement | null = null, least = Infinity;
      for (const b of el.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')) {
        const r = b.getBoundingClientRect(), x = r.left + r.width / 2 - ax, y = r.top + r.height / 2 - ay, along = x * d[0] + y * d[1], across = Math.abs(x * d[1]) + Math.abs(y * d[0]);
        if (b === from || along < 4) continue;
        const cost = along + across * 2.4;
        if (cost < least) { least = cost; best = b; }
      }
      e.preventDefault();
      if (!best) return;
      best.focus();
      if (press) best.click();
    };
    addEventListener('keydown', on, true);
    return () => removeEventListener('keydown', on, true);
  }, [box, press]);
}
