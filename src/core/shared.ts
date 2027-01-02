export class Shared {
  private coming: Promise<void> | null = null;
  private failed = false;

  /** Stays true after a failure, so that what asks in every frame does not ask for ever. */
  get asked(): boolean { return this.coming !== null; }
  get(load: () => Promise<void>): Promise<void> {
    if (this.coming && !this.failed) return this.coming;
    const mine = this.coming = load();
    this.failed = false;
    mine.catch(() => { if (this.coming === mine) this.failed = true; });
    return mine;
  }
  forget(): void { this.coming = null; }
}
