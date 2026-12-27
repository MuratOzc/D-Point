import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { SourceMap } from 'node:module';
import { dirname, extname, join } from 'node:path';
import { BUILT as MAPS } from '../made-maps.ts';
import { BUILT as VEHICLES } from '../made-vehicles.ts';
import { changed, root, slash, snapshot, sumOf } from './code.mjs';
import { Garage, madeOfMaps, mapFile, sameMap, sameVehicles } from './garage.mjs';

const MIME = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const IDS = ['valley', 'desert', 'snow', 'city', 'coast'], src = `${slash(root)}/src/`;
const isFile = (p) => existsSync(p) && statSync(p).isFile();
// These change things that outlive them (three's shader pieces, materials of others, the graphics card): run twice in one page they would mix old and new.
const FOR_GOOD = ['view/env/sky/chunks.ts', 'view/gpu/depth.ts'];

const swap = (code, from, to) => { if (!code.includes(from)) throw new Error(`tools/debug/server.mjs looks for "${from}", which the game no longer has`); return code.replace(from, to); };
const HOOKS = {
  'play/stage/picture.ts': (c) => swap(swap(c, 'this.renderer = new THREE.WebGLRenderer(', 'this.renderer = globalThis.standRenderer ?? new THREE.WebGLRenderer('), 'followTargets(this.renderer);', 'if (!globalThis.standRenderer) followTargets(this.renderer);'),
  'view/prepare/ahead.ts': (c) => swap(swap(swap(c, 'if (!built.has(id)) {', 'if (globalThis.wholeRoster && !built.has(id)) {'), 'fieldedIn(era, climate).map(loadModel)', '(globalThis.wholeFleet || globalThis.wholeRoster ? fieldedIn(era, climate) : []).map(loadModel)'), 'files = all.map((id) => loadModel(id))', 'files = globalThis.wholeFleet || globalThis.wholeRoster ? all.map((id) => loadModel(id)) : []'),
  'view/vehicles/index.ts': (c) => swap(c, 'if (!maker.model) throw new Error(`the model of ${id} is not loaded`);', `if (!maker.model) {
      const q = new XMLHttpRequest();
      q.open('GET', madeVehicle(id), false);
      q.overrideMimeType('text/plain; charset=x-user-defined');
      q.send();
      if (q.status !== 200) throw new Error(\`the model of \${id} could not be made: \${q.statusText || q.status}\`);
      cache.set(id, m = readVehicle(getDef(id), Uint8Array.from(q.responseText, (x) => x.charCodeAt(0) & 255).buffer));
      return m;
    }`),
};

