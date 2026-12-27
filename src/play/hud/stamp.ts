import { clamp, smooth } from '../../core/math.ts';
import { NUKE_KILLS } from '../../content/index.ts';
import { C } from '../../view/colours.ts';
import type { Feeds } from './feeds.ts';
import type { HudFrame } from './frame.ts';
import { SOFT, T, type Pen } from './pen.ts';
import type { Card } from './praise.ts';

const HOLD_S = 3.2, OUT_S = 0.35, NUKE_FROM = 4;

export class Stamp {
  onPraise: ((level: number) => void) | null = null;
  private card: Card | null = null;
  get busy(): boolean { return this.card !== null; }

  draw(p: Pen, fd: Feeds, top: number, small: boolean): number {
    const { r, w, c } = p, now = fd.clock, fresh = fd.praise.tick(now);
    if (fresh) { this.card = fresh; this.onPraise?.(fresh.level); }
    if (!fd.praise.card) this.card = null;
    const d = this.card, age = d ? now - d.shownAt : 0;
    if (!d || age > HOLD_S + OUT_S) { this.card = null; return top; }
    c.globalAlpha = smooth(0, 0.12, age) * (1 - clamp((age - HOLD_S) / OUT_S, 0, 1));
    const low = this.paint(p, d, w / 2, top, small);
    c.globalAlpha = 1;
    return low + r;
  }
  private paint(p: Pen, d: Card, x: number, top: number, small: boolean) {
    const { r } = p, big = small ? T.t2 * 0.62 : T.t2, mid = small ? 21.5 : T.t3, line = `${d.vehicle} destroyed`, left = NUKE_KILLS - d.toNuke;
    let y = top + (small ? 4 : 5.6) * r;
    p.text(line, x, y, big, C.paper, 0, 'head', SOFT);
    if (d.line) { y += (small ? 2.8 : 3.8) * r; p.text(d.line, x, y, small ? T.t6 : T.t4, C.paper, 0, 'text', SOFT); }
    if (d.points > 0) { y += (small ? 3.4 : 5.2) * r; p.text(`+${Math.round(d.points)}`, x, y, mid, C.paper, 0, 'head', SOFT); }
    if (d.toNuke >= NUKE_FROM) { y += (small ? 2.8 : 3.6) * r; p.text(left > 0 ? `${left} more for the nuclear bomber` : 'Nuclear bomber earned', x, y, small ? T.t6 : T.t5, C.signal, 0, 'text', SOFT); }
    return y;
  }
  rehearse(p: Pen) {
    p.ready = true;
    const d: Card = { at: 0, shownAt: 0, level: 1, line: 'Get rekt', vehicle: 'T', points: 100, toNuke: 5 };
    for (let i = 0; i < 10; i++) { p.c.clearRect(0, 0, 256, 256); p.c.globalAlpha = i ? 1 : 0.5; this.paint(p, d, 128, 20, false); }
  }
}

export function drawStruck(p: Pen, f: HudFrame, fd: Feeds): void {
  const m = fd.struck, age = m ? fd.clock - m.at : 9;
  if (!m || age > 0.55 || f.view === 'bombcam' || f.view === 'nuke') return;
  const { c, k } = p, at = f.view === 'sight' || !f.bore.visible ? { x: p.w / 2, y: p.h / 2 } : f.bore, kill = m.how === 'kill', r = (kill ? 18 : 15) * k, len = (kill ? 14 : m.how === 'hurt' ? 10 : 6) * k;
  c.globalAlpha = 1 - smooth(0.3, 0.55, age);
  p.path.start();
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    p.path.move(at.x + sx * r * 0.707, at.y + sy * r * 0.707);
    p.path.to(at.x + sx * (r + len) * 0.707, at.y + sy * (r + len) * 0.707);
  }
  p.ink(kill ? C.signal : m.how === 'hurt' ? C.paper : C.dim, kill ? 2.6 : m.how === 'hurt' ? 2 : 1.4, 2);
  c.globalAlpha = 1;
}
