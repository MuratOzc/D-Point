const STEP_MS = 0.25, MOST_MS = 250, FREEZE_MS = 100;

/** Counts frames by how long they took, so that a battle of any length needs the same little memory. */
export class Meter {
  seconds = 0;
  freezes = 0;
  private frames = 0;
  private spent = 0;
  private work = 0;
  private gpu = 0;
  private gpuFrames = 0;
  private last = 0;
  private readonly slots = new Uint32Array(MOST_MS / STEP_MS + 1);

  /** The next frame starts a new count of time: what lies before it was no picture of the battle. */
  skip(): void { this.last = 0; }
  frame(now: number, workMs: number, gpuMs: number): void {
    const gap = now - this.last, first = !this.last;
    this.last = now;
    if (first) return;
    this.frames++;
    this.seconds += gap / 1000;
    this.work += workMs;
    if (gpuMs > 0) { this.gpu += gpuMs; this.gpuFrames++; }
    if (gap > FREEZE_MS) this.freezes++;
    const slot = Math.min(this.slots.length - 1, Math.max(1, Math.round(gap / STEP_MS)));
    this.slots[slot]!++;
    this.spent += slot * STEP_MS;
  }
  get fps(): number | null { return this.frames ? Math.round(1000 * this.frames / this.spent) : null; }
  get low(): number | null {
    if (!this.frames) return null;
    const count = Math.ceil(this.frames / 100);
    let left = count, ms = 0;
    for (let i = this.slots.length - 1; left > 0; i--) { const n = Math.min(left, this.slots[i]!); ms += n * i * STEP_MS; left -= n; }
    return Math.round(1000 * count / ms);
  }
  get workMs(): number | null { return this.frames ? this.work / this.frames : null; }
  get gpuMs(): number | null { return this.gpuFrames ? this.gpu / this.gpuFrames : null; }
}
