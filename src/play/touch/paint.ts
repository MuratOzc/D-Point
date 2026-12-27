import { clamp } from '../../core/math.ts';
import { C } from '../../view/colours.ts';
import type { Slot } from '../hud/bar.ts';
import type { Pen } from '../hud/pen.ts';
import type { ArtId, Pictures } from '../hud/pictures.ts';
import { heightOf } from './fingers.ts';
import type { Box, Button, Layout, Place } from './layout.ts';

const GLASS = 'rgba(20,26,28,.74)', LINE = 'rgba(244,241,234,.55)', PRESSED = 'rgba(96,103,103,.86)', ART = 64;
const SQUARE = new Set<Place>(['round', 'pause', 'talk', 'scores', 'close', 'before', 'next', 'deploy']);

/** One size for every stored picture: another one empties the store. It is drawn as large as the button needs. */
export function drawArt(p: Pen, pictures: Pictures, id: ArtId, x: number, y: number, unit: number, size: number, dim = false): void {
  const a = pictures.at(id, Math.round(ART * unit * p.dpr), dim), w = size, h = a ? (size * a.height) / a.width : 0;
  if (a) p.c.drawImage(a, p.snap(x - w / 2), p.snap(y - h / 2), w, h);
}
const px = (p: Pen, size: number) => size / p.k;

export interface Face { art?: ArtId; text?: string; sign?: 'sight' | 'pause' | 'close' | 'plus' | 'minus' | 'left' | 'right' | 'talk' | 'list'; amount?: string; tone?: Slot['tone']; lit?: boolean; on?: boolean; next?: boolean; hot?: boolean; progress?: number; clock?: string; }
export const faceOf = (s: Slot): Face => ({ art: s.picture, amount: s.tag ?? s.amount, tone: s.tone, lit: s.lit, on: s.on, next: s.next, hot: s.alarm || (s.id === 'repair' && s.lit), progress: s.progress, clock: s.clock });

function sign(p: Pen, kind: NonNullable<Face['sign']>, x: number, y: number, r: number, color: string) {
  const { path } = p;
  path.start();
  if (kind === 'sight') {
    path.bow(x, y, r * 0.5, 0, 7);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { path.move(x + a * r * 0.72, y + b * r * 0.72); path.to(x + a * r * 0.2, y + b * r * 0.2); }
  }
  if (kind === 'pause') for (const s of [-1, 1]) { path.move(x + s * r * 0.2, y - r * 0.34); path.to(x + s * r * 0.2, y + r * 0.34); }
  if (kind === 'close') for (const s of [-1, 1]) { path.move(x - r * 0.32, y - s * r * 0.32); path.to(x + r * 0.32, y + s * r * 0.32); }
  if (kind === 'plus' || kind === 'minus') { path.move(x - r * 0.36, y); path.to(x + r * 0.36, y); }
  if (kind === 'plus') { path.move(x, y - r * 0.36); path.to(x, y + r * 0.36); }
  if (kind === 'left' || kind === 'right') { const s = kind === 'left' ? -1 : 1; path.move(x - s * r * 0.18, y - r * 0.36); path.to(x + s * r * 0.2, y); path.to(x - s * r * 0.18, y + r * 0.36); }
  if (kind === 'list') for (const s of [-1, 0, 1]) { path.move(x - r * 0.4, y + s * r * 0.28); path.to(x + r * 0.4, y + s * r * 0.28); }
  if (kind === 'talk') { path.move(x - r * 0.42, y - r * 0.32); path.to(x + r * 0.42, y - r * 0.32); path.to(x + r * 0.42, y + r * 0.2); path.to(x - r * 0.04, y + r * 0.2); path.to(x - r * 0.24, y + r * 0.42); path.to(x - r * 0.24, y + r * 0.2); path.to(x - r * 0.42, y + r * 0.2); path.close(); }
  path.stroke(color, kind === 'pause' ? 5 : 2.6);
}

export function drawTile(p: Pen, pictures: Pictures, b: Button, f: Face, unit: number, pressed: boolean): void {
  const { path } = p, x = p.snap(b.x), y = p.snap(b.y), w = p.snap(b.w), h = p.snap(b.h), mx = x + w / 2, my = y + h / 2, r = w / 2, lit = f.lit !== false, moving = f.progress !== undefined, square = SQUARE.has(b.place), bright = f.hot || f.on, ink = bright ? C.ink : lit || moving ? C.paper : C.faint, fill = f.hot ? C.amber : f.on ? C.paper : pressed ? PRESSED : GLASS;
  if (square) p.rect(x, y, w, h, fill); else {
    path.start();
    path.bow(mx, my, r, 0, 7);
    path.fill(fill);
    path.stroke(LINE, 1.6);
    if (moving) { path.start(); path.bow(mx, my, r - 2, -Math.PI / 2, -Math.PI / 2 + clamp(f.progress!, 0, 1) * Math.PI * 2); path.stroke(bright ? C.ink : C.signal, 3.4); }
  }
  const under = f.amount || (moving && f.clock), art = (square ? 36 : under ? 32 : 40) * unit;
  if (f.art) drawArt(p, pictures, f.art, mx, my - (under ? (square ? 7 : 5) * unit : 0), unit, art, !lit && !moving);
  if (moving && square) { const q = h * clamp(f.progress!, 0, 1); p.rect(x, y + h - q, w, q, 'rgba(244,241,234,.24)'); }
  if (f.sign) sign(p, f.sign, mx, my, r / 0.9, ink);
  if (f.text) p.text(f.text, mx, my + 5 * unit, px(p, Math.min(15, (w * 1.5) / f.text.length) * unit), ink, 0, 'text', 0);
  if (!under) return;
  const text = moving && f.clock ? f.clock : f.amount!, small = /[a-z%]/i.test(text);
  p.text(text, mx, y + h - (square ? 4 : 6) * unit, px(p, (small ? 11.5 : square ? 16 : 14) * unit), bright ? C.ink : f.tone === 'none' ? C.red : f.tone === 'low' ? C.amber : ink, 0, small ? 'slim' : 'text', 0);
}

