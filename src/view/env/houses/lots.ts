import type { Chunk, Chunks } from './chunks.ts';

export class Lots<T> {
  readonly stale = new Set<T>();
  private readonly laid = new Map<T, Chunk[]>();
  private readonly chunks: Chunks;
  private readonly most: number;
  private readonly lay: (o: T) => void;
  private readonly gone: (o: T) => void;
  constructor(chunks: Chunks, most: number, lay: (o: T) => void, gone: (o: T) => void) { this.chunks = chunks; this.most = most; this.lay = lay; this.gone = gone; }
  get size(): number { return this.laid.size; }
  touch(hit: (o: T) => boolean) { let any = false; for (const o of this.laid.keys()) if (hit(o)) { this.stale.add(o); any = true; } return any; }
  drop(o: T) {
    const lot = this.laid.get(o);
    if (!lot) return;
    this.chunks.free(lot);
    this.laid.delete(o);
    this.stale.delete(o);
    this.gone(o);
  }
  update(near: readonly T[], pieces: number) {
    const stay = new Set(near);
    for (const o of [...this.laid.keys()]) if (!stay.has(o)) this.drop(o);
    let last = near.length - 1;
    for (const [i, o] of near.entries()) {
      if (this.laid.has(o) && !this.stale.has(o)) continue;
      if (pieces <= 0) return false;
      this.drop(o);
      for (; last > i && !this.chunks.fits(this.most); last--) this.drop(near[last]!);
      if (!this.chunks.fits(this.most)) return true;
      const lot = this.chunks.gather(() => { this.lay(o); });
      this.laid.set(o, lot);
      pieces -= lot.length;
    }
    return true;
  }
}
