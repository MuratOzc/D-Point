import { codeOf, hits } from '../../input/keys.ts';
import { hand } from '../../input/pad/layout.ts';
import { touching } from '../../input/touching.ts';

export class MapCursor {
  x = 0.5;
  y = 0.5;
  size = 600;
  left = 0;
  top = 0;
  why: string | null = null;
  active = false;
  bail = 0;
  onPick: ((x: number, y: number, button: number) => void) | null = null;
  private bailKey = false;

  constructor() {
    addEventListener('mousemove', (e) => {
      if (!this.active) return;
      e.stopImmediatePropagation();
      this.x = Math.min(1, Math.max(0, this.x + e.movementX / this.size));
      this.y = Math.min(1, Math.max(0, this.y + e.movementY / this.size));
    }, true);
    addEventListener('mousedown', (e) => {
      if (!this.active) return;
      e.stopImmediatePropagation();
      this.onPick?.(this.x, this.y, e.button);
    }, true);
    for (const t of ['keydown', 'mousedown']) addEventListener(t, (e) => { if (hits(codeOf(e), 'bail') && !(e.target instanceof HTMLInputElement)) this.bailKey = true; }, true);
    for (const t of ['keyup', 'mouseup']) addEventListener(t, (e) => { if (hits(codeOf(e), 'bail')) this.bailKey = false; }, true);
    addEventListener('blur', () => { this.bailKey = false; });
  }
  tick(dt: number, map: boolean, alive: boolean) {
    this.active = map && (touching.on || hand.on || document.pointerLockElement !== null);
    this.bail = this.bailKey && alive ? Math.min(1, this.bail + dt / 1.5) : 0;
  }
}
