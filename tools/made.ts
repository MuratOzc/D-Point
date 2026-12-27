import { readFileSync, renameSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const WAIT_MS = 180_000;
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; } };
const nap = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
export const text = (file: string): string => { try { return readFileSync(file, 'utf8'); } catch { return ''; } };
const HELD = new Set(['EPERM', 'EACCES', 'EBUSY']);
export function put(file: string, data: string | Uint8Array): void {
  const fresh = `${file}.${process.pid}.new`;
  writeFileSync(fresh, data);
  for (let n = 0; ; n++) try { renameSync(fresh, file); return; } catch (e) {
    if (HELD.has((e as NodeJS.ErrnoException).code!) && n < 40) { nap(50); continue; }
    rmSync(fresh, { force: true });
    throw e;
  }
}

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
