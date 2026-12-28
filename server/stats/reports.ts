import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { REPORT_DAYS, cleanReport } from '../../src/net/report.ts';
import { Ledger } from './ledger.ts';

const DAY = 86_400_000, DAY_MAX = 8 * 1024 * 1024;
export const REPORT_FILE = /^reports-(\d{4}-\d{2}-\d{2})\.jsonl$/;
const dayOf = (at: number): string => new Date(at).toISOString().slice(0, 10);

/** One file a day. The lines hold no time: next to the record of visits it would tell whose report it is. */
export class Reports {
  private readonly ledger: Ledger;
  private swept = '';
  constructor(folder: string) { this.ledger = new Ledger(folder, DAY_MAX); }

  take(raw: unknown, now = Date.now()): boolean {
    const r = cleanReport(raw);
    if (r) this.ledger.put(`reports-${dayOf(now)}.jsonl`, `${JSON.stringify(r)}\n`);
    return r !== null;
  }
  async sweep(now = Date.now()): Promise<void> {
    const today = dayOf(now), oldest = dayOf(now - REPORT_DAYS * DAY);
    if (this.swept === today) return;
    this.swept = today;
    const { folder } = this.ledger, names = await readdir(folder).catch(() => []);
    await Promise.all(names.filter((n) => (REPORT_FILE.exec(n)?.[1] ?? oldest) < oldest).map((n) => rm(join(folder, n)).catch(() => { this.swept = ''; })));
  }
  flush(): Promise<void> { return this.ledger.flush(); }
}
