const STEP_MS = 17067 / 1024;

export class PageClock {
  held = false;
  private at = 0;
  private late = 0;
  private id = 0;
  private asked = false;
  private over = false;
  private readonly jobs = new Map<number, FrameRequestCallback>();
  private readonly raf = window.requestAnimationFrame.bind(window);
  readonly wall = performance.now.bind(performance);

  constructor() {
    window.requestAnimationFrame = (f) => { this.jobs.set(++this.id, f); this.ask(); return this.id; };
    window.cancelAnimationFrame = (n) => { this.jobs.delete(n); };
    performance.now = () => (this.held ? this.at : this.wall() - this.late);
  }
  private ask() {
    if (this.held || this.asked) return;
    this.asked = true;
    this.raf((t) => { this.asked = false; if (!this.held) this.turn(t - this.late); });
  }
  private turn(t: number) {
    if (this.over) return;
    const now = [...this.jobs.values()];
    this.jobs.clear();
    for (const f of now) try { f(t); } catch (e) { reportError(e); }
  }
  /** Nothing of this page's frames runs any more. */
  end() { this.over = true; this.jobs.clear(); }
  hold() {
    if (!this.held) { this.at = Math.ceil((this.wall() - this.late) * 1024) / 1024; this.held = true; }
    return this.at;
  }
  go() {
    if (!this.held) return;
    this.late = this.wall() - this.at;
    this.held = false;
    if (this.jobs.size) this.ask();
  }
  step(ms = STEP_MS) { this.at += ms; this.turn(this.at); }
  breathe(): Promise<void> { return new Promise((r) => { this.raf(() => { setTimeout(r); }); }); }
}
