import { store } from '../../play/store.ts';

interface Watched { focus: HTMLElement | null; open: boolean; mouse: boolean; refocus(): void; }

/** The one bright frame: it follows what the hand is on, wherever that moves. */
export class Frame {
  private readonly box = Object.assign(document.createElement('div'), { id: 'frame' });
  private last = '';
  private runs = false;
  private readonly of: Watched;
  constructor(of: Watched) { this.of = of; }

  start(): void { document.body.append(this.box); if (!this.runs) { this.runs = true; this.follow(); } }
  private hide() { if (this.last) { this.last = ''; this.box.className = ''; } }
  private readonly follow = (): void => {
    const { of } = this;
    if (!of.open) { this.runs = false; this.hide(); return; }
    requestAnimationFrame(this.follow);
    if (of.focus && !of.focus.isConnected) of.refocus();
    const n = of.focus;
    if (!n || n.matches('[data-board], [data-bare]') || store.get().touch || (of.mouse && !n.matches(':hover')) || document.activeElement?.matches('input:not([type=range])')) { this.hide(); return; }
    const r = n.getBoundingClientRect(), c = n.closest('.scroll')?.getBoundingClientRect();
    if (c && (r.bottom < c.top + 4 || r.top > c.bottom - 4)) { this.hide(); return; }
    const key = [r.left, r.top, r.width, r.height].map(Math.round).join();
    if (key === this.last) return;
    this.box.className = `on${!this.last || of.mouse ? ' jump' : ''}`;
    this.last = key;
    Object.assign(this.box.style, { transform: `translate(${r.left}px, ${r.top}px)`, width: `${r.width}px`, height: `${r.height}px` });
  };
}
