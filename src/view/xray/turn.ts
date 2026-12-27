import type { HitReport } from '../../core/types/hits.ts';

export const HOLD_S = { damage: 5, none: 3 } as const;
export const STAND_S = { kill: 3, damage: 2 } as const;
export const MAX_BURST = 14, MAX_MARKS = 120, OUT_S = 0.25;

export interface Beat { report: HitReport; start: number; verdict: number; }
export interface Listener { begin(r: HitReport): void; tell(r: HitReport): void; }

export const RANK: Record<HitReport['outcome'], number> = { kill: 5, pen: 4, external: 2, splash: 2, nopen: 1, ricochet: 1 };
export const harmed = (r: HitReport): boolean => r.outcome === 'kill' || r.parts.some((p) => p.killed || p.after < p.before);
export const worthShowing = (r: HitReport): boolean => r.shellType !== 'MG' || harmed(r);
const weight = (list: readonly HitReport[]) => Math.max(...list.map((r) => (r.outcome === 'kill' ? 2 : harmed(r) ? 1 : 0)));
const sameVehicle = (a: HitReport, b: HitReport) => a.victimId === b.victimId && a.victimDef === b.victimDef;

export const endOf = (list: readonly Beat[]): number => Math.max(...list.map((b) => b.verdict)) + (list.some((b) => harmed(b.report)) ? HOLD_S.damage : HOLD_S.none);
export const standsTill = (list: readonly Beat[]): number => Math.max(0, ...list.map((b) => (b.report.outcome === 'kill' ? b.verdict + STAND_S.kill : harmed(b.report) ? b.verdict + STAND_S.damage : 0)));
export function turnOf(list: readonly Beat[], t: number, r: HitReport): 'add' | 'wait' | 'take' {
  if (sameVehicle(list[list.length - 1].report, r)) return 'add';
  return t < standsTill(list) ? 'wait' : 'take';
}
export function queueUp(waiting: readonly HitReport[], r: HitReport): HitReport[] {
  if (!waiting.length) return [r];
  if (sameVehicle(waiting[0], r)) return [...waiting, r].slice(-MAX_BURST);
  return weight([r]) >= weight(waiting) ? [r] : [...waiting];
}

export class HitClock {
  listener: Listener | null = null;
  private list: Beat[] = [];
  private waiting: HitReport[] = [];
  private t = 0;
  get on(): boolean { return this.list.length > 0; }
  get shade(): number { return this.on ? Math.min(1, (endOf(this.list) - this.t) / OUT_S) : 0; }
  play(r: HitReport) {
    const turn = this.on ? turnOf(this.list, this.t, r) : 'take';
    if (turn === 'wait') { this.waiting = queueUp(this.waiting, r); return; }
    if (turn === 'take') { this.list = []; this.t = 0; this.listener?.begin(r); }
    this.list.push({ report: r, start: this.t, verdict: this.t });
    if (this.list.length > MAX_BURST) this.list.splice(this.list.findIndex((b) => b.report.outcome !== 'kill'), 1);
    this.listener?.tell(r);
  }
  update(dt: number) {
    if (!this.on) return;
    this.t += dt;
    if (this.waiting.length && this.t >= standsTill(this.list)) { const next = this.waiting; this.stop(); for (const r of next) this.play(r); } else if (this.t >= endOf(this.list)) this.stop();
  }
  stop() { this.list = []; this.waiting = []; }
}
