const GUARD = 'guard', LOST_MS = 1000, SAME_PRESS_MS = 300;

interface Place { home(): boolean; step(): void; }
let address = '';
export function setAddress(url: string): void {
  address = url;
  history.replaceState(history.state, '', url);
}

export class WayBack {
  private readonly past: History;
  private readonly place: Place;
  private moving: ReturnType<typeof setTimeout> | null = null;
  private ahead = false;

  constructor(past: History, place: Place) { this.past = past; this.place = place; }

  settle(tapped = false): void {
    const { past } = this, armed = past.state === GUARD, home = this.place.home();
    if (this.moving !== null || armed !== home) return;
    if (home) { this.ahead = true; this.move(-1); }
    // Chrome skips an entry that adds another one without a tap, so an untapped way forward goes through the old one.
    else if (this.ahead) this.move(1);
    else if (tapped) { this.ahead = true; past.pushState(GUARD, ''); }
  }
  arrived(): void {
    const own = this.moving !== null;
    if (own) clearTimeout(this.moving!);
    this.moving = null;
    if (address) this.past.replaceState(this.past.state, '', address);
    if (!own && this.past.state !== GUARD) { this.ahead = true; this.place.step(); setTimeout(() => this.settle()); } else this.settle();
  }
  forget(): void { this.ahead = false; }
  private move(by: 1 | -1): void {
    this.moving = setTimeout(() => { this.moving = null; this.ahead = false; }, LOST_MS);
    this.past.go(by);
  }
}

export function watchBack(step: () => void): void {
  const root = document.querySelector('#root')!;
  let leftFull = -Infinity;
  address = location.pathname + location.search;
  const way = new WayBack(history, {
    home: () => root.querySelector('.boot, main.s-main') !== null && !root.querySelector('.name.edit'),
    step: () => { if (performance.now() - leftFull > SAME_PRESS_MS) step(); },
  });
  new MutationObserver(() => way.settle(navigator.userActivation?.isActive)).observe(root, { childList: true });
  for (const t of ['pointerup', 'click']) addEventListener(t, () => way.settle(true));
  addEventListener('popstate', () => way.arrived());
  addEventListener('pageshow', (e) => { if (e.persisted) way.forget(); });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) leftFull = performance.now(); });
}
