import { clamp, smooth } from '../../core/math.ts';
import { NUKE_KILLS } from '../../content/index.ts';
import { C } from '../../view/colours.ts';
import type { Feeds } from './feeds.ts';
import type { HudFrame } from './frame.ts';
import { BARE, EDGE, T, type Pen } from './pen.ts';
import type { Card } from './praise.ts';
import { capitals, phrase, told } from '../../words/index.ts';

const HOLD_S = 3.2, OUT_S = 0.35, NUKE_FROM = 4, LAND_S = 0.11, SETTLE_S = 0.28;
const SIZE = [42, 44, 47, 50, 53, 53], INK = [C.paper, C.signal, C.signal, C.amber, C.amber, C.amber], HOT = ['#fff2a0', '#ffc83a', '#ff7a1f'], SMALL = 0.58, WIDE = 640, WIDE_SMALL = 200;
const RIM = 0.14, ARROW_H = 0.62, ARROW_W = 0.31, ARROW_GAP = 0.4;

export class Stamp {
  onPraise: ((level: number) => void) | null = null;
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private card: Card | null = null;
  private low = 0;
  get busy(): boolean { return this.card !== null; }

  /** Gives back where the lines below go; when the text leaves they move up without a jump. */
  draw(p: Pen, fd: Feeds, top: number, small: boolean, dt: number): number {
    const { w, c } = p, now = fd.clock, fresh = fd.praise.tick(now);
    if (fresh) { this.card = fresh; this.onPraise?.(fresh.level); }
    if (!fd.praise.card) this.card = null;
    const d = this.card, age = d ? now - d.shownAt : 0;
    if (!d || age > HOLD_S + OUT_S) { this.card = null; return this.low = top + Math.max(0, this.low - top) * Math.exp(-12 * dt); }
    c.globalAlpha = 1 - clamp((age - HOLD_S) / OUT_S, 0, 1);
    this.low = this.paint(p, d, w / 2, top, small, age);
    c.globalAlpha = 1;
    return this.low;
  }
  private paint(p: Pen, d: Card, x: number, top: number, small: boolean, age: number) {
    const { r, c } = p, step = clamp(d.level, 1, SIZE.length) - 1, line = capitals(told(d.line)), arrows = step, wanted = SIZE[step] * (small ? SMALL : p.k), alpha = c.globalAlpha, nameSize = T.t5, noteSize = T.t6, gap = small ? 0.8 : 1;
    const wide = p.width(line, 100, 'stencil') / (100 * p.k) + (arrows ? 2 * (ARROW_GAP + arrows * ARROW_W) : 0), size = Math.min(wanted, (small ? WIDE_SMALL : WIDE * p.k) / wide), mid = top + size / 2;
    c.save();
    c.translate(p.snap(x), p.snap(mid));
    if (!this.still) { const z = zoomAt(age); c.scale(z, z); c.globalAlpha = alpha * smooth(0, LAND_S, age); }
    p.path.fixed(`kill${p.ready}${line}${step}${size.toFixed(1)}`, 0, 0, [-size * (wide / 2 + RIM), -size * 0.65, size * (wide / 2 + RIM), size * 0.65], (q) => { headline(q, line, size, step, arrows, wide * size); });
    p.restore();
    c.globalAlpha = alpha * (this.still ? 1 : smooth(0.16, 0.3, age));
    let y = top + size + 3 * r * gap;
    const points = d.points > 0 ? `+${Math.round(d.points)}` : '', vw = p.width(d.vehicle, nameSize, 'head'), full = vw + (points ? p.width(points, nameSize, 'head') + 1.4 * r : 0);
    p.text(d.vehicle, x - full / 2, y, nameSize, C.paper, -1, 'head', BARE);
    if (points) p.text(points, x + full / 2, y, nameSize, C.signal, 1, 'head', BARE);
    const say = (text: string) => { y += 2.9 * r * gap; p.text(text, x, y, noteSize, C.signal, 0, 'text', BARE); };
    if (d.strike) say(phrase`Nuclear bomber stopped`);
    if (d.toNuke >= NUKE_FROM) say(d.toNuke < NUKE_KILLS ? phrase`${NUKE_KILLS - d.toNuke} more for the nuclear bomber` : phrase`Nuclear bomber earned`);
    return y + 2.4 * r;
  }
  rehearse(p: Pen) {
    p.ready = true;
    const d: Card = { at: 0, shownAt: 0, level: 6, line: 'Get rekt', vehicle: 'T', points: 100, toNuke: 5, strike: false };
    for (let i = 0; i < 10; i++) { p.c.clearRect(0, 0, 256, 256); p.c.globalAlpha = 1; this.paint(p, d, 128, 20, false, i ? 1 : 0.05); }
  }
}
const zoomAt = (age: number) => (age < LAND_S ? 2.2 - 1.24 * (age / LAND_S) : 1 + 0.04 * Math.sin(clamp((age - LAND_S) / (SETTLE_S - LAND_S), 0, 1) * Math.PI * 1.5 - Math.PI / 2) * (1 - clamp((age - LAND_S) / (SETTLE_S - LAND_S), 0, 1)));

