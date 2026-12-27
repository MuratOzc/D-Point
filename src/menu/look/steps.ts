export type Dir = readonly [-1 | 0 | 1, -1 | 0 | 1];
const NEAR_PX = 60, OWN_GROUP = 60, OTHER_ROW = 400;

/** Where the hand goes from `from` when it is pushed one way. */
export function ahead(from: HTMLElement, all: readonly HTMLElement[], [dx, dy]: Dir): HTMLElement | null {
  const r = from.getBoundingClientRect(), g = from.dataset.g, own = (n: HTMLElement) => !!g && n.dataset.g === g;
  if (dx && from.hasAttribute('data-seq')) {
    const row = all.filter(own), next = row[row.indexOf(from) + dx];
    if (next) return next;
  }
  let best: HTMLElement | null = null, least = Infinity;
  for (const n of all) {
    if (n === from) continue;
    const q = n.getBoundingClientRect(), on = dx ? (dx > 0 ? q.left - r.right : r.left - q.right) : dy > 0 ? q.top - r.bottom : r.top - q.bottom;
    const mid = dx ? ((q.left + q.right - r.left - r.right) / 2) * dx : ((q.top + q.bottom - r.top - r.bottom) / 2) * dy, size = dx ? Math.min(q.width, r.width) : Math.min(q.height, r.height);
    if (mid <= 2 || on < -Math.min(size, NEAR_PX) * 0.6) continue;
    const side = dx ? Math.max(0, q.top - r.bottom, r.top - q.bottom) : Math.max(0, q.left - r.right, r.left - q.right);
    if (dx && side > 0 && own(n) && from.hasAttribute('data-grid')) continue;
    const off = dx ? Math.abs(q.top + q.bottom - r.top - r.bottom) / 2 : Math.abs(q.left + q.right - r.left - r.right) / 2, gap = Math.max(0, on);
    const cost = own(n) && side > 0 && !from.hasAttribute('data-loose') ? gap + side * 3 + off * 0.3 + OTHER_ROW : gap + side * 2.4 + off * 0.28 - (own(n) ? OWN_GROUP : 0);
    if (cost < least) { least = cost; best = n; }
  }
  const to = best?.dataset.g;
  return to && to !== g ? all.find((n) => n.dataset.g === to && n.classList.contains('on')) ?? best : best;
}
