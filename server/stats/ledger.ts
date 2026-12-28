import { appendFileSync } from 'node:fs';
import { mkdir, open } from 'node:fs/promises';
import { join } from 'node:path';
import { fileOf, type Line } from './lines.ts';

const FLUSH_MS = 1000, RETRY_MS = 20_000, WAITING_MAX = 5000;
const FILE_MAX = 64 * 1024 * 1024;

/** Appends lines to files, one after the other. Never throws and never makes the caller wait; `problem` says why nothing arrives. */
export class Ledger {
  readonly folder: string;
  problem: string | null = null;
  onProblem: ((code: string) => void) | null = null;
  private readonly max: number;
  private waiting: { file: string; text: string }[] = [];
  private timer: NodeJS.Timeout | null = null;
  private writing: Promise<void> | null = null;
  private current = { file: '', bytes: 0 };

  constructor(folder: string, max = FILE_MAX) { this.folder = folder; this.max = max; }

  write(l: Line) { this.put(fileOf(l.at), `${JSON.stringify(l)}\n`); }
  put(file: string, text: string) {
    this.waiting.push({ file, text });
    if (this.waiting.length > WAITING_MAX) this.waiting.shift();
    this.timer ??= setTimeout(() => void this.flush(), this.problem ? RETRY_MS : FLUSH_MS).unref();
  }
  flush() {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    this.writing ??= this.empty().finally(() => { this.writing = null; });
    return this.writing;
  }
  flushNow() {
    try { for (const { file, text } of this.waiting.splice(0)) appendFileSync(join(this.folder, file), text); } catch { }
  }
  private async empty() {
    while (this.waiting.length) {
      const { file } = this.waiting[0], n = this.waiting.findIndex((w) => w.file !== file), batch = this.waiting.splice(0, n < 0 ? this.waiting.length : n);
      try {
        await this.append(file, batch.map((w) => w.text).join(''));
        this.problem = null;
      } catch (e) {
        const code = (e as NodeJS.ErrnoException).code ?? String(e), news = code !== this.problem;
        if (code !== 'FULL') this.waiting.unshift(...batch);
        this.waiting.splice(0, this.waiting.length - WAITING_MAX);
        this.current.file = '';
        this.problem = code;
        if (news) this.onProblem?.(code);
        this.timer ??= setTimeout(() => void this.flush(), RETRY_MS).unref();
        return;
      }
    }
  }
  private async append(file: string, text: string) {
    if (this.current.file !== file) await mkdir(this.folder, { recursive: true });
    const f = await open(join(this.folder, file), 'a+');
    try {
      let head = '';
      if (this.current.file !== file) {
        const { size } = await f.stat(), last = Buffer.alloc(1);
        if (size) await f.read(last, 0, 1, size - 1);
        if (size && last[0] !== 10) head = '\n';
        this.current = { file, bytes: size };
      }
      if (this.current.bytes > this.max) throw Object.assign(new Error('the file of this month is full'), { code: 'FULL' });
      const bytes = Buffer.from(head + text);
      await f.appendFile(bytes);
      this.current.bytes += bytes.length;
    } finally { await f.close(); }
  }
}
