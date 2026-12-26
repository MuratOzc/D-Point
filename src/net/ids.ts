import { ByteReader, ByteWriter } from './wire.ts';

export function writeIds(w: ByteWriter, ids: Iterable<number>): void {
  const all = [...new Set(ids)].sort((a, b) => a - b), runs: number[] = [];
  let end = 0;
  for (let i = 0; i < all.length;) {
    let n = 1;
    while (all[i + n] === all[i] + n) n++;
    runs.push(all[i] - end, n - 1);
    end = all[i] + n;
    i += n;
  }
  w.varint(runs.length / 2);
  for (const v of runs) w.varint(v);
}
const MAX_IDS = 1e6;
export function readIds(r: ByteReader): number[] {
  const out: number[] = [];
  let at = 0;
  for (let n = r.varint(); n > 0; n--) {
    at += r.varint();
    const end = at + r.varint() + 1;
    if (out.length + end - at > MAX_IDS) throw new RangeError('too many ids');
    while (at < end) out.push(at++);
  }
  return out;
}
export function packIds(ids: Iterable<number>): string {
  const w = new ByteWriter();
  writeIds(w, ids);
  let s = '';
  for (const b of w.finish()) s += String.fromCharCode(b);
  return btoa(s);
}
export const unpackIds = (s: string): number[] => readIds(new ByteReader(Uint8Array.from(atob(s), (c) => c.charCodeAt(0))));
