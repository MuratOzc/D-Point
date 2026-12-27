import { useEffect, useRef } from 'react';
import { hands } from '../look/parts.tsx';

const WAYS: Record<string, readonly [number, number]> = { KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] };
/** W A S D for as long as they are held, on the screen with this name. */
export function useKeysHeld(name: string, move: (x: number, y: number, dt: number) => void): void {
  const now = useRef(move);
  now.current = move;
  useEffect(() => {
    const down = new Set<string>(), stop = new AbortController(), o = { signal: stop.signal };
    let raf = 0, last = 0;
    const step = (t: number) => {
      raf = down.size ? requestAnimationFrame(step) : 0;
      const dt = Math.min(0.05, (t - (last || t)) / 1000);
      last = raf ? t : 0;
      const x = [...down].reduce((s, k) => s + WAYS[k][0], 0), y = [...down].reduce((s, k) => s + WAYS[k][1], 0);
      if (dt && (x || y)) now.current(x, y, dt);
    };
    addEventListener('keydown', (e) => { if (!(e.code in WAYS) || e.ctrlKey || e.metaKey || hands.now?.name !== name || e.target instanceof HTMLInputElement) return; down.add(e.code); raf ||= requestAnimationFrame(step); }, o);
    addEventListener('keyup', (e) => { down.delete(e.code); }, o);
    addEventListener('blur', () => down.clear(), o);
    return () => { stop.abort(); cancelAnimationFrame(raf); };
  }, [name]);
}
