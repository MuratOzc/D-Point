import type { V3 } from '../../../core/types/ids.ts';
import type { Detailer } from './detail.ts';

export function ramp(y0: number, z0: number, y1: number, z1: number): { y: (z: number) => number; n: V3 } {
  const k = (y1 - y0) / (z1 - z0), l = Math.hypot(1, k);
  return { y: (z) => y0 + (z - z0) * k, n: [0, 1 / l, -k / l] };
}
export function number(d: Detailer, text: string, h: number, x: number, y: number, z: number, lean = 0): void {
  for (const s of [1, -1]) d.place([x * s, y, z], [0, (s * Math.PI) / 2, 0], () => { d.place([0, 0, 0], [-lean, 0, 0], () => { d.digits(text, h, 'white'); }); });
}
