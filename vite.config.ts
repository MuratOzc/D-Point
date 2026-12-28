import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants } from 'node:zlib';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import type { MapId } from './src/core/types/ids.ts';
import { BUILT, madeMaps, sourcesOf } from './tools/made-maps.ts';
import { BUILT as GARAGE, madeVehicles, sourcesOf as vehicleSources } from './tools/made-vehicles.ts';

const pack = promisify(brotliCompress), packed = (raw: Buffer) => pack(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: process.env.CI ? 1 : 11, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length, [constants.BROTLI_PARAM_LGWIN]: 24 } });
const list = (dir: string) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => relative(dir, join(f.parentPath, f.name)).replaceAll('\\', '/'));
/** The other half of `src/core/files.ts`: fingerprints that `server/static.ts` checks, models under a name Cloudflare keeps, and everything that shrinks packed once and for all. */
function files(): Plugin {
  let out = 'dist';
  return {
    name: 'files', apply: 'build',
    config: () => ({ define: { GAME_VERSION: JSON.stringify(version()), ASSET_HASHES: JSON.stringify(Object.fromEntries(list(join('public', 'assets')).filter((f) => !f.endsWith('.md')).map((f) => [f, createHash('sha1').update(readFileSync(join('public', 'assets', f))).digest('base64url').slice(0, 8)]))) } }),
    configResolved: (c) => { out = c.build.outDir; },
    async closeBundle() {
      await Promise.all(list(out).map(async (f) => {
        let at = join(out, f);
        if (f.endsWith('.glb')) renameSync(at, at += '.bin');
        if (!/\.(js|css|bin|svg|json)$/.test(at)) return;
        const raw = readFileSync(at);
        if (raw.length > 1024) writeFileSync(`${at}.br`, await packed(raw));
      }));
    },
  };
}

function version(): string {
  const { version: name } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
  try { return `${name} ${execFileSync('git', ['log', '-1', '--format=%cs %h'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()}`; } catch { return name; }
}

function maps(): Plugin {
  let out = 'dist';
  return {
    name: 'maps',
    config: (_, { command, isPreview }) => (command === 'build' && !isPreview ? { define: { MADE_MAPS: JSON.stringify(madeMaps()) } } : {}),
    configResolved: (c) => { out = c.build.outDir; },
    async writeBundle() {
      const to = join(out, 'maps'), names = madeMaps();
      mkdirSync(to, { recursive: true });
      writeFileSync(join(to, 'maps.json'), JSON.stringify(names));
      await Promise.all(Object.values(names).map(async (f) => { writeFileSync(join(to, `${f}.br`), await packed(readFileSync(join(BUILT, f)))); }));
    },
    configureServer(s) {
      s.middlewares.use('/maps/', (q, r, next) => {
        const id = /^\/(\w+)\.bin/.exec(q.url ?? '')?.[1], names: Partial<Record<string, string>> = madeMaps(), name = id && names[id];
        if (!name) { next(); return; }
        r.setHeader('content-type', 'application/octet-stream');
        r.setHeader('cache-control', 'no-store');
        createReadStream(join(BUILT, name)).pipe(r);
      });
      const parts = new Set(Object.keys(madeMaps()).flatMap((id) => sourcesOf(id as MapId)).map((f) => resolve(f)));
      s.watcher.on('change', (f) => { if (parts.has(resolve(f))) madeMaps(); });
    },
  };
}

function vehicles(): Plugin {
  let out = 'dist';
  return {
    name: 'vehicles',
    config: (_, { command, isPreview }) => (command === 'build' && !isPreview ? { define: { MADE_VEHICLES: JSON.stringify(madeVehicles()) } } : {}),
    configResolved: (c) => { out = c.build.outDir; },
    async writeBundle() {
      const to = join(out, 'vehicles');
      mkdirSync(to, { recursive: true });
      await Promise.all(Object.values(madeVehicles()).map(async (f) => { writeFileSync(join(to, `${f}.br`), await packed(readFileSync(join(GARAGE, f)))); }));
    },
    configureServer(s) {
      let names: Partial<Record<string, string>> = {}, checked = 0;
      s.middlewares.use('/vehicles/', (q, r, next) => {
        const id = /^\/(\w+)\.bin/.exec(q.url ?? '')?.[1];
        if (Date.now() - checked > 200) { names = madeVehicles(); checked = Date.now(); }
        const name = id && names[id];
        if (!name) { next(); return; }
        r.setHeader('content-type', 'application/octet-stream');
        r.setHeader('cache-control', 'no-store');
        createReadStream(join(GARAGE, name)).pipe(r);
      });
      const parts = new Set(vehicleSources().map((f) => resolve(f)));
      s.watcher.on('change', (f) => { if (parts.has(resolve(f))) madeVehicles(); });
    },
  };
}

export default defineConfig({
  plugins: [react(), maps(), vehicles(), files()],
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
