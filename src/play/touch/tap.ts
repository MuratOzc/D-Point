const CONTROLS = 'button, a, input, select, textarea, label';
let there: Set<Element> | null = null;

export function watchTaps(page: EventTarget, controls: () => Iterable<Element> = () => document.querySelectorAll(CONTROLS)): void {
  page.addEventListener('pointerdown', (e) => {
    const { pointerType, isPrimary } = e as PointerEvent;
    if (pointerType !== 'touch') there = null;
    else if (isPrimary) there = new Set(controls());
  }, true);
  for (const t of ['mousedown', 'mouseup', 'click']) page.addEventListener(t, (e) => {
    if (!there || !e.isTrusted) return;
    const control = (e.target as Element).closest?.(CONTROLS);
    if (!control || there.has(control)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
}