export interface Shot { art: ArtId; ready: boolean; share: number | null; clock: string; amount?: string; }
export function drawTrigger(p: Pen, pictures: Pictures, b: Button, s: Shot, unit: number, pressed: boolean): void {
  const r = b.w / 2, x = b.x + r, y = b.y + r, { path } = p, wide = r * 0.12;
  path.start();
  path.bow(x, y, r, 0, 7);
  path.fill(!s.ready ? GLASS : pressed ? C.dim : C.paper);
  path.stroke(LINE, 1.6);
  path.start();
  path.bow(x, y, r - wide, 0, 7);
  path.stroke(C.ink, wide);
  if (s.share !== null) { path.start(); path.bow(x, y, r - wide, -Math.PI / 2, -Math.PI / 2 + clamp(s.share, 0, 1) * Math.PI * 2); path.stroke(C.signal, wide); }
  if (s.clock) p.text(s.clock, x, y + r * 0.22, px(p, r * 0.62), C.paper, 0, 'head', 0); else drawArt(p, pictures, s.art, x, y - (s.amount ? r * 0.12 : 0), unit, r * (s.amount ? 1.1 : 1.35), !s.ready);
  if (s.amount && !s.clock) p.text(s.amount, x, y + r * 0.68, px(p, r * 0.44), s.ready && !pressed ? C.ink : C.paper, 0, 'head', 0);
}

export function drawStick(p: Pen, l: Layout, held: { x: number; y: number; dx: number; dy: number } | null, words: readonly [up: string, down: string] | null): void {
  const { x, y, r } = held ? { ...held, r: l.stick!.r } : l.stick!, { c, path } = p, far = Math.hypot(held?.dx ?? 0, held?.dy ?? 0), k = far > r ? r / far : 1;
  c.globalAlpha = held ? 1 : 0.85;
  path.start();
  path.bow(x, y, r, 0, 7);
  path.fill('rgba(14,17,19,.34)');
  path.stroke(LINE, 1.8);
  path.start();
  for (let i = 0; i < 4; i++) {
    const s = Math.sin(i * (Math.PI / 2)), q = -Math.cos(i * (Math.PI / 2)), at = r * 0.82, wing = r * 0.13;
    path.move(x + s * (at - wing) - q * wing, y + q * (at - wing) + s * wing); path.to(x + s * at, y + q * at); path.to(x + s * (at - wing) + q * wing, y + q * (at - wing) - s * wing);
  }
  p.ink(C.paper, 2.2, 1.4);
  path.start();
  path.bow(x + (held?.dx ?? 0) * k, y + (held?.dy ?? 0) * k, r * 0.42, 0, 7);
  path.fill(held ? C.paper : 'rgba(244,241,234,.7)');
  c.globalAlpha = 1;
  if (!words || held) return;
  p.text(words[0], x, y - r - 7, px(p, 13 * l.unit), C.paper, 0);
  p.text(words[1], x, y + r + 16 * l.unit, px(p, 13 * l.unit), C.paper, 0);
}

export function drawSlider(p: Pen, s: Box, unit: number, power: number, pressed: boolean): void {
  const at = p.snap(heightOf(s, power)), full = heightOf(s, 1), high = power > 1;
  p.rect(s.x, s.y, s.w, s.h, GLASS);
  p.rect(s.x, at, s.w, s.y + s.h - at, high ? 'rgba(234,217,78,.42)' : 'rgba(240,234,219,.3)');
  for (const q of [0.25, 0.5, 0.75]) p.rect(s.x, heightOf(s, q), s.w * 0.24, 1.4, LINE);
  p.rect(s.x, full, s.w, 1.6, C.signal);
  p.rect(s.x - 3, at - 3, s.w + 6, 6, C.halo);
  p.rect(s.x - 2, at - 2, s.w + 4, 4, pressed || high ? C.signal : C.paper);
  p.text(`${Math.round(power * 100)}`, s.x + s.w / 2, at + (power > 0.5 ? 19 : -8) * unit, px(p, 18 * unit), C.paper, 0, 'head', 3.2);
}
