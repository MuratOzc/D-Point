import { open, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { parentPort, workerData } from 'node:worker_threads';
import { gzipSync } from 'node:zlib';
import { Archive, type Query } from './digest.ts';
import { FILE } from './lines.ts';

export type Ask = { id: number; q: Query; csv: ',' | ';' | null };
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
  const port = parentPort, shelf = new Shelf((workerData as { folder: string }).folder);
  let turn = Promise.resolve();
  port.on('message', ({ id, q, csv }: Ask) => {
    turn = turn.then(async () => {
      try {
        await shelf.refresh();
        const body = new Uint8Array(gzipSync(csv ? shelf.archive.csv(q, csv) : JSON.stringify(shelf.archive.sum(q)), { level: 5 }));
        port.postMessage({ id, body } satisfies Answer, [body.buffer]);
      } catch (e) { port.postMessage({ id, body: null, error: (e as NodeJS.ErrnoException).code ?? String(e) } satisfies Answer); }
    });
  });
}
