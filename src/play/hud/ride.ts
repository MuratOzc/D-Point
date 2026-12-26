import { C, teamColor } from '../../view/colours.ts';
import type { RideWords } from '../ride.ts';
import { drawBits, hintBits, lineWidth } from './hint.ts';
import type { Pen } from './pen.ts';

const KEYS = hintBits('[Right mouse] Previous [Left mouse] Next'), BACK = hintBits('[Space] Deploy');

export function drawRide(p: Pen, r: RideWords): void {
  const { k, w, h } = p, x = w / 2, pad = 12 * k, apart = 22 * k, low = h - 26 * k, y = low - 10.5 * k, keys = lineWidth(p, KEYS), back = lineWidth(p, BACK), room = p.width('Ready in 5', 17), wide = pad * 2 + keys + (r.backS === null ? 0 : apart * 2 + back + room);
  p.text(r.name, x, low - 68 * k, 32, teamColor(r.team), 0, 'head', 3.6);
  p.text(r.vehicle, x, low - 45 * k, 18, C.paper, 0);
  p.plate(x - wide / 2, low - 32 * k, wide, 32 * k, C.plate);
  drawBits(p, KEYS, x - wide / 2 + pad, y, C.paper);
  if (r.backS === null) return;
  drawBits(p, BACK, x - wide / 2 + pad + keys + apart, y, C.paper);
  p.text(r.backS > 0 ? `Ready in ${r.backS}` : 'Ready', x + wide / 2 - pad - room, y, 17, r.backS > 0 ? C.dim : C.signal, -1, 'text', 0);
}
