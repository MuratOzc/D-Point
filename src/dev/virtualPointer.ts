export function virtualPointer(): void {
  let held: Element | null = null, full: Element | null = null, keys: string[] = [], escaped = -Infinity, ownRelease = false;
  const tell = (name: string) => { setTimeout(() => document.dispatchEvent(new Event(name))); };
  const grab = (el: Element | null): void => { if (held !== el) { held = el; tell('pointerlockchange'); } };
  const show = (el: Element | null): void => { if (full !== el) { full = el; tell('fullscreenchange'); } };
  const taken = (): void => { if (held) ownRelease = false; grab(null); };
  Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get: () => held });
  Element.prototype.requestPointerLock = function (this: Element) {
    if (held !== this && !ownRelease && (!navigator.userActivation.isActive || performance.now() - escaped < 1250)) {
      tell('pointerlockerror');
      return Promise.reject(new DOMException('The page may not take the pointer now', 'NotAllowedError'));
    }
    grab(this);
    return Promise.resolve();
  } as typeof Element.prototype.requestPointerLock;
  Document.prototype.exitPointerLock = () => { if (held) ownRelease = true; grab(null); };
  Object.defineProperty(Document.prototype, 'fullscreenElement', { configurable: true, get: () => full });
  Element.prototype.requestFullscreen = function (this: Element) {
    if (!navigator.userActivation.isActive) return Promise.reject(new TypeError('Full screen needs a click'));
    show(this);
    return Promise.resolve();
  };
  Document.prototype.exitFullscreen = () => { show(null); return Promise.resolve(); };
  Object.defineProperty(navigator, 'keyboard', { configurable: true, value: { lock: (k: string[]) => { keys = k; return Promise.resolve(); }, unlock: () => { keys = []; } } });
  addEventListener('keydown', (e) => {
    if (!e.isTrusted || e.code !== 'Escape' || (!held && !full) || (full && keys.includes('Escape'))) return;
    e.stopImmediatePropagation();
    escaped = performance.now();
    taken();
    show(null);
  }, true);
  addEventListener('keyup', (e) => {
    if (!e.isTrusted || e.code !== 'Escape' || !held || (full && keys.includes('Escape'))) return;
    escaped = performance.now();
    taken();
    show(null);
  }, true);
  addEventListener('blur', (e) => { if (e.target === window) taken(); }, true);
}
