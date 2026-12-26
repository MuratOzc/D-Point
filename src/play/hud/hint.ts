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
export const lineWidth = (p: Pen, bits: readonly Bit[]): number => bits.reduce((w, b) => w + (b.sign ? p.width(b.s, SIGN) : b.key ? p.width(b.s, 16) + 12 * p.k : p.width(b.s, 17)) + 7 * p.k, -7 * p.k);
export function drawBits(p: Pen, bits: readonly Bit[], x: number, y: number, color: string): number {
  const { k } = p;
  for (const b of bits) {
    if (b.sign) { p.text(b.s, x, y + 1.5 * k, SIGN, color, -1, 'text', 0); x += p.width(b.s, SIGN) + 7 * k; } else if (b.key) {
      const kw = p.width(b.s, 16) + 12 * k;
      p.round(x, y - 15.5 * k, kw, 20 * k, 3 * k, C.paper);
      p.text(b.s, x + kw / 2, y, 16, C.ink, 0, 'text', 0);
      x += kw + 7 * k;
    } else { p.text(b.s, x, y, 17, color, -1, 'text', 0); x += p.width(b.s, 17) + 7 * k; }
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
    const { k, c } = p, h = 32 * k, pad = 12 * k, bits = hintBits(this.hint.text);
    let w = pad * 2 + lineWidth(p, bits);
    const tail = this.hint.tail;
    if (tail) w += p.width(tail, 13) + 14 * k;
    const x = from === 'middle' ? (p.w - w) / 2 : from;
    c.globalAlpha = Math.min(1, this.shown * 1.05);
    p.rect(x, y - h, w, h, C.plate);
    const q = drawBits(p, bits, x + pad, y - 10.5 * k, C.paper);
    if (tail) p.text(tail, q + 7 * k, y - 10.5 * k, 13, C.dim, -1, 'text', 0);
    c.globalAlpha = 1;
  }
}
