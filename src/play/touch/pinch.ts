const NOTCH = 1.09, STEP = 100;

/** Two fingers on a scene that knows only the wheel: each share of the way becomes one notch. */
export function watchPinch(signal: AbortSignal): void {
  const down = new Map<number, { x: number; y: number }>(), o = { signal, capture: true };
  let from = 0;
  const gap = () => { const [a, b] = [...down.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || !(e.target instanceof HTMLCanvasElement)) return;
    down.set(e.pointerId, { x: e.clientX, y: e.clientY });
    from = gap();
    if (down.size > 1) e.stopPropagation();
  }, o);
  addEventListener('pointermove', (e) => {
    const at = down.get(e.pointerId);
    if (!at) return;
    at.x = e.clientX;
    at.y = e.clientY;
    if (down.size < 2) return;
    e.stopPropagation();
    const now = gap();
    while (from > 0 && (now > from * NOTCH || now < from / NOTCH)) {
      const closer = now > from;
      from = closer ? from * NOTCH : from / NOTCH;
      e.target!.dispatchEvent(new WheelEvent('wheel', { deltaY: closer ? -STEP : STEP, bubbles: true, cancelable: true }));
    }
  }, o);
  for (const t of ['pointerup', 'pointercancel'] as const) addEventListener(t, (e) => { down.delete(e.pointerId); from = gap(); }, o);
}
