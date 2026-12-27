export type Reply<R> = { made: R } | { fault: string };
interface Ask<J, R> { job: J; done: (r: R) => void; failed: (e: Error) => void; }
interface Hand<J, R> { worker: Worker; ask: Ask<J, R> | null; }
const REST_MS = 500;

/** Workers that come with the first job and leave when none is left. */
export class Hands<J, R> {
  private readonly spawn: () => Worker;
  private readonly most: number;
  private readonly queue: Ask<J, R>[] = [];
  private readonly hands: Hand<J, R>[] = [];
  private leave = 0;
  constructor(spawn: () => Worker, most: number) { this.spawn = spawn; this.most = most; }
  ask(job: J): Promise<R> {
    if (typeof Worker === 'undefined') return Promise.reject(new Error('no workers here'));
    return new Promise((done, failed) => { this.queue.push({ job, done, failed }); this.next(); });
  }
  private next() {
    clearTimeout(this.leave);
    while (this.queue.length) {
      const hand = this.hands.find((h) => !h.ask) ?? (this.hands.length < this.most ? this.hire() : null);
      if (!hand) return;
      hand.ask = this.queue.shift()!;
      hand.worker.postMessage(hand.ask.job);
    }
    if (this.hands.every((h) => !h.ask)) this.leave = window.setTimeout(() => { for (const h of this.hands.splice(0)) h.worker.terminate(); }, REST_MS);
  }
  private hire(): Hand<J, R> {
    const hand: Hand<J, R> = { worker: this.spawn(), ask: null }, end = (f: (a: Ask<J, R>) => void) => { const { ask } = hand; hand.ask = null; if (ask) f(ask); this.next(); };
    hand.worker.onmessage = ({ data }: MessageEvent<Reply<R>>) => { end((a) => { if ('made' in data) a.done(data.made); else a.failed(new Error(data.fault)); }); };
    hand.worker.onerror = (e) => { hand.worker.terminate(); this.hands.splice(this.hands.indexOf(hand), 1); end((a) => { a.failed(new Error(e.message || 'a worker failed')); }); };
    this.hands.push(hand);
    return hand;
  }
}

interface Given<R> { made: R; give: Transferable[]; }
export function serve<J, R>(work: (job: J) => Given<R> | Promise<Given<R>>): void {
  self.onmessage = async ({ data }: MessageEvent<J>) => {
    let reply: Reply<R>, give: Transferable[] = [];
    try { const { made, give: g } = await work(data); reply = { made }; give = g; } catch (e) { reply = { fault: String(e) }; }
    (self as unknown as Worker).postMessage(reply, give);
  };
}
