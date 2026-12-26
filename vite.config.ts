import { createHash } from 'node:crypto';
import { copyFileSync, createReadStream, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants } from 'node:zlib';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import type { MapId } from './src/core/types/ids.ts';
import { BUILT, madeMaps, sourcesOf } from './tools/made-maps.ts';

const list = (dir: string) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => relative(dir, join(f.parentPath, f.name)).replaceAll('\\', '/'));
/** The other half of `src/core/files.ts`: fingerprints that `server/static.ts` checks, models under a name Cloudflare keeps, and everything that shrinks packed once and for all. */
function files(): Plugin {
  let out = 'dist';
  return {
    name: 'files', apply: 'build',
    config: () => ({ define: { ASSET_HASHES: JSON.stringify(Object.fromEntries(list(join('public', 'assets')).filter((f) => !f.endsWith('.md')).map((f) => [f, createHash('sha1').update(readFileSync(join('public', 'assets', f))).digest('base64url').slice(0, 8)]))) } }),
    configResolved: (c) => { out = c.build.outDir; },
    async closeBundle() {
      const pack = promisify(brotliCompress);
      await Promise.all(list(out).map(async (f) => {
        let at = join(out, f);
        if (f.endsWith('.glb')) renameSync(at, at += '.bin');
        if (!/\.(js|css|bin|svg|json)$/.test(at)) return;
        const raw = readFileSync(at);
        if (raw.length > 1024) writeFileSync(`${at}.br`, await pack(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: process.env.CI ? 1 : 11, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length, [constants.BROTLI_PARAM_LGWIN]: 24 } }));
      }));
    },
  };
}

function maps(): Plugin {
  let out = 'dist';
  return {
    name: 'maps',
    config: (_, { command, isPreview }) => (command === 'build' && !isPreview ? { define: { MADE_MAPS: JSON.stringify(madeMaps()) } } : {}),
    configResolved: (c) => { out = c.build.outDir; },
    writeBundle() {
      const to = join(out, 'maps');
      mkdirSync(to, { recursive: true });
      for (const f of ['maps.json', ...Object.values(madeMaps())]) copyFileSync(join(BUILT, f), join(to, f));
    },
    configureServer(s) {
      s.middlewares.use('/maps/', (q, r, next) => {
        const id = /^\/(\w+)\.bin/.exec(q.url ?? '')?.[1], names: Partial<Record<string, string>> = madeMaps();
        if (!id || !names[id]) { next(); return; }
        r.setHeader('content-type', 'application/octet-stream');
        r.setHeader('cache-control', 'no-store');
        createReadStream(join(BUILT, names[id])).pipe(r);
      });
      const parts = new Set(Object.keys(madeMaps()).flatMap((id) => sourcesOf(id as MapId)).map((f) => resolve(f)));
      s.watcher.on('change', (f) => { if (parts.has(resolve(f))) madeMaps(); });
    },
  };
}

export default defineConfig({
  plugins: [react(), maps(), files()],
  build: { rollupOptions: { input: { main: 'index.html' } }, chunkSizeWarningLimit: 2500, target: 'es2022' },
  server: {
    hmr: !process.env.STILL,
    watch: process.env.STILL ? null : { ignored: ['**/publish/**', '**/built/**', '**/art/**', '**/tools/**', '**/tests/**', '**/server/**'] },
    host: true,
    allowedHosts: true,
    proxy: {
      '/ws': {
        target: `ws://127.0.0.1:${process.env.PORT ?? 8788}`,
        ws: true,
        xfwd: true,
      },
    },
  },
});