function headline(q: CanvasRenderingContext2D, line: string, size: number, step: number, arrows: number, wide: number) {
  let fill: string | CanvasGradient = INK[step];
  if (step === SIZE.length - 1) { const g = q.createLinearGradient(0, -size * 0.38, 0, size * 0.38); HOT.forEach((color, i) => { g.addColorStop(i / 2, color); }); fill = g; }
  q.font = `800 ${size}px 'HD Stencil','Microsoft YaHei','PingFang SC','Noto Sans SC',sans-serif`;
  q.textAlign = 'center';
  q.textBaseline = 'alphabetic';
  q.beginPath();
  const half = (size * ARROW_H) / 2, tip = size * 0.2;
  for (const s of [-1, 1]) for (let i = 0; i < arrows; i++) {
    const x = s * (wide / 2 - i * ARROW_W * size);
    q.moveTo(x - s * tip, -half * 0.8);
    q.lineTo(x, 0);
    q.lineTo(x - s * tip, half * 0.8);
  }
  q.strokeStyle = EDGE;
  q.lineWidth = size * (0.12 + RIM);
  q.stroke();
  q.strokeStyle = fill;
  q.lineWidth = size * 0.12;
  q.stroke();
  q.strokeStyle = EDGE;
  q.lineWidth = size * RIM;
  q.strokeText(line, 0, size * 0.36);
  q.fillStyle = fill;
  q.fillText(line, 0, size * 0.36);
}

const STRUCK = { bounce: { color: C.dim, width: 2.6 }, hurt: { color: C.paper, width: 2.2 }, broke: { color: C.amber, width: 2.6 }, kill: { color: C.signal, width: 3 } } as const;
export function drawStruck(p: Pen, f: HudFrame, fd: Feeds): void {
  const m = fd.struck, age = m ? fd.clock - m.at : 9;
  if (!m || age > 0.75 || f.view === 'bombcam' || f.view === 'nuke') return;
  const { c } = p, u = p.k * 0.7, at = f.view === 'sight' || !f.bore.visible ? { x: p.w / 2, y: p.h / 2 } : f.bore, line = (x0: number, y0: number, x1: number, y1: number) => { p.path.move(at.x + x0 * u, at.y + y0 * u); p.path.to(at.x + x1 * u, at.y + y1 * u); };
  c.globalAlpha = 1 - smooth(0.5, 0.75, age);
  p.path.start();
  if (m.how === 'bounce') for (const s of [-26, 26]) line(s, -9, s, 9);
  else for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const far = m.how === 'kill' ? 30 : 24;
    line(sx * 12, sy * 12, sx * far, sy * far);
    if (m.how === 'hurt') continue;
    line(sx * 28, sy > 0 ? 14 : -30, sx * 28, sy > 0 ? 30 : -14);
    line(sx > 0 ? 14 : -30, sy * 28, sx > 0 ? 30 : -14, sy * 28);
  }
  p.ink(STRUCK[m.how].color, STRUCK[m.how].width, 2.5);
  c.globalAlpha = 1;
}
