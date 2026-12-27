import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { git, root, short, versionOf } from './code.mjs';
import { film } from './film.mjs';
import { Forecast, kindOf } from './forecast.mjs';
import { Hands, screenOf } from './hands.mjs';
import { differ, grid, suffix } from './images.mjs';
import { costs, joined, ms, ownersText, rank } from './numbers.mjs';
import { Lost } from './lost.mjs';
import { withoutS3tc } from './pretend.mjs';
import { PageServer } from './server.mjs';
import { cut, diff, sheetOf } from './pictures.mjs';
import { columns, cropOf, unroll } from './sheets.mjs';
import { situation } from './situations.mjs';
import { keep, kept } from './saved.mjs';
import { Watch, placeIn } from './watch.mjs';

const PAGE_S = 120, RENEWALS = 12, CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'];
const ARGS = ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--force_high_performance_gpu', '--autoplay-policy=no-user-gesture-required', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'];
const CARDS = { full: { args: ['--use-angle=d3d11'], early: [] }, etc2: { args: ['--use-angle=d3d11'], early: [withoutS3tc] }, software: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'], early: [withoutS3tc] } };
const LOOKS = new Set(['shot', 'strip', 'film', 'cost', 'live', 'events', 'state', 'near', 'hash', 'size', 'scale', 'reload', 'compare', 'screen', 'card', 'lab', 'read', 'names', 'check', 'flicker', 'popping', 'owners', 'sheet', 'scene', 'save', 'load', 'online', 'as', 'line', 'rule', 'offline', 'cut', 'diff']), TELLS = /^(cut|diff|read|names|check|flicker|popping|owners|sheet|shot|strip|film|state|events|near|hash|eval|cost|live|hit|compare)\b/;
export const real = (p) => (process.platform === 'win32' ? p.replace(/^\/([a-z])\//i, '$1:/') : p);
const up = (p) => fetch(`http://localhost:${p}`).then((r) => ({ ours: r.headers.has('x-debug-page') }), () => null);
const WxH = (t) => { const m = /^(\d+)x(\d+)$/.exec(t ?? ''); if (!m) throw new Error(`"${t}" is no size like 1920x1080`); return [Number(m[1]), Number(m[2])]; };
const since = (t) => `${((Date.now() - t) / 1000).toFixed(1).padStart(5)} s`;
const begins = (line) => /^(map|page|scene|load)\b(?!\s+(deploy|pause|results)\b)/.test(line);
const words = (line) => (line.match(/(?:[^\s"]|"[^"]*")+/g) ?? []).map((w) => w.replaceAll('"', ''));

export class Stage {
  constructor(say, { port, against = null, out = '.', quiet = false, browser = null, early = [], card = 'full', given = false, key = 'none', home, who }) {
    Object.assign(this, { say, out, quiet, browser, early, against, port, card, given, key, home, who, lost: new Lost(), profiles: 0, past: [], tray: [], found: new Set(), name: null, forecast: new Forecast(), inLab: null });
    this.whole = [{ name: 'new', port, over: null }, ...(against ? [{ name: 'old', port: port + 1, over: against }] : [])];
    for (const s of this.whole) Object.assign(s, { old: s.over !== null, lame: true });
    this.sides = this.whole;
  }
  async open(text = '1600x900', call = {}) {
    const { against } = this;
    if (against && !statSync(against, { throwIfNoEntry: false })?.isDirectory()) {
      const { checkout } = await import('./compare.mjs'), commit = against === 'master' ? git('merge-base', 'HEAD', 'origin/master') : git('rev-parse', '--verify', '--quiet', `${against}^{commit}`);
      if (!commit) throw new Error(`--against ${against} is no folder and no commit`);
      this.whole[1].over = this.dir = checkout(commit, this.home);
    }
    WxH(text);
    this.size = text;
    this.screenAs = [text, {}];
    this.own = !this.browser;
    if (this.own && !(await this.seat(call))) return false;
    for (const s of this.sides) {
      const other = await up(s.port);
      if (other && (s.old || !this.given || other.ours)) throw new Error(`port ${s.port} is taken${other.ours ? ' by the page of another caller' : ''}`);
      if (other) continue;
      s.server = new PageServer(s.port, s.over, this.key);
      await s.server.start();
    }
    if (this.own) this.browser = await this.launch;
    for (const s of this.sides) await this.tab(s);
    return true;
  }
  start() {
    this.profile = this.home && join(this.home, `profile-${++this.profiles}`);
    this.launch = import('puppeteer-core').then(({ default: p }) => p.launch({ executablePath: CHROME.find(existsSync), headless: true, pipe: true, protocolTimeout: 600_000, ...(this.profile && { userDataDir: this.profile }), args: [...CARDS[this.card].args, ...ARGS] }));
    this.launch.catch(() => {});
  }
  async quit() {
    await this.browser?.close().catch(() => {});
    this.browser = null;
    if (this.profile) try { rmSync(this.profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { }
  }
  /** Waits for a place among the browsers and starts one; false if the caller went away meanwhile. */
  async seat(call) {
    const { slot } = await import('../slots.mjs');
    this.place = await slot('browser', { ...call, who: this.who, say: (x) => this.say(x) });
    if (this.place) this.start();
    return !!this.place;
  }
  /** Makes sure of the browser before a call: the old one, or a new one if somebody took the place or it broke. */
  async hold(call) {
    if (this.browser?.connected && !this.broken && this.place?.busy()) return true;
    if (this.browser) await this.yield(this.place?.taken() ? undefined : 'its browser broke');
    if (!(await this.seat(call))) return false;
    this.browser = await this.launch;
    for (const s of this.sides) await this.tab(s);
    return true;
  }
  /** Gives browser and place away; the page server stays for the next order. */
  async yield(why = `${this.place.taken()} waited for a browser and took the place while you were idle`) {
    this.lost.lose({ past: this.past, inLab: this.inLab, online: !!this.net }, why);
    await this.net?.close();
    await this.pair?.close();
    await this.quit();
    this.place?.();
    for (const s of this.whole) Object.assign(s, { page: null, cdp: null, lame: true });
    Object.assign(this, { net: null, pair: null, place: null, blank: null, labPage: null, labWatch: null, inLab: null, past: [], tray: [], broken: false, told: null, sides: this.whole });
  }
  watch(s, page) {
    const refused = async (url) => (s.server ? (await s.server.why(url)) : null);
    return new Watch(page, { say: (x) => this.say(x), tag: this.against || this.net ? `${s.name}: ` : '', refused, ...(s.server && { where: (...a) => s.server.where(...a) }) });
  }
  async tab(s, context = this.browser) {
    const [width, height] = WxH(this.size);
    await s.page?.close().catch(() => {});
    s.page = await context.newPage();
    s.cdp = null;
    s.lame = true;
    for (const f of [...CARDS[this.card].early, ...this.early]) await s.page.evaluateOnNewDocument(f);
    await s.page.setViewport({ width, height });
    s.watch = this.watch(s, s.page);
    s.hands = new Hands(s);
    if (this.screened) await s.hands.screen(this.screened);
  }
  /** Runs something in the page of one side; whatever breaks there meanwhile ends it at once. */
  ask(s, f, ...a) { return s.watch.during(() => s.page.evaluate(f, ...a)); }
  async enter(s) {
    s.lame = true;
    s.renewed = 0;
    await s.page.bringToFront();
    await s.watch.during(async () => {
      await s.page.goto(`http://localhost:${s.port}/?debug`, { waitUntil: 'domcontentloaded', timeout: PAGE_S * 1000 });
      await s.page.waitForFunction('window.ready === true', { timeout: PAGE_S * 1000, polling: 30 });
    });
    await this.sharpen(s);
    s.lame = false;
  }
  async sharpen(s) { if (this.scale) await this.ask(s, (l) => window.debug.order(l), `scale ${this.scale}`); }
  async reload() {
    for (const s of this.sides) { s.server?.renew(); await this.enter(s); }
    this.past = [];
    return 'the page has the present code; next: map';
  }
  /** Runs only the changed parts again in the open page where that is the same as a new page, else loads it anew. */
  async renew(s) {
    const { list, parts, entry, anew } = s.server.renew(), fault = await s.server.fault(list);
    if (fault) throw new Error(fault);
    if (parts && !entry && !s.lame) return { list, how: 'the page uses none of it' };
    if (parts && !s.lame && ++s.renewed <= RENEWALS) {
      s.lame = true;
      await s.page.bringToFront();
      const bad = await this.ask(s, async (entry, anew) => { try { window.stand.close(); if (anew) window.standMap = null; await import(entry); return window.ready ? null : 'not ready'; } catch (e) { return String(e.stack ?? e); } }, entry, anew).catch((e) => e.message);
      if (!bad) { await this.sharpen(s); s.lame = false; return { list, how: `${parts.size} parts run again, ${anew ? 'map made anew' : 'map kept'}`, again: true }; }
      this.say(`note: the changed parts did not start in the open page (${bad.split('\n')[0].slice(0, 300)})`);
    }
    await this.enter(s);
    return { list, how: 'page loaded anew', again: true };
  }
  async fresh(line) {
    if (/^(reload|size|compare|lab|screen|card|offline|cut|diff)\b|^sheet\s+\S+\s+[^\s=]+(\s|$)/.test(line) || (this.net && !begins(line))) return;
    if (this.net) { await this.net.close(); this.net = null; }
    const newer = (s) => s.server && (s.server.owed.length || s.server.news().length), late = this.sides.filter((s) => s.lame || newer(s));
    if (this.inLab && /^shot\b/.test(line)) { if (this.labStale || this.sides.some(newer)) await this.lab(this.inLab); return; }
    if (!late.length) return;
    const t = Date.now(), first = late.every((s) => !s.born), done = [];
    for (const s of late) { if (s.server && s.born) done.push(await this.renew(s)); else { await this.enter(s); done.push({ list: [], how: 'page loaded', again: s.born }); } s.born = true; }
    const past = begins(line) || !done.some((d) => d.again) ? [] : this.past;
    await this.again(past);
    const files = [...new Set(done.flatMap((d) => d.list))];
    if (first || (this.quiet && !files.length)) return;
    this.say(`${since(t)}  ${files.length ? `NEW CODE ${short(files)}` : 'NEW PAGE'}: ${[...new Set(done.map((d) => d.how))].join('; ')}${past.length ? `; again: ${past.map((l) => l.slice(0, 60)).join(' | ')}` : ''}`);
    this.tellVersion();
  }
  async again(past) { for (const l of past) await this.order(l); }
  get code() { return this.sides.map((s) => s.server?.sum ?? '?').join(' against '); }
  tellVersion() {
    const { code } = this;
    if (code !== this.told?.code) this.told = { code, text: this.sides[0].server ? versionOf(this.sides[0].server.sum) : `whatever serves port ${this.port}` };
    this.say(`       code ${this.told.text}; ${this.shape ?? this.size}${this.card === 'full' ? '' : `, card ${this.card}`}`);
  }
  async resize(text, scale) {
    WxH(text);
    if (scale) this.scale = Number(scale);
    await this.screen(text, {});
    if (scale) for (const s of this.sides) if (!s.lame) await this.sharpen(s);
    return `${text}${this.scale ? ` at ${this.scale}` : ''}`;
  }
  async screen(name, o) {
    const next = screenOf(name, o), turned = next.touch !== (this.screened?.touch ?? false), born = this.sides.some((s) => s.born);
    this.screened = next;
    this.screenAs = [name, o];
    this.size = next.size.join('x');
    this.shape = `${name === this.size ? '' : `${name} `}${this.size}${next.dpr === 1 ? '' : ` at ${next.dpr}`}${next.touch ? ', touch' : ''}`;
    for (const s of this.sides) {
      await s.page.bringToFront();
      if (turned) { await s.page.goto('about:blank'); s.lame = true; }
      await s.hands.screen(next);
    }
    return `${this.shape}${turned && born ? '; the page loads anew and does its orders again' : ''}`;
  }
  async use(card) {
    if (!CARDS[card]) throw new Error(`no card "${card}", only ${Object.keys(CARDS).join(' ')}`);
    if (card === this.card) return card;
    const other = CARDS[card].args.join() !== CARDS[this.card].args.join();
    if (other && !this.own) throw new Error('this browser is shared and keeps its card');
    this.card = card;
    this.blank = this.labPage = null;
    if (other) { await this.quit(); this.start(); this.browser = await this.launch; }
    for (const s of this.sides) await this.tab(s);
    return card;
  }
  /** One of the small scenes of src/dev/lab instead of a whole map. */
  async lab(line, [width, height] = WxH(this.size)) {
    const [bench = 'vehicle', ...w] = words(line).slice(1), s = this.sides[0], q = new URLSearchParams({ bench });
    for (const x of w) { const [k, v = '1'] = x.split(/=(.*)/s); q.set(k, v); }
    if (s.server?.news().length || s.server?.owed.length) { const { list } = s.server.renew(), fault = await s.server.fault(list); s.lame = true; if (fault) throw new Error(fault); }
    const page = this.labPage ??= await this.browser.newPage();
    this.labWatch = page === this.labWatch?.page ? this.labWatch : this.watch(s, page);
    await page.setViewport({ width, height });
    await page.bringToFront();
    await this.labWatch.during(async () => { await page.goto(`http://localhost:${s.port}/lab.html?${q}`, { waitUntil: 'domcontentloaded' }); await page.waitForFunction('window.ready === true', { timeout: PAGE_S * 1000, polling: 30 }); });
    this.inLab = line;
    this.labStale = false;
    return `the small scene ${bench} is up; shot takes it, any order for the game goes back`;
  }
  file(name) { const path = resolve(this.out, real(name)); mkdirSync(dirname(path), { recursive: true }); return path; }
  bare(s, hud) {
    return s.page.evaluate((hud) => {
      const off = hud === 'off' || (hud !== 'on' && window.debug.film !== null);
      for (const e of document.querySelectorAll('#hud, #root, .xray')) e.style.visibility = off ? 'hidden' : '';
    }, hud);
  }
  async take(s, hud, options = {}) {
    if (this.inLab) { await this.labPage.bringToFront(); return { bytes: await this.labPage.screenshot(options), blank: null }; }
    await s.page.bringToFront();
    const blank = await this.ask(s, async () => { await window.debug.picture(); return window.debug.blank(); });
    await this.bare(s, hud);
    return { bytes: await s.page.screenshot(options), blank };
  }
  /** Says what is wrong with the picture just taken, each thing once in a call. */
  async look(hud) {
    if (this.inLab) return;
    const list = (await this.ask(this.sides[0], (shown) => window.debug.faults(shown && window.debug.film === null), hud !== 'off')).filter((x) => !this.found.has(x));
    for (const x of list) this.found.add(x);
    for (const x of list.slice(0, 6)) this.say(`  look   ${this.name ? `${this.name}: ` : ''}${x}`);
    if (list.length > 6) this.say(`  look   and ${list.length - 6} more: order check`);
  }
  async sheet(file, o) {
    if (!file) throw new Error('sheet <file.jpg> [cols=3]');
    if (!this.tray.length) throw new Error('no picture for the sheet: shot before it');
    const n = this.tray.length;
    writeFileSync(this.file(file), await grid(this.sides[0].page, this.tray.splice(0), columns(n, o.cols), /\.png$/i.test(file) ? 'image/png' : 'image/jpeg'));
    return `${this.file(file)}  (${n} pictures, code ${this.code})`;
  }
  async play(list) { for (const l of list) { await this.order(l); this.remember(l); } }
  async picture(file, hud, o = {}) {
    const path = file && this.file(file), made = [];
    for (const s of this.inLab ? [this.sides[0]] : this.sides) {
      const to = file && (s.old ? suffix(path, '-old') : path), jpeg = /\.jpe?g$/i.test(file ?? '') && { type: 'jpeg', quality: 90 }, clip = o.crop && { clip: { ...cropOf(o.crop, ...WxH(this.size)), scale: Number(o.zoom ?? 1) } }, pair = this.against && !this.inLab;
      const { bytes, blank } = await this.take(s, hud, { ...clip, ...(!(pair && jpeg) && { ...(to && { path: to }), ...jpeg }) });
      if (pair && jpeg) await s.page.screenshot({ path: to, ...jpeg, ...clip });
      made.push(bytes);
      this.tray.push({ bytes, label: `${this.against ? `${s.name}  ` : ''}${this.name ?? file ?? this.tray.length + 1}` });
      if (blank) throw new Error(`${to || 'the picture'}: ${blank}`);
    }
    if (!o.strip) await this.look(hud);
    if (!file) return 'for the sheet';
    if (made.length < 2) return `${path}  (code ${this.code})`;
    const { share, most, png } = await differ(this.sides[0].page, made);
    writeFileSync(suffix(path.replace(/\.\w+$/, '.png'), '-diff'), png);
    return `${path}  (code ${this.code}) differs from old in ${(share * 100).toFixed(3)} % of the pixels, by ${most} of 255 at most`;
  }
  /** The pages measured in turn, so that both see the same load on the machine. */
  async rounds(line, o) {
    const get = async (s, l) => { await s.page.bringToFront(); return this.ask(s, (l) => window.debug.order(l), l); };
    const rounds = o.s ? Math.max(1, Math.ceil(Number(o.s))) : 8, rest = line.replace(/\s(n|s)=\S+/g, ''), part = o.s ? `${rest} s=${Number(o.s) / rounds}` : `${rest} n=${Math.max(6, Math.ceil(Number(o.n ?? 96) / rounds))}`, seen = this.sides.map(() => []), turn = this.sides.map((_, k) => k);
    for (let i = 0; i < rounds; i++) for (const k of i % 2 ? turn.toReversed() : turn) seen[k].push(await get(this.sides[k], part));
    return seen;
  }
  async cost(line, o) {
    if (!this.against) return costs(await this.tell(line), !!o.s);
    const seen = await this.rounds(line, o), step = (key) => { const d = seen[0].map((c, i) => rank(c[key], 0.5) - rank(seen[1][i][key], 0.5)); return `${ms(rank(d, 0.5))} [${ms(rank(d, 0))} to ${ms(rank(d, 1))}]`; };
    return `\n         new ${costs(joined(seen[0]), !!o.s)}\n         old ${costs(joined(seen[1]), !!o.s)}\n         new minus old, over ${seen[0].length} rounds in turn: graphics card ${step('gpu')} ms, processor ${step('cpu')} ms`;
  }
  async order(line) {
    const [verb, ...w] = words(line), plain = w.filter((x) => !/^[a-z]+=/i.test(x)), o = Object.fromEntries(w.filter((x) => /^[a-z]+=/i.test(x)).map((x) => x.split(/=(.*)/s))), [file] = plain, hand = (f) => this.hand(f);
    if (verb === 'reload') return this.reload();
    if (verb === 'size') return this.resize(file, o.scale);
    if (verb === 'screen') return this.screen(file, o);
    if (verb === 'card') return this.use(file);
    if (verb === 'compare') return this.compare(plain, o);
    if (verb === 'lab') return this.lab(line);
    if (verb !== 'shot') this.inLab = null;
    if (verb === 'online') {
      const { Online } = await import('./online.mjs');
      await this.net?.close();
      this.net = new Online(this);
      try { return await this.net.start(o); } catch (e) { await this.net.close(); this.net = null; throw e; }
    }
    if (verb === 'as' || verb === 'line' || verb === 'rule') { if (!this.net) throw new Error(`${verb} belongs to an online battle: online players=2 first`); return verb === 'as' ? this.net.as(file) : verb === 'rule' ? this.net.rule(o) : this.net.set(o); }
    if (verb === 'offline') { await this.net?.close(); this.net = null; return 'back in the page of its own'; }
    if (verb === 'cut') return cut(this, plain, o);
    if (verb === 'diff') return diff(this, plain);
    if (verb === 'sheet') return plain.length > 1 ? sheetOf(this, file, plain.slice(1), o) : this.sheet(file, o);
    if (verb === 'scene') { this.past = []; await this.play(situation(file, o)); return this.past.join(' | '); }
    if (verb === 'save') { keep(this.key, file, this.past); return `${this.past.length} orders kept as ${file}`; }
    if (verb === 'load') { const list = file === 'last' ? this.lost.orders : kept(this.key, file); this.past = []; await this.play(list); return list.join(' | '); }
    if (verb === 'cost') return this.cost(line, o);
    if (verb === 'owners') { const [now, old] = await this.each(line); return ownersText(now, old, Number(o.n ?? 10)); }
    if (verb === 'film') return film(this, file, o);
    if (verb === 'touch') return hand((h) => h.touch(plain[0], plain.slice(1), o));
    if (verb === 'pad') return hand((h) => h.pad([...plain], o));
    if (verb === 'key') return hand((h) => h.key(plain, o));
    if (verb === 'type') return hand((h) => h.type(line.slice(5)));
    if (verb === 'hover' || verb === 'press' || verb === 'wheel') return hand((h) => h.pointer(verb, plain.join(' '), o));
    if (verb === 'map' && o.card) { await this.use(o.card); line = line.replace(/\s+card=\S+/, ''); for (const s of this.sides) if (s.lame) { await this.enter(s); s.born = true; } }
    if (verb === 'eval' && w[0]?.startsWith('@')) line = `eval ${readFileSync(resolve(root, real(w[0].slice(1))), 'utf8')}`;
    if (verb !== 'shot' && verb !== 'strip') return this.tell(line);
    if (!file && (verb === 'strip' || !(this.name || this.sheeted))) throw new Error(`${verb} <file>${verb === 'shot' ? ', or shot alone with a sheet <file.jpg> after it' : ''}`);
    if (verb === 'shot') { if (o.wait) await this.tell(`run ${o.wait}`); return this.picture(file && this.name ? suffix(file, `-${this.name.replace(/[^\w.-]+/g, '-')}`) : file, o.hud, o); }
    const { tray, name } = this, every = Number(o.every ?? 0.25), list = [];
    this.tray = [];
    try {
      for (let i = 0; i < Number(o.n ?? 6); i++) { if (i) await this.tell(`run ${every}`); this.name = `${(i * every).toFixed(2)} s`; list.push(await this.picture(o.single ? suffix(file, `-${i}`) : undefined, o.hud, { ...o, strip: true })); }
      return o.single ? list : await this.sheet(file, o);
    } finally { Object.assign(this, { tray, name }); }
  }
  alike(got) { return got.length < 2 || JSON.stringify(got[0]) === JSON.stringify(got[1]) ? got[0] : { new: got[0], old: got[1] }; }
  async hand(f) {
    const got = [];
    for (const s of this.sides) { await s.page.bringToFront(); got.push(await s.watch.during(() => f(s.hands))); }
    return this.alike(got);
  }
  async tell(line) { return this.alike(await this.each(line)); }
  async each(line) {
    const got = [], tell = (s) => this.ask(s, (l) => window.debug.order(l), line);
    for (const s of this.sides) { if (this.against) await s.page.bringToFront(); got.push(await tell(s)); }
    return got;
  }
  async compare(names, o) {
    const { Compare } = await import('./compare.mjs');
    this.pair ??= new Compare(this);
    return this.pair.run(names, o);
  }
  remember(line) {
    if (this.net) return;
    const [verb] = line.split(/\s/), wait = /^shot\b.*\swait=(\S+)/.exec(line)?.[1];
    if (/^(scene|load)$/.test(verb)) return;
    if (begins(line)) this.past = [];
    if (wait) this.past.push(`run ${wait}`); else if (!LOOKS.has(verb)) this.past.push(line);
  }
  async kinds(list) {
    const all = [];
    for (const l of list) if (l.startsWith('compare')) { const { Compare } = await import('./compare.mjs'); all.push(...await (this.pair ??= new Compare(this)).kinds(l)); } else all.push(kindOf(l));
    return all;
  }
  async all(given) {
    this.failed = false;
    if (this.lost.was) this.say(this.lost.notice);
    if (this.cutAt) this.say(`note: your last call ended from outside; "${this.cutAt}" and what came after it did not run`);
    this.cutAt = null;
    this.tray = [];
    this.found.clear();
    let steps;
    try { steps = unroll(given); } catch (e) { this.say(`FAILED  ${e.message}`); return false; }
    const list = steps.map((s) => s.line);
    if (list[0]?.startsWith('compare') || !this.sides.some((s) => s.born && s.server?.news().length)) this.tellVersion();
    const long = this.forecast.warn(await this.kinds(list), this.sides.length);
    if (long) this.say(`       ${long}`);
    await this.sides[0].page.bringToFront();
    for (const [i, l] of list.entries()) {
      if (l === 'close') { this.done = true; break; }
      if (this.left?.()) { this.cutAt = l; return false; }
      this.name = steps[i].name;
      this.sheeted = list.slice(i + 1).some((x) => /^sheet\b/.test(x));
      if (steps[i].first) this.tray = [];
      if (this.pair && !l.startsWith('compare')) { await this.pair.close(); this.pair = null; }
      const fail = (what, e) => {
        const where = /^(Type|Reference|Range|Syntax)Error/.test(e.name ?? '') || /^(Type|Reference|Range)Error/.test(e.message ?? '') ? placeIn(e.stack, this.sides[0].watch.where) : '', left = list.slice(i + 1).filter((x) => x !== 'close');
        this.failed = true;
        this.say(`FAILED  ${what}  ->  ${String(e.message ?? e).split('\n')[0].slice(0, 600)}${where}${left.length ? `   (left out: ${left.map((x) => x.slice(0, 40)).join(' | ')})` : ''}`);
        if (/Target closed|Session closed|detached/.test(String(e))) this.broken = true;
      };
      if (this.lost.bars(l)) { fail(l, new Error('your scene is gone, and this order needs one: "load last", map, page or scene before it')); break; }
      try { await this.fresh(l); } catch (e) { fail('the new code does not run', e); break; }
      const t = Date.now();
      try {
        const r = await this.order(l), text = r === undefined ? 'ok' : typeof r === 'string' ? r : JSON.stringify(r);
        this.remember(l);
        this.lost.begun(l);
        if (!l.startsWith('compare')) this.forecast.learn(kindOf(l), (Date.now() - t) / 1000 / this.sides.length);
        if (!this.quiet || TELLS.test(l)) this.say(`${since(t)}  ${l}  ->  ${text}`);
      } catch (e) { fail(l, e); if (list.includes('close')) this.done = true; break; }
    }
    return !this.failed;
  }
  /** An empty page in front, so that the others draw nothing while nobody asks. */
  async rest() { if (this.browser?.connected) { this.blank ??= await this.browser.newPage(); await this.blank.bringToFront(); } }
  /** From now on somebody who waits may take the place. */
  free() { if (this.browser) this.place?.idle(); }
  async close() {
    await this.net?.close();
    await this.pair?.close();
    if (this.own) { await this.launch?.catch(() => {}); await this.quit(); } else for (const s of this.whole) await s.page?.close().catch(() => {});
    for (const s of this.whole) await s.server?.close();
    if (this.dir) rmSync(this.dir, { recursive: true, force: true });
    this.dir = null;
    if (this.own) { if (this.home) rmSync(this.home, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); this.place?.(); }
  }
}
