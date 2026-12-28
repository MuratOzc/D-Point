import { open, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { parentPort, workerData } from 'node:worker_threads';
import { gzipSync } from 'node:zlib';
import { Archive, type Query } from './digest.ts';
import { FILE } from './lines.ts';
import { readReports, speedOf } from './speed.ts';

export type Question = { q: Query; csv: ',' | ';' | null } | { days: number };
export type Ask = { id: number } & Question;
export type Answer = { id: number; body: Uint8Array | null; error?: string };

export class Shelf {
  readonly archive = new Archive();
  private readonly read = new Map<string, number>();
  private readonly folder: string;
  constructor(folder: string) { this.folder = folder; }

  async refresh() {
    const files = (await readdir(this.folder).catch((e: NodeJS.ErrnoException) => { if (e.code === 'ENOENT') return []; throw e; })).filter((n) => FILE.test(n)).sort();
    for (const name of files) {
      const f = await open(join(this.folder, name), 'r');
      try {
        const from = this.read.get(name) ?? 0, { size } = await f.stat();
        if (size <= from) continue;
        const b = Buffer.alloc(size - from), { bytesRead } = await f.read(b, 0, b.length, from), end = b.subarray(0, bytesRead).lastIndexOf(10) + 1;
        for (const text of b.toString('utf8', 0, end).split('\n')) this.archive.take(text);
        this.read.set(name, from + end);
      } finally { await f.close(); }
    }
  }
}

if (parentPort) {
  const port = parentPort, { folder } = workerData as { folder: string }, shelf = new Shelf(folder);
  const text = async (a: Question) => {
    if ('days' in a) return JSON.stringify(speedOf(await readReports(folder, a.days)));
    await shelf.refresh();
    return a.csv ? shelf.archive.csv(a.q, a.csv) : JSON.stringify(shelf.archive.sum(a.q));
  };
  let turn = Promise.resolve();
  port.on('message', ({ id, ...a }: Ask) => {
    turn = turn.then(async () => {
      try {
        const body = new Uint8Array(gzipSync(await text(a), { level: 5 }));
        port.postMessage({ id, body } satisfies Answer, [body.buffer]);
      } catch (e) { port.postMessage({ id, body: null, error: (e as NodeJS.ErrnoException).code ?? String(e) } satisfies Answer); }
    });
  });
}
