// Pictures and test drives of the running game in ONE browser start, on held time: the battle moves only when an order says so, and then as fast as the processor allows.
//   node tools/debug.mjs [--port 5173] [--size 1600x900] [--out dir] [--keep 120] [--quiet] [--against <dir>] "<order>" "<order>" ...     or a file with one order per line (# starts a remark)
//
// Scene
//   map <id> [seed=7 veh=tiger1 at=<place> weather=storm@17.5 era=ww2 bots=0 foes=0 q=low|medium|high|ultra view=chase countries=1]   same map and seed again: a fresh battle in 1 to 2 s; anew=1 builds it again
//        countries: 1 as it is played (your side fits veh), or your side: germany allies nato russia
//   veh <id> [at=<place> kmh= up= view= foliage=3 decal=]  your vehicle              foe | friend <id> [as=T1 at=<place> up=<m higher>]      others; they stand still, aircraft fly on straight
//   put <me|T1> <place> [kmh=40]                           weather <kind[@hour]>    hour 21
//   view chase|sight|binocular|cockpit|bombsight           head <deg right> <deg up> | off  (the pilot's)
//   cam <spot> look=<spot> [fov=]                          cam <spot|T1|me> dist=14 dir=160 up=4 [look=<spot>]      cam off
//        dir: degrees around the spot (0 is +z, 90 is +x), for a vehicle 0 is in front of it; it follows the vehicle
// Fight
//   run <s> [until <js>]      drive <spot> [speed=1 max=180]      aim <spot|T1|off> [zero=m]      fire      tap|down|up <key or action> ...  (down noseUp holds the stick)      mouse <dx> <dy>
//   bot [me|T1] [cook|recruit|regular|veteran|off] [target=T2]      a bot takes the wheel; with a target it knows of nobody else
//   hit <me|T1> [by=<me|T2|vehicle id> round=<part of its name> at=<x,y,z in metres of the hull | part or man> dir=<deg, 0 its front> steep= dist= kill=1]      one round arrives for certain and tells what it did; kill=1: and it is the end of it
//   xray <T1> [t=<s>] | off   its last hit, large          kill <T1> [ammo|crew|fire]      end win|lose|draw   on to the results
//   break <spot|prop:12|kind:silo> [r=5]      blast <spot> [kg=5 air=1]      heavy [n=32 at=<spot>] | off      a big fight around you that never dies down: for frame times and films
//   say kill [by=me|<name>|none veh= on=<name> onveh= with="PzGr. 39" cause=ammo help=me foe=1]      say reward <text> [sp=80]      say notice <text> [tone=good|bad]      say chat <text>      overlay messages without the deed
// Menus
//   page menu|solo|online|vehicles|loading      page deploy [veh=t34_85 sp=3000]  (after map)      click <words on a button>      size 1920x1080 [scale=1]  (drawn pixels per pixel; without: 1.75 on ultra, a 4K player has 1)
// Look
//   shot <file.png|jpg> [hud=on|off] [wait=<s of battle before it>]      strip <file> n=6 every=0.25      film <file.mp4> [s=5 fps=30 hud=on|off]
//   near [kind] [r=150 at=<spot> n=12]      events [type ...] [full=1]      state [js]      hash      eval <js, may await>  or  eval @file.js      reload (new code)
// Measure
//   cost [n=48]             ms of the graphics card and of the processor for the present picture, dials and screens alive, battle held
//   cost s=10               the same over 10 s of battle, with p99, worst and shaders built: "heavy" "cost s=10"
//   cost without=<js>       also without an object or pass of the picture, in turn: without=g.battle.stage.rigs.get(v.id).cockpit   (a group with lamps in it builds shaders anew and changes the light: hide its parts)
//   live <s>                real time, frame gaps and the worst of them. A new browser has built nothing yet: first uses show here
//   --against <dir>         a second page with the files in <dir>/src and <dir>/public laid over the present game (an older build). Every order goes to both, `cost` measures them in turn, `shot x.png` adds x-old.png, x-diff.png and
//                           the share of changed pixels. An empty <dir> shows how much is only noise
//
//   <spot>: x,z   x,y,z   x,+h,z (over the ground)   me   T1   prop:12   kind:silo (the nearest)        <place>: <spot>@<degrees or a spot to face>, or <spot> dist=30 dir=90 (that far off, facing it)
//   In js: d debug, g game, s session, w world, v your vehicle; performance.now stands still, d.clock.wall() does not. The interface is hidden while a `cam` stands, unless hud=on.
//   --keep: the page stays open that many idle seconds and the next call with the same --port goes on in it (less while others wait for a browser); the order `close` ends it at once.
import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i < 0 ? d : argv.splice(i, 2)[1]; }, flag = (k) => { const i = argv.indexOf(`--${k}`); if (i >= 0) argv.splice(i, 1); return i >= 0; };
const real = (p) => (process.platform === 'win32' ? p.replace(/^\/([a-z])\//i, '$1:/') : p);
const port = Number(opt('port', 5173)), size = opt('size'), keep = Number(opt('keep', 0)), out = resolve(real(opt('out', '.'))), quiet = flag('quiet'), serve = flag('serve'), over = opt('against'), against = over === undefined ? null : resolve(real(over));
const root = fileURLToPath(new URL('..', import.meta.url)), door = port + 7, PAGE_S = 120;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), up = (p) => fetch(`http://localhost:${p}`).then(() => true, () => false);
const lines = argv.flatMap((a) => (/^[^\s"]+$/.test(a) && existsSync(a) && statSync(a).isFile() ? readFileSync(a, 'utf8').split(/\r?\n/) : [a])).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
const WxH = (t) => { const m = /^(\d+)x(\d+)$/.exec(t ?? ''); if (!m) throw new Error(`"${t}" is no size like 1920x1080`); return [Number(m[1]), Number(m[2])]; };
const suffix = (file, add) => file.replace(/(\.\w+)$/, `${add}$1`);

const rank = (list, p) => { const a = list.filter(Number.isFinite).sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : NaN; };
const ms = (x) => (Number.isFinite(x) ? x.toFixed(2) : '?');
const spread = (list, all) => `${ms(rank(list, 0.5))} (p95 ${ms(rank(list, 0.95))}${all ? `, p99 ${ms(rank(list, 0.99))}, worst ${ms(rank(list, 1))}` : ''})`;
const costs = (c, all) => `${c.drawn.join('x')}: graphics card ${spread(c.gpu, all)} ms, processor ${spread(c.cpu, all)} ms${all ? `, of it battle ${spread(c.sim, all)}` : ''}; ${c.draws} draws, ${(c.triangles / 1e6).toFixed(2)} M triangles, ${c.gpu.length} frames${c.programs > 0 ? `, ${c.programs} shaders built` : ''}${c.without ? `; without it ${spread(c.without.gpu)} and ${spread(c.without.cpu)}` : ''}`;
const joined = (list) => list.reduce((a, c) => ({ ...c, gpu: [...a.gpu, ...c.gpu], cpu: [...a.cpu, ...c.cpu], sim: [...a.sim, ...c.sim], programs: a.programs + c.programs }));

class Stage {
  constructor(say) { this.say = say; this.out = out; this.sides = [{ name: 'new', port }, ...(against ? [{ name: 'old', port: port + 1, over: against }] : [])]; }
  async open(text) {
    if (against && !statSync(against, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`--against ${against} is no folder`);
    const [width, height] = WxH(text), { slot } = await import('./slots.mjs'), { default: puppeteer } = await import('puppeteer-core');
    this.free = await slot('browser');
    for (const s of this.sides) if (s.over || !(await up(s.port))) await this.client(s);
    this.browser = await puppeteer.launch({ executablePath: ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(existsSync), headless: true, protocolTimeout: 600_000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--force_high_performance_gpu', '--autoplay-policy=no-user-gesture-required', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
    this.size = text;
    for (const s of this.sides) {
      const tag = against ? `${s.name}: ` : '', bad = (text) => { this.failed = true; this.say(`${tag}${text}`); s.broken?.(new Error(`the page does not start: ${text.slice(0, 300)}`)); };
      s.page = await this.browser.newPage();
      await s.page.setViewport({ width, height });
      s.page.on('pageerror', (e) => bad(`PAGE ERROR ${e.stack ?? e.message}`));
      s.page.on('response', (r) => { if (r.status() >= 500) bad(`${r.status()} ${r.url()}`); });
      s.page.on('console', (m) => { if (['error', 'warn', 'warning'].includes(m.type()) && !/X3595|WebSocket connection to|READ-usage buffer was written/.test(m.text())) this.say(`${tag}${m.type()} ${m.text().slice(0, 1200)}`); });
    }
    await this.load();
  }
  /** A client of its own that watches no files: seven people save here all the time, and each save would load the page anew. */
  async client(s) {
    if (s.over && await up(s.port)) throw new Error(`port ${s.port} is taken, the older build needs it`);
    const v = s.vite = spawn(process.execPath, s.over ? ['tools/overlay.mjs', String(s.port), s.over] : ['node_modules/vite/bin/vite.js', '--port', String(s.port), '--strictPort'], { cwd: root, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true, env: { ...process.env, STILL: '1' } });
    let last = '';
    v.stderr.on('data', (d) => { last = (last + d).slice(-600); });
    process.once('exit', () => v.kill());
    for (let i = 0; i < 240; i++) { if (await up(s.port)) return; if (v.exitCode !== null) break; await sleep(250); }
    throw new Error(`no page server on port ${s.port}: ${last.trim()}`);
  }
  async load() {
    this.loaded = Date.now();
    for (const s of this.sides) {
      await s.page.bringToFront();
      const broken = new Promise((_, no) => { s.broken = no; }), start = s.page.goto(`http://localhost:${s.port}/?debug`, { waitUntil: 'load', timeout: PAGE_S * 1000 }).then(() => s.page.waitForFunction('window.ready === true', { timeout: PAGE_S * 1000 }));
      start.catch(() => {});
      try { await Promise.race([start, broken]); } finally { s.broken = null; }
      if (this.scale) await s.page.evaluate((l) => window.debug.order(l), `scale ${this.scale}`);
    }
  }
  async reload() {
    for (const s of this.sides) {
      await s.page.goto('about:blank');
      if (s.vite) { if (s.vite.exitCode === null) { const gone = new Promise((r) => s.vite.once('exit', r)); s.vite.kill(); await gone; } await this.client(s); }
    }
    await this.load();
    return 'the page has the present code; next: map';
  }
  async resize(text, scale) {
    const [width, height] = WxH(text);
    this.size = text;
    if (scale) this.scale = Number(scale);
    for (const s of this.sides) { await s.page.bringToFront(); await s.page.setViewport({ width, height }); if (scale) await s.page.evaluate((l) => window.debug.order(l), `scale ${scale}`); }
    return `${text}${this.scale ? ` at ${this.scale}` : ''}`;
  }
  file(name) { const path = resolve(this.out, real(name)); mkdirSync(dirname(path), { recursive: true }); return path; }
  async bare(s, hud) {
    await s.page.evaluate((hud) => {
      const off = hud === 'off' || (hud !== 'on' && window.debug.film !== null);
      for (const e of document.querySelectorAll('#hud, #root, .xray')) e.style.visibility = off ? 'hidden' : '';
    }, hud);
  }
  async picture(file, hud) {
    const path = this.file(file), jpg = /\.jpe?g$/i.test(file), made = [];
    for (const s of this.sides) {
      await s.page.bringToFront();
      const blank = await s.page.evaluate(async () => { await window.debug.picture(); return window.debug.blank(); });
      await this.bare(s, hud);
      const to = s.over ? suffix(path, '-old') : path;
      made.push(await s.page.screenshot({ path: to, ...(jpg && { type: 'jpeg', quality: 90 }) }));
      if (blank) throw new Error(`${to}: ${blank}`);
    }
    return made.length < 2 ? path : `${path} ${await this.differ(made, suffix(path.replace(/\.\w+$/, '.png'), '-diff'))}`;
  }
  async differ(made, to) {
    const { share, most, png } = await this.sides[0].page.evaluate(async (list) => {
      const [a, b] = await Promise.all(list.map(async (x) => { const i = await createImageBitmap(await (await fetch(`data:image/*;base64,${x}`)).blob()), c = new OffscreenCanvas(i.width, i.height).getContext('2d', { willReadFrequently: true }); c.drawImage(i, 0, 0); return c.getImageData(0, 0, i.width, i.height); }));
      let n = 0, most = 0;
      for (let i = 0; i < a.data.length; i += 4) {
        const d = Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2]));
        if (d > 8) n++;
        if (d > most) most = d;
        a.data[i] = a.data[i + 1] = a.data[i + 2] = Math.min(255, d * 8);
      }
      const cv = new OffscreenCanvas(a.width, a.height);
      cv.getContext('2d').putImageData(a, 0, 0);
      const bytes = new Uint8Array(await (await cv.convertToBlob()).arrayBuffer());
      let text = '';
      for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
      return { share: n / (a.data.length / 4), most, png: btoa(text) };
    }, made.map((x) => Buffer.from(x).toString('base64')));
    writeFileSync(to, Buffer.from(png, 'base64'));
    return `differs from old in ${(share * 100).toFixed(3)} % of the pixels, by ${most} of 255 at most`;
  }
  async film(file, o) {
    const fps = Number(o.fps ?? 30), secs = Number(o.s ?? 5), ticks = 60 / fps, made = [];
    if (!/\.mp4$/i.test(file ?? '')) throw new Error('film <file.mp4>');
    if (!Number.isInteger(ticks) || !(secs > 0)) throw new Error('fps= is 60, 30, 20, 15, 12 or 10, and s= the seconds');
    for (const s of this.sides) {
      const to = s.over ? suffix(this.file(file), '-old') : this.file(file);
      await s.page.bringToFront();
      await s.page.evaluate(() => window.debug.picture());
      const mpeg = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', to], { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
      let why = '';
      mpeg.stderr.on('data', (d) => { why += d; });
      mpeg.stdin.on('error', () => {});
      const end = new Promise((ok, no) => { mpeg.once('error', no); mpeg.once('close', (code) => (code ? no(new Error(`ffmpeg: ${why.trim()}`)) : ok())); });
      end.catch(() => {});
      try {
        for (let i = 0; i < Math.round(secs * fps) && mpeg.exitCode === null; i++) {
          await s.page.evaluate((n) => window.debug.filmed(n), ticks);
          await this.bare(s, o.hud);
          const frame = await s.page.screenshot({ type: 'jpeg', quality: 95 });
          if (!mpeg.stdin.write(frame)) await Promise.race([new Promise((r) => mpeg.stdin.once('drain', r)), end]);
        }
      } finally { mpeg.stdin.end(); }
      await end;
      made.push(to);
    }
    return made.join(' ');
  }
  async cost(line, o) {
    const get = async (s, l) => { await s.page.bringToFront(); return s.page.evaluate((l) => window.debug.order(l), l); };
    if (!against) return costs(await get(this.sides[0], line), !!o.s);
    const rounds = o.s ? Math.max(1, Math.ceil(Number(o.s))) : 8, rest = line.replace(/\s(n|s)=\S+/g, ''), part = o.s ? `${rest} s=${Number(o.s) / rounds}` : `${rest} n=${Math.max(6, Math.ceil(Number(o.n ?? 96) / rounds))}`, seen = this.sides.map(() => []);
    for (let i = 0; i < rounds; i++) for (const k of i % 2 ? [1, 0] : [0, 1]) seen[k].push(await get(this.sides[k], part));
    const step = (key) => { const d = seen[0].map((c, i) => rank(c[key], 0.5) - rank(seen[1][i][key], 0.5)); return `${ms(rank(d, 0.5))} [${ms(rank(d, 0))} to ${ms(rank(d, 1))}]`; };
    return `\n         new ${costs(joined(seen[0]), !!o.s)}\n         old ${costs(joined(seen[1]), !!o.s)}\n         new minus old, over ${rounds} rounds in turn: graphics card ${step('gpu')} ms, processor ${step('cpu')} ms`;
  }
  async order(line) {
    const [verb, ...w] = line.split(/\s+/), o = Object.fromEntries(w.filter((x) => x.includes('=')).map((x) => x.split(/=(.*)/s))), file = w.find((x) => !x.includes('='));
    if (verb === 'reload') return this.reload();
    if (verb === 'size') return this.resize(file, o.scale);
    if (verb === 'cost') return this.cost(line, o);
    if (verb === 'film') return this.film(file, o);
    if (verb === 'eval' && w[0]?.startsWith('@')) line = `eval ${readFileSync(resolve(root, real(w[0].slice(1))), 'utf8')}`;
    if (verb !== 'shot' && verb !== 'strip') return this.tell(line);
    if (!file) throw new Error(`${verb} <file>`);
    if (verb === 'shot') { if (o.wait) await this.tell(`run ${o.wait}`); return this.picture(file, o.hud); }
    const list = [];
    for (let i = 0; i < Number(o.n ?? 6); i++) { if (i) await this.tell(`run ${o.every ?? 0.25}`); list.push(await this.picture(suffix(file, `-${i}`), o.hud)); }
    return list;
  }
  async tell(line) {
    const got = [];
    for (const s of this.sides) { if (against) await s.page.bringToFront(); got.push(await s.page.evaluate((l) => window.debug.order(l), line)); }
    if (got.length < 2 || JSON.stringify(got[0]) === JSON.stringify(got[1])) return got[0];
    return { new: got[0], old: got[1] };
  }
  stale() { return readdirSync(join(root, 'src'), { recursive: true }).filter((f) => /\.tsx?$/.test(f) && statSync(join(root, 'src', f)).mtimeMs > this.loaded).map((f) => f.replaceAll('\\', '/')); }
  async all(list) {
    this.failed = false;
    for (const l of list) {
      if (l === 'close') { this.done = true; break; }
      const t = Date.now();
      try { const r = await this.order(l), text = r === undefined ? 'ok' : typeof r === 'string' ? r : JSON.stringify(r); if (!quiet || /^(shot|strip|film|state|events|near|hash|eval|cost|live|hit)\b/.test(l)) this.say(`${((Date.now() - t) / 1000).toFixed(1).padStart(5)} s  ${l}  ->  ${text}`); } catch (e) { this.failed = true; this.say(`FAILED  ${l}  ->  ${String(e.message ?? e).split('\n    at')[0]}`); if (/Target closed|Session closed|detached/.test(String(e))) { this.done = true; break; } }
    }
    return !this.failed;
  }
  async close() { await this.browser?.close().catch(() => {}); for (const s of this.sides) s.vite?.kill(); }
}

const WAITING = 'waiting for the page: a free browser place, then the start';
const ask = (list) => new Promise((done, fail) => {
  let got = '';
  const gone = (e) => { if (!got.replaceAll(WAITING, '').trim()) { done('lost'); return; } console.log(`FAILED the open page went away in the middle (${e.code ?? e.message})${lastWords()}`); done(false); };
  const q = request({ host: '127.0.0.1', port: door, method: 'POST', path: '/' }, (r) => { r.setEncoding('utf8'); r.on('data', (d) => { got += d; process.stdout.write(d.replace(/\0(ok|bad)$/, '')); }); r.on('end', () => done(got.endsWith('\0ok'))); r.on('error', gone); });
  q.on('error', (e) => (e.code === 'ECONNREFUSED' ? fail(e) : gone(e)));
  q.end(JSON.stringify({ list, out, size, against }));
});
const log = join(tmpdir(), `dpoint-debug-${port}.log`), lastWords = () => { try { const t = readFileSync(log, 'utf8').trim().slice(-800); return t ? `: ${t}` : ', without a word, probably killed or out of memory'; } catch { return ''; } };

if (serve) {
  let say = () => {}, busy = false, last = Date.now(), ready = false, dead = false, callers = 0;
  const st = new Stage((x) => say(x)), others = () => { try { return readdirSync(join(tmpdir(), 'dpoint-slots', 'browser-line')).length > 0; } catch { return false; } };
  const opened = st.open(size), end = async () => { await st.close(); process.exit(0); };
  for (const what of ['uncaughtException', 'unhandledRejection']) process.on(what, (e) => { console.error(e); say(`FAILED the debug tool itself: ${e?.stack ?? e}`); setTimeout(() => void end(), 200); });
  const http = createServer((q, r) => {
    if (q.method !== 'POST') { r.end(); return; }
    let body = '';
    callers++;
    r.once('close', () => { callers--; last = Date.now(); });
    q.on('data', (d) => { body += d; });
    q.on('end', async () => {
      while (busy) await sleep(50);
      busy = true;
      say = (x) => r.write(`${x}\n`);
      let ok = false;
      if (!st.free) say(WAITING);
      try {
        await opened;
        const { list, out, size, against: other } = JSON.parse(body), old = st.stale();
        if (other && other !== against) throw new Error(`the page open on port ${port} ${against ? `stands against ${against}` : 'has no older build beside it'}: order close first`);
        st.out = out;
        if (size && size !== st.size) say(`       the open page changes to ${await st.resize(size)}`);
        if (old.length && !list.includes('reload')) say(`note: saved since this page was loaded: ${old.slice(0, 4).join(' ')}${old.length > 4 ? ` and ${old.length - 4} more` : ''}. "reload" takes the new code.`);
        ok = await st.all(list);
      } catch (e) { say(`FAILED ${e.message ?? e}`); }
      const over = dead || st.done || !st.browser?.connected;
      if (over) { http.close(); await st.close(); }
      r.end(`\0${ok ? 'ok' : 'bad'}`, () => { if (over) setTimeout(() => process.exit(0), 50); });
      busy = false;
      last = Date.now();
    });
  }).listen(door, '127.0.0.1');
  opened.then(() => { ready = true; last = Date.now(); }, () => { dead = true; last = Date.now(); });
  setInterval(() => { if (!callers && !(busy && ready) && Date.now() - last > 1000 * (dead ? 2 : !ready ? PAGE_S : others() ? Math.min(keep, 15) : keep)) void end(); }, 500);
} else {
  const open = await new Promise((r) => { const q = request({ host: '127.0.0.1', port: door, method: 'GET', path: '/', timeout: 1000 }); q.on('error', () => r(false)); q.on('socket', (s) => s.once('connect', () => { r(true); q.destroy(); })); q.end(); });
  if (open) { const ok = await ask(lines); if (ok !== 'lost') process.exit(ok ? 0 : 1); }
  if (keep) for (let n = 1; ; n++) {
    const words = openSync(log, 'w');
    spawn(process.execPath, [fileURLToPath(import.meta.url), '--serve', '--port', String(port), '--size', size ?? '1600x900', '--keep', String(keep), '--out', out, ...(against ? ['--against', against] : [])], { cwd: root, detached: true, stdio: ['ignore', 'ignore', words], windowsHide: true }).unref();
    closeSync(words);
    let ok;
    for (let i = 0; ok === undefined; i++) { try { ok = await ask(lines); } catch (e) { if (i > 40) throw e; await sleep(250); } }
    if (ok !== 'lost') process.exit(ok ? 0 : 1);
    console.log(`${n < 3 ? 'note:' : 'FAILED'} the page server ended while it waited${lastWords()}${n < 3 ? '. Starting it again' : ''}`);
    if (n === 3) process.exit(1);
    await sleep(2000);
  }
  const st = new Stage((x) => console.log(x)), t = Date.now();
  let ok = false;
  try {
    await st.open(size ?? '1600x900');
    if (!quiet) console.log(`${((Date.now() - t) / 1000).toFixed(1).padStart(5)} s  page open`);
    ok = await st.all(lines);
  } catch (e) { console.log(`FAILED ${e.message}`); }
  await st.close();
  process.exit(ok ? 0 : 1);
}
