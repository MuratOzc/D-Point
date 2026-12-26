import type { PropKind } from '../types.ts';
import { part, solid, type Part, type Solid } from './solid.ts';
import { SOLID_DATA } from './solids.data.ts';

const known = new Map<string, readonly Solid[]>();
export function solidsOf(kind: PropKind): readonly Solid[] {
  let looks = known.get(kind);
  if (looks) return looks;
  const text = atob(SOLID_DATA[kind] ?? ''), bytes = new Uint8Array(text.length), d = new Int16Array(bytes.buffer), out: Solid[] = [];
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  for (let i = 0; i < d.length;) {
    const n = d[i++]!;
    if (n < 0) { out.push(out[-n - 1]!); continue; }
    const parts: Part[] = [];
    for (let k = 0; k < n; k++) { const m = 3 * d[i++]!, pts = new Float64Array(m); for (let q = 0; q < m; q++) pts[q] = d[i + q] / 100; parts.push(part(pts)); i += m; }
    out.push(solid(parts));
  }
  known.set(kind, (looks = out));
  return looks;
}
