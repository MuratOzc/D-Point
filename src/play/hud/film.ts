import type { FilmWords } from '../camera/film.ts';
import { either } from '../input/pad/layout.ts';
import { touching } from '../input/touching.ts';
import { C, teamColor } from '../../view/colours.ts';
import type { Pen } from './pen.ts';
import type { Room } from './small.ts';

const BAR = 0.085, BAR_LEAST = 78;
const SAMPLE: FilmWords = { bars: 0.5, dark: 0.3, name: 'Name 1', team: 'red', sub: 'Vehicle, round, 100 m', why: 'Through the side', plate: '45 mm at 2°', named: 0.5, plated: 0.5, told: 0.5, skip: 0.5 };
export const barOf = (p: Pen): number => Math.max(p.h * BAR, BAR_LEAST * p.k);
export function drawFilm(p: Pen, w: FilmWords, edge: Room['edge'] | null = null): void {
  const { c, k, w: width, h } = p, high = barOf(p), bar = high * w.bars, x = Math.max(74 * k, (edge?.left ?? 0) + 34 * k), y = h - high - 74 * k;
  if (bar > 0.5) { p.rect(0, 0, width, bar, '#070a08'); p.rect(0, h - bar, width, bar + 1, '#070a08'); }
  if (w.named > 0.01) {
    c.globalAlpha = w.named;
    if (w.sub) p.rect(x - 24 * k, y - 48 * k, 5 * k, 86 * k, teamColor(w.team));
    p.text(w.name, x, y, 54, teamColor(w.team), -1, 'head', 4.4);
    p.text(w.sub, x, y + 34 * k, 25, C.paper, -1, 'text', 3.6);
  }
  if (w.told > 0.01 && w.why) {
    c.globalAlpha = w.told;
    p.text(w.why, width / 2, high / 2 + (w.plate ? 3 : 13) * k, 38, C.signal, 0, 'head', 0);
  }
  if (w.plated > 0.01 && w.plate) { c.globalAlpha = w.plated; p.text(w.plate, width / 2, high / 2 + 28 * k, 17, C.paper, 0, 'text', 0); }
  if (w.skip > 0.01) { c.globalAlpha = w.skip; p.text(touching.on ? 'Tap to skip' : `${either('Space', 'A')}: skip`, width - Math.max(40 * k, (edge?.right ?? 0) + 14 * k), h - high / 2 + 8 * k, 24, C.paper, 1, 'text', 3.6); }
  c.globalAlpha = 1;
  if (w.dark > 0.004) { c.globalAlpha = w.dark; p.rect(0, 0, width, h, '#070a08'); c.globalAlpha = 1; }
}
/** Every kind of 2D drawing the film uses must be drawn here too: the browser builds a program for each, and the picture stands still for up to 2 s. */
export function rehearseFilm(p: Pen): void {
  const { c, w, h, k } = p;
  p.ready = true;
  for (const s of [SAMPLE, { ...SAMPLE, bars: 1, dark: 0, named: 1, plated: 1, told: 1, skip: 1 }]) for (const [x, y] of [[50 * k, h - 220 * k], [w / 2 - 90 * k, 0], [w - 170 * k, h - 60 * k]] as const) {
    c.save();
    c.translate(-x, -y);
    for (let i = 0; i < 10; i++) drawFilm(p, s);
    c.restore();
  }
}
