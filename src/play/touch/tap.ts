const CONTROLS = 'button, a, input, select, textarea, label';
interface Tap { there: Set<Element>; spent: boolean; }
let tap: Tap | null = null;

export const spendTap = (): void => { if (tap) tap.spent = true; };

export function watchTaps(page: EventTarget, controls: () => Iterable<Element> = () => document.querySelectorAll(CONTROLS)): void {
  page.addEventListener('pointerdown', (e) => {
    const { pointerType, isPrimary } = e as PointerEvent;
    if (pointerType !== 'touch') tap = null;
    else if (isPrimary) tap = { there: new Set(controls()), spent: false };
  }, true);
  for (const t of ['mousedown', 'mouseup', 'click']) page.addEventListener(t, (e) => {
    if (!tap || !e.isTrusted) return;
    const control = (e.target as Element).closest?.(CONTROLS);
    if (!tap.spent && (!control || tap.there.has(control))) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
}
