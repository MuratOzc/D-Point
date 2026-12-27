import { useLayoutEffect } from 'react';
import { hands } from '../look/hands.ts';

let worn = 0;
/** The sizes and colours of the new look for something that stands over the battle without taking the hands. */
export function useLook(on = true): void {
  useLayoutEffect(() => { if (on) document.documentElement.classList.add('look'); });
  useLayoutEffect(() => {
    if (!on) return;
    worn++;
    return () => { worn--; queueMicrotask(() => { if (!worn && !hands.open) document.documentElement.classList.remove('look'); }); };
  }, [on]);
}
