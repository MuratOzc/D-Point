import { damp } from '../../core/math.ts';
import { keyLabel, type ActionId, type Realm } from '../input/keys.ts';
import { isSign } from '../input/pad/signs.ts';
import { C } from '../../view/colours.ts';
import type { Pen } from './pen.ts';

interface Bit { s: string; key: boolean; sign?: boolean; }
const SIGN = 21;
const parsed = new Map<string, Bit[]>();
export function hintBits(line: string): Bit[] {
  let b = parsed.get(line);
  if (b) return b;
  b = line.split(/(\[.[^\]]*\])/).map((s) => (s.startsWith('[') ? { s: s.slice(1, -1), key: true, sign: isSign(s[1]) } : { s: s.trim(), key: false })).filter((x) => x.s);
  if (parsed.size > 200) parsed.clear();
  parsed.set(line, b);
  return b;
}

export const cap = (id: ActionId, realm?: Realm): string => `[${keyLabel(id, realm)}]`;
const KEY = 16, WORD = 20;
export const lineWidth = (p: Pen, bits: readonly Bit[]): number => bits.reduce((w, b) => w + (b.sign ? p.width(b.s, SIGN) : b.key ? Math.max(28 * p.k, p.width(b.s, KEY) + 13 * p.k) : p.width(b.s, WORD)) + 8 * p.k, -8 * p.k);
export function drawBits(p: Pen, bits: readonly Bit[], x: number, y: number, color: string, on: string | null = null): number {
  const { k } = p;
  for (const b of bits) {
    if (b.sign) { p.text(b.s, x, y + 1.5 * k, SIGN, color, -1, 'text', 0); x += p.width(b.s, SIGN) + 8 * k; } else if (b.key) {
      const kw = Math.max(28 * k, p.width(b.s, KEY) + 13 * k);
      if (on) p.round(x, y - 21 * k, kw, 28 * k, 3 * k, color); else { p.c.strokeStyle = color; p.c.lineWidth = 1.6 * k; p.c.strokeRect(x + 0.8 * k, y - 20.2 * k, kw - 1.6 * k, 26.4 * k); }
      p.text(b.s, x + kw / 2, y - 1.4 * k, KEY, on ?? color, 0, 'text', 0);
      x += kw + 8 * k;
    } else { p.text(b.s, x, y, WORD, color, -1, 'text', 0); x += p.width(b.s, WORD) + 8 * k; }
  }
  return x;
}

export interface Hint { id: string; text: string; tail?: string; }
export class HintLine {
  private hint: Hint = { id: '', text: '' };
  private shown = 0;
  draw(p: Pen, want: Hint | null, from: number | 'middle', y: number, dt: number) {
    if (want && (this.shown < 0.05 || want.id === this.hint.id)) this.hint = want;
    const on = want !== null && want.id === this.hint.id;
    this.shown = damp(this.shown, on ? 1 : 0, on ? 14 : 22, dt);
    if (this.shown < 0.05) return;
    const { k, c } = p, h = 42 * k, pad = 14 * k, bits = hintBits(this.hint.text);
    let w = pad * 2 + lineWidth(p, bits);
    const tail = this.hint.tail;
    if (tail) w += p.width(tail, 16) + 16 * k;
    const x = from === 'middle' ? (p.w - w) / 2 : from;
    c.globalAlpha = Math.min(1, this.shown * 1.05);
    p.rect(x, y - h, w, h, C.plate);
    const q = drawBits(p, bits, x + pad, y - 14 * k, C.paper);
    if (tail) p.text(tail, q + 8 * k, y - 14 * k, 16, C.dim, -1, 'text', 0);
    c.globalAlpha = 1;
  }
}
