/** The game's page server with files of another build laid over it: node tools/overlay.mjs <port> <folder with src/ and public/ as they were>. The debug tool itself stays the present one. */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const port = Number(process.argv[2]), over = resolve(process.argv[3]), root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const slash = (p) => p.replaceAll('\\', '/'), src = `${slash(root)}/src/`, isFile = (p) => existsSync(p) && statSync(p).isFile();
const old = (id) => { const p = slash(id.split('?')[0]); if (!p.toLowerCase().startsWith(src.toLowerCase())) return null; const f = join(over, 'src', p.slice(src.length)); return !p.slice(src.length).startsWith('dev/') && isFile(f) ? f : null; };
const MIME = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const lay = {
  name: 'overlay', enforce: 'pre',
  resolveId(s, from) { if (!s.startsWith('.') || !from) return null; const at = slash(join(dirname(from.split('?')[0]), s)); return !existsSync(at.split('?')[0]) && old(at) ? at : null; },
  load(id) { if (/\?(raw|url)\b/.test(id)) return null; const f = old(id); return f && /\.(tsx?|css)$/.test(f) ? readFileSync(f, 'utf8') : null; },
  configureServer(s) { s.middlewares.use((q, r, next) => { const p = decodeURIComponent((q.url ?? '').split('?')[0]), f = join(over, 'public', p); if (p === '/' || !isFile(f)) { next(); return; } r.setHeader('content-type', MIME[extname(f)] ?? 'application/octet-stream'); r.end(readFileSync(f)); }); },
};
const server = await createServer({ root, cacheDir: join(tmpdir(), `dpoint-vite-${port}`), plugins: [lay], server: { port, strictPort: true } });
await server.listen();
