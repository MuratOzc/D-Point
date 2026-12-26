import { clamp } from './grid.ts';
import type { Deck } from '../design/scatter.ts';

const DECK_CELL = 32;

export class DeckGrid {
  private readonly cells: (Deck[] | undefined)[] = [];
  private readonly n: number;
  private readonly half: number;
  constructor(decks: readonly Deck[], half: number) {
    this.half = half;
    this.n = Math.ceil((2 * half) / DECK_CELL);
    for (const d of decks) {
      const r = Math.hypot(d.length, d.width) / 2, a = (v: number) => clamp(Math.floor((v + half) / DECK_CELL), 0, this.n - 1);
      for (let j = a(d.z - r); j <= a(d.z + r); j++) for (let i = a(d.x - r); i <= a(d.x + r); i++) (this.cells[j * this.n + i] ??= []).push(d);
    }
  }
  under(x: number, z: number, y: number, gone: ReadonlySet<number>) {
    const list = this.cells[((z + this.half) / DECK_CELL | 0) * this.n + ((x + this.half) / DECK_CELL | 0)];
    if (!list) return null;
    let best: Deck | null = null;
    for (const d of list) {
      if (d.deckY > y + 1.5 || (best && best.deckY >= d.deckY)) continue;
      const dx = x - d.x, dz = z - d.z, c = Math.cos(d.yaw), s = Math.sin(d.yaw);
      if (Math.abs(dx * c - dz * s) <= d.length / 2 && Math.abs(dx * s + dz * c) <= d.width / 2 && !gone.has(d.prop.id)) best = d;
    }
    return best;
  }
}
