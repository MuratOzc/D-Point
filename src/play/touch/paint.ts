import { clamp } from '../../core/math.ts';
import { C } from '../../view/colours.ts';
import type { Slot } from '../hud/bar.ts';
import { KILL_MARK, drawKillMark, type KillKind } from '../hud/glyphs.ts';
import type { Pen } from '../hud/pen.ts';
import type { ArtId, Pictures } from '../hud/pictures.ts';
import { heightOf } from './fingers.ts';
import type { Box, Button, Layout } from './layout.ts';

const GLASS = 'rgba(12,16,14,.42)', LINE = 'rgba(240,234,219,.72)', PRESSED = 'rgba(240,234,219,.3)', ART = 46;

/** One size for every button: another one empties the store of drawn pictures. */
export function drawArt(p: Pen, pictures: Pictures, id: ArtId, x: number, y: number, unit: number, dim = false): void {
  const a = pictures.at(id, Math.round(ART * unit * p.dpr), dim);
  if (a) p.c.drawImage(a, p.snap(x - a.width / p.dpr / 2), p.snap(y - a.height / p.dpr / 2), a.width / p.dpr, a.height / p.dpr);
}
const px = (p: Pen, size: number) => size / p.k;

export interface Face { art?: ArtId; text?: string; sign?: 'sight' | 'pause' | 'close' | 'plus' | 'minus' | 'left' | 'right'; amount?: string; tone?: Slot['tone']; lit?: boolean; on?: boolean; next?: boolean; alarm?: boolean; progress?: number; clock?: string; }
export const faceOf = (s: Slot): Face => ({ art: s.picture, amount: s.tag ?? s.amount, tone: s.tone, lit: s.lit, on: s.on, next: s.next, alarm: s.alarm, progress: s.progress, clock: s.clock });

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
  p.ink(color, kind === 'pause' ? 3.6 : 2.6, 1.6);
}

export function drawTile(p: Pen, pictures: Pictures, b: Button, f: Face, unit: number, pressed: boolean): void {
  const { c } = p, x = p.snap(b.x), y = p.snap(b.y), w = p.snap(b.w), h = p.snap(b.h), mx = x + w / 2, my = y + h / 2, lit = f.lit !== false, moving = f.progress !== undefined;
  p.rect(x, y, w, h, !f.art ? GLASS : f.art.startsWith('gun_') ? 'rgba(150,157,144,.82)' : 'rgba(82,91,83,.72)');
  if (f.art) drawArt(p, pictures, f.art, mx, my, unit, !lit || moving);
  if (moving) p.rect(x, y + h * (1 - clamp(f.progress!, 0, 1)), w, h * clamp(f.progress!, 0, 1), 'rgba(240,234,219,.24)');
  if (pressed) p.rect(x, y, w, h, PRESSED);
  if (f.sign) sign(p, f.sign, mx, my, Math.min(w, h) / 2 / 0.86, C.paper);
  if (f.text) p.text(f.text, mx, my + 5.5 * unit, px(p, 15.5 * unit), lit ? C.paper : C.dim, 0, 'text', 2.4);
  if (moving && f.clock) p.text(f.clock, mx, my + 7 * unit, px(p, 20 * unit), C.paper, 0, 'head', 4);
  else if (f.amount) { const small = /[a-z%]/i.test(f.amount); p.text(f.amount, x + w - 3 * unit, y + h - 4 * unit, px(p, (small ? 12.5 : 19) * unit), f.tone === 'none' ? C.red : f.tone === 'low' ? C.signal : lit ? C.paper : C.dim, 1, small ? 'text' : 'head', 3.4); }
  if (f.next) { p.path.start(); p.path.move(mx - 7, y); p.path.to(mx + 7, y); p.path.to(mx, y + 7); p.path.close(); p.path.fill(C.signal); }
  c.strokeStyle = f.alarm ? C.red : f.on ? C.paper : 'rgba(240,234,219,.3)';
  c.lineWidth = f.alarm || f.on ? 2.4 : 1;
  c.strokeRect(x + 1, y + 1, w - 2, h - 2);
}

export interface Shot { mark: KillKind; ready: boolean; share: number | null; clock: string; }
export function drawTrigger(p: Pen, b: Button, s: Shot, unit: number, pressed: boolean): void {
  const r = b.w / 2, x = b.x + r, y = b.y + r, { path } = p;
  path.start();
  path.bow(x, y, r, 0, 7);
  path.fill(pressed ? PRESSED : GLASS);
  path.stroke(s.share === null ? LINE : 'rgba(240,234,219,.26)', 2.4);
  if (s.share !== null) p.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + clamp(s.share, 0, 1) * Math.PI * 2, C.signal, 3.4, 1.4);
  if (s.clock) { p.text(s.clock, x, y + 9 * unit, px(p, 27 * unit), C.paper, 0, 'head', 3.4); return; }
  const size = r * 0.62;
  drawKillMark(p, s.mark, x - (KILL_MARK[s.mark].w * size) / 40, y, size, s.ready ? C.paper : C.faint);
}

export function drawStick(p: Pen, l: Layout, held: { x: number; y: number; dx: number; dy: number } | null, words: readonly [up: string, down: string] | null): void {
  const { x, y, r } = held ? { ...held, r: l.stick!.r } : l.stick!, { c, path } = p, far = Math.hypot(held?.dx ?? 0, held?.dy ?? 0), k = far > r ? r / far : 1;
  c.globalAlpha = held ? 0.9 : 0.55;
  path.start();
  path.bow(x, y, r, 0, 7);
  path.fill('rgba(12,16,14,.3)');
  path.stroke(LINE, 1.8);
  path.start();
  for (let i = 0; i < 4; i++) {
    const s = Math.sin(i * (Math.PI / 2)), q = -Math.cos(i * (Math.PI / 2)), at = r * 0.82, wing = r * 0.13;
    path.move(x + s * (at - wing) - q * wing, y + q * (at - wing) + s * wing); path.to(x + s * at, y + q * at); path.to(x + s * (at - wing) + q * wing, y + q * (at - wing) - s * wing);
  }
  p.ink(C.paper, 2.2, 1.4);
  path.start();
  path.bow(x + (held?.dx ?? 0) * k, y + (held?.dy ?? 0) * k, r * 0.42, 0, 7);
  path.fill(held ? 'rgba(240,234,219,.6)' : 'rgba(240,234,219,.26)');
  path.stroke(C.halo, 1.4);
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
