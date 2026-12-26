import { store } from './store.ts';

const ENOUGH = 40, LONG_S = 10, WINDOW_MS = 1000, LOST_MS = 1500;

export interface Moment { cap: number; programs: number; fighting: boolean; }

export class Slowness {
  private from = 0;
  private last = 0;
  private frames = 0;
  private built = 0;
  private slowS = 0;
  private slowFrames = 0;

  tick(now: number, { cap, programs, fighting }: Moment): number | null {
    const upset = !fighting || programs !== this.built || now - this.last > LOST_MS;
    this.last = now;
    this.built = programs;
    if (upset) { this.from = now; this.frames = 0; return null; }
    this.frames++;
    const s = (now - this.from) / 1000;
    if (s * 1000 < WINDOW_MS) return null;
    if (this.frames / s < (cap ? Math.min(ENOUGH, cap * 0.85) : ENOUGH)) { this.slowS += s; this.slowFrames += this.frames; } else this.slowS = this.slowFrames = 0;
    this.from = now;
    this.frames = 0;
    if (this.slowS < LONG_S) return null;
    const fps = Math.round(this.slowFrames / this.slowS);
    this.slowS = this.slowFrames = 0;
    return fps;
  }
}

export function noteSlow(fps: number): void {
  const { slow, settings } = store.get();
  if (slow === null && !settings.graphics.floorSet) store.set({ slow: fps });
}
export const floorFor = (fps: number, least: number): number => [60, 45].find((f) => fps / least ** 2 >= f * 0.95) ?? 30;
