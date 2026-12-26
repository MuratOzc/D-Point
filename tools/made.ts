import { readFileSync, renameSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const WAIT_MS = 180_000;
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; } };
const nap = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
export const text = (file: string): string => { try { return readFileSync(file, 'utf8'); } catch { return ''; } };
export const put = (file: string, data: string | Uint8Array): void => { writeFileSync(`${file}.new`, data); renameSync(`${file}.new`, file); };

/** Does the work in the folder unless it is done; of several programs at once only one works and the others wait. */
export function once(to: string, done: () => boolean, work: () => void): void {
  const lock = join(to, 'lock');
  for (const end = Date.now() + WAIT_MS; Date.now() < end; nap(100)) {
    if (done()) return;
    mkdirSync(to, { recursive: true });
    try { writeFileSync(lock, String(process.pid), { flag: 'wx' }); } catch {
      const pid = Number(text(lock));
      if (pid && !alive(pid)) rmSync(lock, { force: true });
      continue;
    }
    try { if (!done()) work(); } finally { rmSync(lock, { force: true }); }
  }
  throw new Error(`waited too long for the files in ${to}`);
}
