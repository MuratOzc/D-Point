import type { FilmWords } from '../camera/film.ts';
import { either } from '../input/pad/layout.ts';
import { touching } from '../input/touching.ts';
import { C, teamColor } from '../../view/colours.ts';
import { drawBits, hintBits, lineWidth } from './hint.ts';
import { drawLosses } from './losses.ts';
import type { Pen } from './pen.ts';
import type { Room } from './small.ts';
import { phrase } from '../../words/index.ts';

const SAMPLE: FilmWords = { bars: 0.5, dark: 0.3, name: 'Name 1', team: 'red', sub: 'Vehicle, 100 m', why: 'Destroyed', losses: [{ sign: 'man', out: true }, { sign: 'track', out: false }], named: 0.5, told: 0.5, skip: 0.5 };
export const barOf = (p: Pen): number => (touching.on ? 12 : 6 * p.r);
interface Sheet { x: number; y: number; w: number; h: number; tip: number; }
const skipBoard = (p: Pen, edge: Room['edge'] | null): Sheet => { const u = edge ? 10 : p.r, w = (edge ? 23 : 36) * u, h = (edge ? 6 : 10.8) * u; return { x: p.w - (edge ? edge.right + 12 : p.edge + 7.2 * u) - w, y: p.h - (edge ? 24 : 9 * u) - h, w, h, tip: (edge ? 2.4 : 4.4) * u }; };
export function drawFilm(p: Pen, w: FilmWords, edge: Room['edge'] | null = null): void {
  const { c, w: width, h } = p, small = edge !== null, u = small ? 10 : p.r, px = (rem: number) => (rem * u) / p.k, bar = barOf(p) * w.bars, x = small ? edge.left + 12 : p.edge + 7.2 * u, y = h - (small ? 2.4 : 9) * u;
  if (bar > 0.5) { p.rect(0, 0, width, bar, C.ink); p.rect(0, h - bar, width, bar + 1, C.ink); }
  if (w.named > 0.01) {
    c.globalAlpha = w.named;
    p.text(w.sub, x, y - 0.4 * u, px(small ? 1.6 : 2.4), C.paper);
    p.text(w.name, x, y - (small ? 2.6 : 4.2) * u, px(small ? 2.6 : 6), teamColor(w.team), -1, 'head');
    if (w.team) p.text(phrase`Destroyed by`, x, y - (small ? 5.2 : 10) * u, px(small ? 1.6 : 2.4), C.paper);
  }
  if (w.told > 0.01 && w.why) {
    const wide = Math.max((small ? 17 : 38) * u, p.width(w.why, px(small ? 1.6 : 3.2), 'head') + 3.2 * u), top = (small ? 2.4 : 9.4) * u, unit = small ? u * 0.55 : u, high = (w.losses.length ? 11.6 : 5.4) * unit;
    c.globalAlpha = w.told;
    p.plate(x, top, wide, high, '#0b0f12');
    p.text(w.why, x + 1.6 * unit, top + 3.7 * unit, px(small ? 1.6 : 3.2), C.paper, -1, 'head', 0);
    drawLosses(p, w.losses, x + 1.6 * unit, top + 5.4 * unit, wide - 3.2 * unit, unit);
  }
  if (w.skip > 0.01) {
    const b = skipBoard(p, edge), base = b.y + b.h / 2 + (small ? 0.85 : 1.6) * u;
    c.globalAlpha = w.skip;
    p.path.fixed(`board${b.w.toFixed()}`, p.snap(b.x), p.snap(b.y), [0, 0, b.w, b.h], (q) => { q.beginPath(); q.moveTo(0, 0); q.lineTo(b.w - b.tip, 0); q.lineTo(b.w, b.h / 2); q.lineTo(b.w - b.tip, b.h); q.lineTo(0, b.h); q.closePath(); q.fillStyle = C.signal; q.fill(); });
    p.text(phrase`Skip`, b.x + (small ? 1.8 : 3) * u, base, px(small ? 2.5 : 4.6), C.ink, -1, 'head', 0);
    if (!touching.on) { const bits = hintBits(`[${either('Space', 'A')}]`); drawBits(p, bits, b.x + b.w - 6.6 * u - lineWidth(p, bits), b.y + b.h / 2 + 7 * p.k, C.ink); }
  }
  c.globalAlpha = 1;
  if (w.dark > 0.004) { c.globalAlpha = w.dark; p.rect(0, 0, width, h, C.ink); c.globalAlpha = 1; }
}
/** Every kind of 2D drawing the film uses must be drawn here too: the browser builds a program for each, and the picture stands still for up to 2 s. */
export function rehearseFilm(p: Pen): void {
  const { c, w, h, k } = p;
  p.ready = true;
  for (const s of [SAMPLE, { ...SAMPLE, bars: 1, dark: 0, named: 1, told: 1, skip: 1 }]) for (const [x, y] of [[50 * k, h - 220 * k], [50 * k, 60 * k], [w - 300 * k, h - 190 * k]] as const) {
    c.save();
    c.translate(-x, -y);
    for (let i = 0; i < 10; i++) drawFilm(p, s);
    c.restore();
  }
}
