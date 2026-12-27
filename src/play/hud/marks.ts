import { clamp } from '../../core/math.ts';
import type { Team } from '../../core/types/ids.ts';
import type { ZoneState } from '../../core/types/state.ts';
import { C, side, teamColor } from '../../view/colours.ts';
import { drawBits, hintBits, lineWidth } from './hint.ts';
import { T, type Pen } from './pen.ts';

const EDGE = 'rgba(14,17,19,.7)', STEPS = 24;
type Paint = (c: CanvasRenderingContext2D) => void;
export const foe = (t: Team | null): boolean => t !== null && t !== side.us;

/** Ours and free ones upright with a point, theirs on the corner. `s` is the side of the upright board, x and y its middle. */
export function pin(p: Pen, z: Pick<ZoneState, 'id' | 'owner' | 'control'>, x: number, y: number, s: number, tip = false, moves = false): void {
  const them = foe(z.owner), part = Math.round(clamp(Math.abs(z.control), 0, 1) * STEPS) / STEPS, ink = teamColor(z.control > 0 ? 'blue' : 'red'), h = s / 2, far = s * 0.64, low = them ? far : h, w = Math.max(1.2, s * 0.05);
  const outline = (c: CanvasRenderingContext2D) => {
    c.beginPath();
    if (them) { c.moveTo(0, -far); c.lineTo(far, 0); c.lineTo(0, far); c.lineTo(-far, 0); } else {
      c.moveTo(-h, -h); c.lineTo(h, -h); c.lineTo(h, h);
      if (tip) { c.lineTo(s * 0.14, h); c.lineTo(0, s * 0.68); c.lineTo(-s * 0.14, h); }
      c.lineTo(-h, h);
    }
    c.closePath();
  };
  const paint: Paint = (c) => {
    outline(c);
    c.strokeStyle = EDGE;
    c.lineWidth = w * 2;
    c.stroke();
    c.fillStyle = C.paper;
    c.fill();
    if (part > 0) { c.save(); outline(c); c.clip(); c.fillStyle = ink; c.fillRect(-far, part >= 1 ? -far : low - 2 * low * part, far * 2, far * 3); c.restore(); }
    c.fillStyle = C.ink;
    c.font = `800 semi-condensed ${s * 0.6}px Archivo,sans-serif`;
    c.textAlign = 'center';
    c.fillText(z.id, 0, s * 0.21);
  };
  const key = `pin${z.id}${them}${tip}${part}${ink}${s.toFixed(2)}${p.ready}`, box = [-far - w, -far - w, far + w, Math.max(far, tip ? s * 0.68 : 0) + w] as const;
  if (moves) p.path.stamp(key, x, y, box, paint); else p.path.fixed(key, x, y, box, paint);
}

export function unit(p: Pen, x: number, y: number, s: number, team: Team | null): void {
  const color = teamColor(team), rim = Math.max(1, s * 0.13), h = s / 2;
  if (!foe(team)) { p.rect(x - h - rim, y - h - rim, s + rim * 2, s + rim * 2, C.ink); p.rect(x - h, y - h, s, s, color); return; }
  const at = s * 0.68;
  p.path.stamp(`foe${s.toFixed(2)}${color}`, x, y, [-at - rim * 2, -at - rim * 2, at + rim * 2, at + rim * 2], (c) => {
    c.beginPath();
    c.moveTo(0, -at); c.lineTo(at, 0); c.lineTo(0, at); c.lineTo(-at, 0);
    c.closePath();
    c.fillStyle = color;
    c.fill();
    c.strokeStyle = C.ink;
    c.lineWidth = rim;
    c.stroke();
  });
}

let soft: OffscreenCanvas | null = null;
export function glow(p: Pen, x: number, y: number, w: number, h: number): void {
  if (!soft) {
    soft = new OffscreenCanvas(64, 64);
    const c = soft.getContext('2d')!, g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(14,17,19,.7)');
    g.addColorStop(0.6, 'rgba(14,17,19,.42)');
    g.addColorStop(1, 'rgba(14,17,19,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  }
  p.c.drawImage(soft, x - w / 2, y - h / 2, w, h);
}

/** A red board with what is wrong and what to press. Gives back where the next one may begin. */
export function alarm(p: Pen, top: number, head: string, line = '', color: string = C.red): number {
  const { r, k } = p, bits = hintBits(line), hw = p.width(head, T.t4, 'head'), lw = line ? lineWidth(p, bits) + 1.4 * r : 0, w = hw + lw + 4 * r, x = p.snap(p.w / 2 - w / 2), y = p.snap(top);
  p.plate(x, y, w, 6 * r, color);
  p.text(head, x + 2 * r, y + 4.1 * r, T.t4, C.ink, -1, 'head', 0);
  if (line) drawBits(p, bits, x + 3.4 * r + hw, y + 3 * r + 7 * k, C.ink, C.paper);
  return y + 6.8 * r;
}
export function note(p: Pen, top: number, text: string, z: Pick<ZoneState, 'id' | 'owner' | 'control'> | null = null, tail = ''): number {
  const { r } = p, tw = p.width(text, T.t4, 'head'), sw = z ? 5.2 * r : 0, ew = tail ? p.width(tail, T.t4, 'head') + 1.4 * r : 0, w = tw + sw + ew + 4.4 * r, h = 5.4 * r, x = p.snap(p.w / 2 - w / 2), y = p.snap(top);
  p.plate(x, y, w, h, C.plate);
  if (z) pin(p, z, x + 3.9 * r, y + h / 2 - (foe(z.owner) ? 0 : 0.2 * r), 3.2 * r, true);
  p.text(text, x + 2.2 * r + sw, y + 3.8 * r, T.t4, C.paper, -1, 'head', 0);
  if (tail) p.text(tail, x + w - 2.2 * r, y + 3.8 * r, T.t4, C.signal, 1, 'head', 0);
  return y + h + 0.6 * r;
}
