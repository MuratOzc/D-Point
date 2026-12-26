import type { Fingers } from './fingers.ts';

export interface Glass { down(e: PointerEvent): void; moved(): void; lifted(): void; }

export function followFingers(pad: EventTarget, fingers: Fingers, glass: Glass, signal: AbortSignal): void {
  const on = (t: string, f: (e: PointerEvent) => void) => pad.addEventListener(t, (e) => f(e as PointerEvent), { signal });
  on('pointerdown', (e) => glass.down(e));
  on('pointermove', (e) => { fingers.move(e.pointerId, e.clientX, e.clientY, e.timeStamp); glass.moved(); });
  on('pointerup', (e) => { fingers.end(e.pointerId); glass.lifted(); });
  on('pointercancel', (e) => fingers.end(e.pointerId, true));
}
