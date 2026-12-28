import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { buffer } from 'node:stream/consumers';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';
import { plain } from './packed.ts';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.map': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.hdr': 'application/octet-stream', '.ktx2': 'image/ktx2',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.webm': 'video/webm', '.mp4': 'video/mp4',
};
const PACKED = new Set(['.html', '.js', '.mjs', '.css', '.json', '.map', '.webmanifest', '.txt', '.svg', '.wasm', '.gltf', '.glb', '.bin', '.hdr', '.ttf']);
const MEDIA = /^\.(webp|jpe?g|png|avif|ogg|mp3|wav|woff2?|glb|bin|ktx2|hdr)$/;
const br = promisify(brotliCompress), gz = promisify(gzip);

type Coding = 'br' | 'gzip' | 'identity';
interface Entry { mtime: number; size: number; etag: string; packed: Map<Coding, Promise<Buffer>>; }

const MISSING = `<!doctype html><meta charset="utf-8"><title>D Point server</title>
<style>body{font:16px/1.6 system-ui;background:#14171a;color:#d9dde0;max-width:38rem;margin:15vh auto;padding:0 1.5rem}code{background:#23282d;padding:.15em .4em;border-radius:3px}</style>
<h1>The server is running, but the game is not built yet</h1>
<p>Run <code>npm run build</code> in the project folder and reload this page. Lobbies are already online at <code>/ws</code>.</p>
<p>For development run <code>npm run dev</code> and open the address Vite prints.</p>`;

export function staticHandler(root: string): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  const base = resolve(root), cache = new Map<string, Entry>();

  async function load(path: string): Promise<Entry | null> {
    const own = await stat(path).catch(() => null), at = own ? path : `${path}.br`, s = own ?? await stat(at).catch(() => null);
    if (!s?.isFile()) return null;
    const hit = cache.get(path);
    if (hit && hit.mtime === s.mtimeMs) return hit;
    const raw = await readFile(at);
    const e: Entry = { mtime: s.mtimeMs, size: own ? raw.length : Infinity, etag: `"${createHash('sha1').update(raw).digest('base64url').slice(0, 20)}"`, packed: new Map() };
    cache.set(path, e);
    return e;
  }
  function pack(path: string, e: Entry, coding: Coding) {
    let p = e.packed.get(coding);
    if (!p) {
      p = plain(path).then(buffer).then((raw) => (coding === 'br' ? br(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 6, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }) : gz(raw, { level: 7 })));
      e.packed.set(coding, p);
    }
    return p;
  }

  return async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }).end(); return; }
    const [bare, query] = (req.url ?? '/').split('?', 2), print = /^v=([\w-]{8,})$/.exec(query ?? '')?.[1];
    let path: string;
    try { path = decodeURIComponent(bare); } catch { res.writeHead(400).end(); return; }
    const file = resolve(base, `.${path.startsWith('/') ? '' : '/'}${path}`);
    if (path.includes('\0') || path.includes('\\') || path.split('/').some((p) => p.startsWith('.')) || (file !== base && !file.startsWith(base + sep))) { res.writeHead(403).end(); return; }

    let target = file, entry = file === base ? null : await load(file);
    if (!entry) {
      if (extname(path) && extname(path) !== '.html') { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found'); return; }
      target = resolve(base, 'index.html');
      entry = await load(target);
    }
    if (!entry) { res.writeHead(503, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' }).end(req.method === 'HEAD' ? undefined : MISSING); return; }

    const ext = extname(target).toLowerCase(), hashed = (print !== undefined && entry.etag.startsWith(`"${print}`)) || /[/\\](?:assets|maps|vehicles)[/\\][^/\\]+-[\w-]{8,}\.\w+$/.test(target);
    res.setHeader('Content-Type', MIME[ext] ?? 'application/octet-stream');
    res.setHeader('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : MEDIA.test(ext) ? 'public, max-age=3600, stale-while-revalidate=604800' : 'no-cache');
    res.setHeader('ETag', entry.etag);
    if ((req.headers['if-none-match'] ?? '').includes(entry.etag)) { res.writeHead(304).end(); return; }
    let body: Buffer | null = null;
    if (PACKED.has(ext) && entry.size > 1024) {
      res.setHeader('Vary', 'Accept-Encoding');
      const accept = String(req.headers['accept-encoding'] ?? ''), coding = /\bbr\b/.test(accept) ? 'br' : /\bgzip\b/.test(accept) ? 'gzip' : 'identity';
      if (coding !== 'identity') { body = (coding === 'br' ? await readFile(`${target}.br`).catch(() => null) : null) ?? await pack(target, entry, coding); res.setHeader('Content-Encoding', coding); }
    }
    body ??= await buffer(await plain(target));
    res.setHeader('Content-Length', body.length);
    res.writeHead(200);
    res.end(req.method === 'HEAD' ? undefined : body);
  };
}
