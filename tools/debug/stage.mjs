import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { root, short, versionOf } from './code.mjs';
import { film } from './film.mjs';
import { differ, suffix } from './images.mjs';
import { costs, joined, ms, rank } from './numbers.mjs';
import { PageServer } from './server.mjs';

const PAGE_S = 120, RENEWALS = 12, CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'];
const ARGS = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--force_high_performance_gpu', '--autoplay-policy=no-user-gesture-required', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'];
const LOOKS = new Set(['shot', 'strip', 'film', 'cost', 'live', 'events', 'state', 'near', 'hash', 'size', 'scale', 'reload', 'compare']);
export const real = (p) => (process.platform === 'win32' ? p.replace(/^\/([a-z])\//i, '$1:/') : p);
const up = (p) => fetch(`http://localhost:${p}`).then(() => true, () => false);
const WxH = (t) => { const m = /^(\d+)x(\d+)$/.exec(t ?? ''); if (!m) throw new Error(`"${t}" is no size like 1920x1080`); return [Number(m[1]), Number(m[2])]; };
const since = (t) => `${((Date.now() - t) / 1000).toFixed(1).padStart(5)} s`;
const begins = (line) => /^(map|page)\b(?!\s+deploy\b)/.test(line);

export class Stage {
  constructor(say, { port, against = null, out = '.', quiet = false, browser = null, early = [] }) {
    this.say = say; this.out = out; this.quiet = quiet; this.browser = browser; this.early = early; this.against = against; this.port = port;
    this.past = [];
    this.sides = [{ name: 'new', port, over: null }, ...(against ? [{ name: 'old', port: port + 1, over: against }] : [])];
    for (const s of this.sides) s.old = s.over !== null;
  }
  async open(text) {
    const { against } = this;
    if (against && !statSync(against, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`--against ${against} is no folder`);
    const [width, height] = WxH(text), own = !this.browser;
    if (own) { const { slot } = await import('../slots.mjs'), { default: puppeteer } = await import('puppeteer-core'); this.free = await slot('browser'); this.launch = puppeteer.launch({ executablePath: CHROME.find(existsSync), headless: true, protocolTimeout: 600_000, args: ARGS }); this.launch.catch(() => {}); }
    for (const s of this.sides) {
      if (await up(s.port)) { if (s.old) throw new Error(`port ${s.port} is taken, the older build needs it`); continue; }
      s.server = new PageServer(s.port, s.over);
      await s.server.start();
    }
    if (own) this.browser = await this.launch;
    this.size = text;
    for (const s of this.sides) {
      const tag = against ? `${s.name}: ` : '', bad = (text) => { this.failed = true; this.say(`${tag}${text}`); s.broken?.(new Error(`the page does not start: ${text.slice(0, 300)}`)); };
      s.page = await this.browser.newPage();
      for (const f of this.early) await s.page.evaluateOnNewDocument(f);
      await s.page.setViewport({ width, height });
      s.page.on('pageerror', (e) => bad(`PAGE ERROR ${e.stack ?? e.message}`));
      s.page.on('response', (r) => { if (r.status() >= 500) bad(`${r.status()} ${r.url()}`); });
      s.page.on('console', (m) => { if (['error', 'warn', 'warning'].includes(m.type()) && !/X3595|WebSocket connection to|READ-usage buffer was written|status of (404|500)/.test(m.text())) this.say(`${tag}${m.type()} ${m.text().slice(0, 1200)}`); });
    }
    await this.load();
  }
  async load() {
    for (const s of this.sides) await this.enter(s);
    this.lame = false;
  }
  async enter(s) {
    this.lame = true;
    s.renewed = 0;
    await s.page.bringToFront();
    const broken = new Promise((_, no) => { s.broken = no; }), start = s.page.goto(`http://localhost:${s.port}/?debug`, { waitUntil: 'load', timeout: PAGE_S * 1000 }).then(() => s.page.waitForFunction('window.ready === true', { timeout: PAGE_S * 1000 }));
    start.catch(() => {});
    try { await Promise.race([start, broken]); } finally { s.broken = null; }
    await this.sharpen(s);
  }
  async sharpen(s) { if (this.scale) await s.page.evaluate((l) => window.debug.order(l), `scale ${this.scale}`); }
  async reload() {
    for (const s of this.sides) s.server?.renew();
    await this.load();
    this.past = [];
    return 'the page has the present code; next: map';
  }
  /** Runs only the changed parts again in the open page where that is the same as a new page, else loads it anew. */
  async renew(s) {
    const { list, parts, entry } = s.server.renew(), fault = await s.server.fault(list);
    if (fault) throw new Error(fault);
    if (parts && !entry && !this.lame) return { list, how: 'the page uses none of it' };
    if (parts && !this.lame && ++s.renewed <= RENEWALS) {
      this.lame = true;
      await s.page.bringToFront();
      const bad = await s.page.evaluate(async (entry) => { try { window.stand.close(); await import(entry); return window.ready ? null : 'not ready'; } catch (e) { return String(e.stack ?? e); } }, entry);
      if (!bad) { await this.sharpen(s); this.lame = false; return { list, how: `${parts.size} parts run again, map kept`, again: true }; }
      this.say(`note: the changed parts did not start in the open page (${bad.slice(0, 300)})`);
    }
    await this.enter(s);
    this.lame = false;
    return { list, how: 'page loaded anew', again: true };
  }
  async fresh(line) {
    const late = this.sides.filter((s) => s.server && (this.lame || s.server.owed.length || s.server.news().length));
    if (!late.length || /^(reload|size|compare)\b/.test(line)) return;
    const t = Date.now(), lame = this.lame, done = [];
    for (const s of late) { this.lame = lame; done.push(await this.renew(s)); }
    const past = begins(line) || !done.some((d) => d.again) ? [] : this.past;
    for (const l of past) await this.order(l);
    this.say(`${since(t)}  NEW CODE ${short([...new Set(done.flatMap((d) => d.list))])}: ${[...new Set(done.map((d) => d.how))].join('; ')}${past.length ? `; again: ${past.map((l) => l.slice(0, 60)).join(' | ')}` : ''}`);
    this.tellVersion();
  }
  get code() { return this.sides.map((s) => s.server?.sum ?? '?').join(' against '); }
  tellVersion() {
    const { code } = this;
    if (code !== this.told?.code) this.told = { code, text: this.sides[0].server ? versionOf(this.sides[0].server.sum) : `whatever serves port ${this.port}` };
    this.say(`       code ${this.told.text}; ${this.size}`);
  }
  async resize(text, scale) {
    const [width, height] = WxH(text);
    this.size = text;
    if (scale) this.scale = Number(scale);
    for (const s of this.sides) { await s.page.bringToFront(); await s.page.setViewport({ width, height }); if (scale) await this.sharpen(s); }
    return `${text}${this.scale ? ` at ${this.scale}` : ''}`;
  }
  file(name) { const path = resolve(this.out, real(name)); mkdirSync(dirname(path), { recursive: true }); return path; }
  async bare(s, hud) {
    await s.page.evaluate((hud) => {
      const off = hud === 'off' || (hud !== 'on' && window.debug.film !== null);
      for (const e of document.querySelectorAll('#hud, #root, .xray')) e.style.visibility = off ? 'hidden' : '';
    }, hud);
  }
  async take(s, hud, options = {}) {
    await s.page.bringToFront();
    const blank = await s.page.evaluate(async () => { await window.debug.picture(); return window.debug.blank(); });
    await this.bare(s, hud);
    return { bytes: await s.page.screenshot(options), blank };
  }
  async picture(file, hud) {
    const path = this.file(file), made = [];
    for (const s of this.sides) {
      const to = s.old ? suffix(path, '-old') : path, { bytes, blank } = await this.take(s, hud, { path: to, ...(/\.jpe?g$/i.test(file) && { type: 'jpeg', quality: 90 }) });
      made.push(bytes);
      if (blank) throw new Error(`${to}: ${blank}`);
    }
    if (made.length < 2) return `${path}  (code ${this.code})`;
    const { share, most, png } = await differ(this.sides[0].page, made);
    writeFileSync(suffix(path.replace(/\.\w+$/, '.png'), '-diff'), png);
    return `${path}  (code ${this.code}) differs from old in ${(share * 100).toFixed(3)} % of the pixels, by ${most} of 255 at most`;
  }
  /** The two pages measured in turn, so that both see the same load on the machine. */
  async rounds(line, o) {
    const get = async (s, l) => { await s.page.bringToFront(); return s.page.evaluate((l) => window.debug.order(l), l); };
    const rounds = o.s ? Math.max(1, Math.ceil(Number(o.s))) : 8, rest = line.replace(/\s(n|s)=\S+/g, ''), part = o.s ? `${rest} s=${Number(o.s) / rounds}` : `${rest} n=${Math.max(6, Math.ceil(Number(o.n ?? 96) / rounds))}`, seen = this.sides.map(() => []);
    for (let i = 0; i < rounds; i++) for (const k of i % 2 ? [1, 0] : [0, 1]) seen[k].push(await get(this.sides[k], part));
    return seen;
  }
  async cost(line, o) {
    if (!this.against) return costs(await this.tell(line), !!o.s);
    const seen = await this.rounds(line, o), step = (key) => { const d = seen[0].map((c, i) => rank(c[key], 0.5) - rank(seen[1][i][key], 0.5)); return `${ms(rank(d, 0.5))} [${ms(rank(d, 0))} to ${ms(rank(d, 1))}]`; };
    return `\n         new ${costs(joined(seen[0]), !!o.s)}\n         old ${costs(joined(seen[1]), !!o.s)}\n         new minus old, over ${seen[0].length} rounds in turn: graphics card ${step('gpu')} ms, processor ${step('cpu')} ms`;
  }
  async order(line) {
    const [verb, ...w] = line.split(/\s+/), o = Object.fromEntries(w.filter((x) => x.includes('=')).map((x) => x.split(/=(.*)/s))), file = w.find((x) => !x.includes('='));
    if (verb === 'reload') return this.reload();
    if (verb === 'size') return this.resize(file, o.scale);
    if (verb === 'compare') return this.compare(w.filter((x) => !x.includes('=')), o);
    if (verb === 'cost') return this.cost(line, o);
    if (verb === 'film') return film(this, file, o);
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
    for (const s of this.sides) { if (this.against) await s.page.bringToFront(); got.push(await s.page.evaluate((l) => window.debug.order(l), line)); }
    if (got.length < 2 || JSON.stringify(got[0]) === JSON.stringify(got[1])) return got[0];
    return { new: got[0], old: got[1] };
  }
  async compare(names, o) {
    const { Compare } = await import('./compare.mjs');
    this.pair ??= new Compare(this);
    return this.pair.run(names, o);
  }
  remember(line) {
    const [verb] = line.split(/\s/), wait = /^shot\b.*\swait=(\S+)/.exec(line)?.[1];
    if (begins(line)) this.past = [];
    if (wait) this.past.push(`run ${wait}`); else if (!LOOKS.has(verb)) this.past.push(line);
  }
  async all(list) {
    this.failed = false;
    this.tellVersion();
    for (const l of list) {
      if (l === 'close') { this.done = true; break; }
      if (this.pair && !l.startsWith('compare')) { await this.pair.close(); this.pair = null; }
      try { await this.fresh(l); } catch (e) { this.failed = true; this.say(`FAILED  the new code does not run  ->  ${String(e.message ?? e).split('\n    at')[0]}`); break; }
      const t = Date.now();
      try {
        const r = await this.order(l), text = r === undefined ? 'ok' : typeof r === 'string' ? r : JSON.stringify(r);
        this.remember(l);
        if (!this.quiet || /^(shot|strip|film|state|events|near|hash|eval|cost|live|hit|compare)\b/.test(l)) this.say(`${since(t)}  ${l}  ->  ${text}`);
      } catch (e) { this.failed = true; this.say(`FAILED  ${l}  ->  ${String(e.message ?? e).split('\n    at')[0]}`); if (/Target closed|Session closed|detached/.test(String(e))) { this.done = true; break; } }
    }
    return !this.failed;
  }
  async close() {
    await this.pair?.close();
    if (this.launch) await this.browser?.close().catch(() => {}); else for (const s of this.sides) await s.page?.close().catch(() => {});
    for (const s of this.sides) await s.server?.close();
  }
}