/** The page server of the tool, for the present code or with the files in `over` laid over it. It watches nothing: `renew` tells it what changed. */
export class PageServer {
  constructor(port, over = null, key = 'none') {
    this.oldFiles = join(root, 'built', 'old', key); this.cache = join(root, 'node_modules', '.vite-debug', key);
    this.port = port; this.over = over; this.owed = [];
    this.garage = over && !sameVehicles(join(over, 'src')) ? new Garage(join(over, 'src'), join(this.oldFiles, 'vehicles')) : new Garage(join(root, 'src'), VEHICLES);
  }
  map(id) { const old = this.over && join(this.over, 'src'); return old && !sameMap(id, old) ? mapFile(id, old, join(this.oldFiles, 'maps')) : mapFile(id, undefined, MAPS); }
  old(id) { if (!this.over) return null; const p = slash(id.split('?')[0]); if (!p.toLowerCase().startsWith(src.toLowerCase())) return null; const name = p.slice(src.length), f = join(this.over, 'src', name); return !name.startsWith('dev/') && isFile(f) ? f : null; }
  async start() {
    const [{ createServer }, { default: react }] = await Promise.all([import('vite'), import('@vitejs/plugin-react')]), self = this;
    const made = (find) => async (q, r, next) => {
      const id = /^\/(\w+)\.bin/.exec(q.url ?? '')?.[1];
      if (!id) { next(); return; }
      try { const file = await find(id); r.setHeader('content-type', 'application/octet-stream'); r.setHeader('cache-control', 'no-store'); createReadStream(file).pipe(r); } catch (e) { self.refused = `${id} could not be made: ${e.message}`; r.statusCode = 500; r.end(self.refused); }
    };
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
      transformIndexHtml: { order: 'pre', handler: (html, { path }) => (path.startsWith('/lab') ? html : swap(html, '/src/main.tsx', '/src/dev/stand.ts')) },
      configureServer(s) {
        s.middlewares.use((q, r, next) => { r.setHeader('x-debug-page', '1'); next(); });
        s.middlewares.use('/__use', (q, r) => { const at = self.address(decodeURIComponent((q.url ?? '').split('?')[1] ?? '')); r.statusCode = at ? 200 : 404; r.end(at ?? `use('src/play/store.ts') or use('three'): there is no such file`); });
        s.middlewares.use('/maps/', made((id) => self.map(id)));
        s.middlewares.use('/vehicles/', made((id) => self.garage.file(id)));
        if (self.over) s.middlewares.use((q, r, next) => { const p = decodeURIComponent((q.url ?? '').split('?')[0]), f = join(self.over, 'public', p); if (p === '/' || !isFile(f)) { next(); return; } r.setHeader('content-type', MIME[extname(f)] ?? 'application/octet-stream'); r.end(readFileSync(f)); });
      },
    };
    this.note();
    this.vite = await createServer({ root, configFile: false, logLevel: 'silent', clearScreen: false, plugins: [react(), plugin], cacheDir: this.cache, server: { port: this.port, strictPort: true, hmr: false, watch: null, proxy: { '/ws': { target: `ws://127.0.0.1:${this.port + 6}`, ws: true } } } });
    await this.vite.listen();
  }
  /** Where the page got a module from. */
  address(name) {
    const { moduleGraph: graph } = this.vite.environments.client;
    if (/^[\w@]/.test(name) && !name.startsWith('src/')) return [...graph.urlToModuleMap.keys()].find((u) => u.includes(`/deps/${name.replaceAll('/', '_')}.js`));
    const path = name.replace(/^\//, ''), file = `${slash(root)}/${path}`, m = [...graph.getModulesByFile(file) ?? []].find((x) => !/\?(raw|url)/.test(x.url));
    if (!isFile(file) || !file.startsWith(src)) return null;
    return m?.lastHMRTimestamp ? `${m.url}${m.url.includes('?') ? '&' : '?'}t=${m.lastHMRTimestamp}` : `/${path}`;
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
    this.garage.renew();
    const maps = list.some((f) => /\/src\/(world|core|content)\//.test(f)) ? new Set([...madeOfMaps(IDS)].map(slash)) : null, anew = !!maps && list.some((f) => maps.has(f));
    let whole = false;
    for (const f of list) {
      const own = over && f.startsWith(over) ? `${slash(root)}/${f.slice(over.length)}` : f;
      if (!own.startsWith(src)) whole = true;
      const mods = graph.getModulesByFile(own);
      if (!mods && (!this.seen.has(own) || own.startsWith(`${src}view/vehicles/`))) whole = true;
      for (const m of mods ?? []) graph.invalidateModule(m, hit, stamp, true);
    }
    const parts = new Set([...hit].map((m) => m.file && slash(m.file)).filter((f) => f?.startsWith(src)).map((f) => f.slice(src.length)));
    if (whole || this.strange || FOR_GOOD.some((f) => parts.has(f)) || list.some((f) => f.endsWith('/play/stage/picture.ts')) || [...hit].some((m) => /worker_file|\?worker/.test(m.id ?? ''))) return { list, parts: null, anew };
    return { list, parts, anew, entry: hit.size ? `/src/dev/stand.ts?t=${stamp}` : null };
  }
  /** What is wrong with the first of these files that does not compile. */
  async fault(list) {
    this.owed = list;
    for (const f of list) if (f.startsWith(src) && isFile(f)) try { await this.vite.environments.client.transformRequest(f.slice(slash(root).length)); } catch (e) { return `${e.message.split('\n').slice(0, 2).join(' ')}${e.loc ? ` at ${e.loc.line}:${e.loc.column}` : ''}`; }
    this.owed = [];
    return null;
  }
  /** Why the server refused a file, in one line. */
  async why(url) {
    if (/\/(maps|vehicles)\/\w+\.bin/.test(url)) return this.refused;
    const file = `${slash(root)}${decodeURIComponent(new URL(url).pathname)}`;
    return isFile(file) && file.startsWith(src) ? `${file.slice(slash(root).length + 1)}: ${await this.fault([file])}` : null;
  }
  /** `src/x.ts:12` for a place in the code as the page got it. */
  where(url, line, column) {
    const file = decodeURIComponent(new URL(url).pathname), m = this.vite?.environments.client.moduleGraph.getModulesByFile(`${slash(root)}${file}`), map = [...m ?? []].map((x) => x.transformResult?.map).find((x) => x?.mappings);
    const at = map && new SourceMap(map).findEntry(line - 1, column - 1);
    return `${file.slice(1)}:${at?.originalLine !== undefined ? at.originalLine + 1 : line}`;
  }
  async close() { await this.vite?.close().catch(() => {}); }
}
