import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants } from 'node:zlib';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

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

export default defineConfig({
  plugins: [react(), files()],
  build: { rollupOptions: { input: { main: 'index.html' } }, chunkSizeWarningLimit: 2500, target: 'es2022' },
  server: {
    hmr: !process.env.STILL,
    watch: process.env.STILL ? null : { ignored: ['**/publish/**', '**/art/**', '**/tools/**', '**/tests/**', '**/server/**'] },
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
