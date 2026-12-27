import { createHash } from 'node:crypto';
import { connect, createServer } from 'node:net';

const nap = (ms) => new Promise((r) => { setTimeout(r, ms); });
/** A name of the operating system that one living process can hold and that goes with it, however it ends. */
export const pipe = (...parts) => `${process.platform === 'win32' ? '\\\\.\\pipe\\' : '\0'}dpoint-${createHash('sha1').update(parts.join('\0')).digest('hex').slice(0, 20)}`;
export const listening = (server, ...at) => new Promise((ok, no) => {
  const taken = (e) => { if (e.code === 'EADDRINUSE' || e.code === 'EACCES') ok(false); else no(e); };
  server.once('error', taken);
  server.listen(...at, () => { server.off('error', taken); ok(true); });
});
export const answers = (path) => new Promise((done) => {
  const s = connect(path);
  s.once('connect', () => { s.destroy(); done(true); });
  s.once('error', (e) => done(e.code !== 'ENOENT' && e.code !== 'ECONNREFUSED'));
});
/** Runs f while no other process runs one under the same name. */
export async function alone(path, f) {
  for (;;) {
    const s = createServer((c) => c.destroy());
    if (await listening(s, path)) try { return await f(); } finally { await new Promise((r) => { s.close(r); }); }
    await nap(10 + Math.random() * 30);
  }
}
let life = null;
export const alivePipe = () => life ??= (async () => {
  const path = pipe('alive', process.pid, Date.now(), Math.random()), s = createServer((c) => c.destroy());
  await listening(s, path);
  s.unref();
  return path;
})();
