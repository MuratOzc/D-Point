import type { V3 } from '../../core/types/ids.ts';
import type { SimEvent } from '../../core/types/events.ts';
import { readIds, writeIds } from '../ids.ts';
import { ByteReader, ByteWriter } from '../wire.ts';

export const S_BREAK = 3;
type PropEvent = Extract<SimEvent, { t: 'prop' }>;
const BREAK_SPEED = 8;
export function encodeBreaks(time: number, list: PropEvent[]): Uint8Array<ArrayBuffer> {
  const groups = new Map<string, { dir: V3; ids: number[] }>();
  for (const e of list) {
    const l = Math.hypot(...e.dir) || 1, key = `${e.dir.map((v) => Math.round((v / l) * 127)).join()},${Math.round(l * BREAK_SPEED)}`, g = groups.get(key);
    if (g) g.ids.push(e.propId); else groups.set(key, { dir: e.dir, ids: [e.propId] });
  }
  const w = new ByteWriter();
  w.u8(S_BREAK);
  w.time(time);
  w.varint(groups.size);
  for (const { dir: [x, y, z], ids } of groups.values()) {
    const l = Math.hypot(x, y, z) || 1;
    w.dir8(x / l, y / l, z / l);
    w.u8(Math.min(255, Math.round(l * BREAK_SPEED)));
    writeIds(w, ids);
  }
  return w.finish();
}
export function decodeBreaks(b: ArrayBuffer | Uint8Array): { time: number; list: PropEvent[] } {
  const r = new ByteReader(b), list: PropEvent[] = [];
  if (r.u8() !== S_BREAK) throw new RangeError('not a break message');
  const time = r.time();
  for (let n = r.varint(); n > 0; n--) {
    const u = r.dir8(), l = r.u8() / BREAK_SPEED, dir: V3 = [u[0] * l, u[1] * l, u[2] * l];
    for (const propId of readIds(r)) list.push({ t: 'prop', propId, dir });
  }
  return { time, list };
}
