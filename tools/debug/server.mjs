import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join } from 'node:path';
import { madeMaps } from '../made-maps.ts';
import { madeVehicles } from '../made-vehicles.ts';
import { changed, root, slash, snapshot, sumOf } from './code.mjs';

const MIME = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const src = `${slash(root)}/src/`, OLD_MAPS = join(root, 'built', 'maps-old'), OLD_VEHICLES = join(root, 'built', 'vehicles-old');
const isFile = (p) => existsSync(p) && statSync(p).isFile();
// These change things that outlive them (three's shader pieces, materials of others, the graphics card): run twice in one page they would mix old and new.
const FOR_GOOD = ['view/env/sky/chunks.ts', 'view/gpu/depth.ts'];

const swap = (code, from, to) => { if (!code.includes(from)) throw new Error(`tools/debug/server.mjs looks for "${from}", which the game no longer has`); return code.replace(from, to); };
const HOOKS = {
  'play/stage/picture.ts': (c) => swap(swap(c, 'this.renderer = new THREE.WebGLRenderer(', 'this.renderer = globalThis.standRenderer ?? new THREE.WebGLRenderer('), 'followTargets(this.renderer);', 'if (!globalThis.standRenderer) followTargets(this.renderer);'),
  'view/prepare/ahead.ts': (c) => swap(c, 'if (!built.has(id)) {', 'if (globalThis.wholeRoster && !built.has(id)) {'),
};

/** The page server of the tool, for the present code or with the files in `over` laid over it. It watches nothing: `renew` tells it what changed. */
export class PageServer {
  constructor(port, over = null) { this.port = port; this.over = over; this.owed = []; }
  old(id) { if (!this.over) return null; const p = slash(id.split('?')[0]); if (!p.toLowerCase().startsWith(src.toLowerCase())) return null; const name = p.slice(src.length), f = join(this.over, 'src', name); return !name.startsWith('dev/') && isFile(f) ? f : null; }
  async start() {
    process.env.STILL = '1';
    const { createServer } = await import('vite'), self = this;
    const plugin = {
      name: 'debug', enforce: 'pre',
      resolveId(s, from) { if (!self.over || !s.startsWith('.') || !from) return null; const at = slash(join(dirname(from.split('?')[0]), s)); return !existsSync(at.split('?')[0]) && self.old(at) ? at : null; },
      load(id) {
        if (/\?(raw|url)\b/.test(id)) return null;
        const f = self.old(id), hook = HOOKS[slash(id.split('?')[0]).slice(src.length)];
        if (!hook) return f && /\.(tsx?|css|json)$/.test(f) ? readFileSync(f, 'utf8') : null;
        const code = readFileSync(f ?? id.split('?')[0], 'utf8');
        try { return hook(code); } catch (e) { self.strange = e.message; return code; }
      },
      transformIndexHtml: { order: 'pre', handler: (html) => swap(html, '/src/main.tsx', '/src/dev/stand.ts') },
      configureServer(s) {
        if (self.over) s.middlewares.use('/maps/', (q, r) => { const id = q.url.slice(1).split('.')[0]; createReadStream(join(OLD_MAPS, madeMaps([id], join(self.over, 'src'), OLD_MAPS)[id])).pipe(r); });
        if (self.over && isFile(join(self.over, 'src/view/vehicles/made/make.ts'))) s.middlewares.use('/vehicles/', (q, r) => { createReadStream(join(OLD_VEHICLES, madeVehicles(join(self.over, 'src'), OLD_VEHICLES)[q.url.slice(1).split('.')[0]])).pipe(r); });
        if (self.over) s.middlewares.use((q, r, next) => { const p = decodeURIComponent((q.url ?? '').split('?')[0]), f = join(self.over, 'public', p); if (p === '/' || !isFile(f)) { next(); return; } r.setHeader('content-type', MIME[extname(f)] ?? 'application/octet-stream'); r.end(readFileSync(f)); });
      },
    };
    this.note();
    this.vite = await createServer({ root, logLevel: 'error', clearScreen: false, plugins: [plugin], server: { port: this.port, strictPort: true }, ...(this.over && { cacheDir: join(tmpdir(), `dpoint-vite-${this.port}`) }) });
    await this.vite.listen();
  }
  look() { return new Map([...snapshot(), ...(this.over ? snapshot(this.over) : [])]); }
  note() { this.seen = this.look(); }
  get sum() { return sumOf(this.over ? snapshot(this.over) : this.seen, this.over ?? root); }
  /** Files saved since the page got its code. */
  news(now = this.look()) { return changed(this.seen, now); }
  /** Makes the server serve the present files: null if the page has to load anew, else the parts of src that have to be run again. */
  renew() {
    const now = this.look(), list = [...new Set([...this.news(now), ...this.owed])], graph = this.vite.environments.client.moduleGraph, stamp = Date.now(), hit = new Set(), over = this.over && `${slash(this.over)}/`;
    this.seen = now;
    let whole = false;
    for (const f of list) {
      const own = over && f.startsWith(over) ? `${slash(root)}/${f.slice(over.length)}` : f;
      if (!own.startsWith(src)) whole = true;
      const mods = graph.getModulesByFile(own);
      if (!mods && (!this.seen.has(own) || own.startsWith(`${src}view/vehicles/`))) whole = true;
      for (const m of mods ?? []) graph.invalidateModule(m, hit, stamp, true);
    }
    const parts = new Set([...hit].map((m) => m.file && slash(m.file)).filter((f) => f?.startsWith(src)).map((f) => f.slice(src.length)));
    if (whole || this.strange || FOR_GOOD.some((f) => parts.has(f)) || list.some((f) => f.endsWith('/play/stage/picture.ts')) || [...hit].some((m) => /worker_file|\?worker/.test(m.id ?? ''))) return { list, parts: null };
    return { list, parts, entry: hit.size ? `/src/dev/stand.ts?t=${stamp}` : null };
  }
  /** What is wrong with the first of these files that does not compile. */
  async fault(list) {
    this.owed = list;
    for (const f of list) if (f.startsWith(src) && isFile(f)) try { await this.vite.environments.client.transformRequest(f.slice(slash(root).length)); } catch (e) { return `${e.message.split('\n').slice(0, 2).join(' ')}${e.loc ? ` at ${e.loc.line}:${e.loc.column}` : ''}`; }
    this.owed = [];
    return null;
  }
  async close() { await this.vite?.close().catch(() => {}); }
}
