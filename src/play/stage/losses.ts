const SPAN_MS = 120_000, MOST = 3, PATIENCE_MS = 5000;

/** When a graphics card that lets go of the picture is worth another try. */
export class Losses {
  private readonly at: number[] = [];
  private total = 0;
  private waited = 0;
  private seen = 0;

  lost(now: number): void {
    while (this.at.length && now - this.at[0] > SPAN_MS) this.at.shift();
    this.at.push(now);
    this.total++;
    this.waited = 0;
    this.seen = now;
  }
  get count(): number { return this.total; }
  get spent(): boolean { return this.at.length >= MOST; }
  get again(): boolean { return this.at.length > 1; }
  /** True once the browser has had its time; a page that nobody sees does not count. */
  overdue(now: number, visible: boolean): boolean {
    if (visible) this.waited += now - this.seen;
    this.seen = now;
    return this.waited > PATIENCE_MS;
  }
}
