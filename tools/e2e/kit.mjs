import { fork, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer as createHttps } from 'node:https';
import { request } from 'node:http';
import { connect, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { slot } from '../slots.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args.splice(i, 2)[1]; };
const PORT = Number(opt('port', 8790)), PING = Number(opt('ping', 0)), JITTER = Number(opt('jitter', 0)), OUT = resolve(opt('out', join(tmpdir(), 'hulldown-e2e'))), QUALITY = opt('quality', 'medium'), DIST = opt('dist', '');
const HEADED = args.includes('--headed'), ROOT = fileURLToPath(new URL('../..', import.meta.url));
const GAME = PORT + 1, TLS = PORT + 2, WEB = DIST ? GAME : PORT + 3, PUBLIC_HOST = 'hulldown-demo.example.com';
const DESK = 'html:not([data-rehearsal]) :is(.s-teams, .s-vehicle, .s-where)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });
await slot('e2e', 1);

let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : `  [${detail}]`}`); return !!ok; };
const note = (name, detail) => console.log(`     ${name}  [${detail}]`);
const poll = async (what, f, ms = 30_000, gap = 100) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await f();
    if (v) return v;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await sleep(gap);
  }
};

async function startServer(bots = '') {
  const kid = fork(join(ROOT, 'tools/e2e/server.mjs'), [], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', HULLDOWN_TEST: '1', DIST: DIST && resolve(DIST), BOTS: bots }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  process.once('exit', () => kid.kill('SIGKILL'));
  kid.stdout.on('data', () => {});
  kid.stderr.on('data', (d) => console.log('[server]', String(d).trim()));
  await poll('the server', () => fetch(`http://127.0.0.1:${PORT}/healthz`).then((r) => r.ok, () => false));
  return { kid, stop: () => new Promise((r) => { if (kid.exitCode !== null) { r(); return; } kid.once('exit', r); kid.send('stop'); }), kill: () => new Promise((r) => { kid.once('exit', r); kid.kill('SIGKILL'); }) };
}
function slowLine() {
  const pipe = (from, to) => {
    const queue = [];
    let due = 0;
    from.on('data', (d) => {
      if (!PING) { to.write(d); return; }
      queue.push(d); due = Math.max(due, performance.now() + PING / 2 + ((Math.random() * 2 - 1) * JITTER) / 2); setTimeout(() => { const x = queue.shift(); if (to.writable) to.write(x); }, due - performance.now());
    });
    from.on('close', () => setTimeout(() => to.destroy(), Math.max(0, due - performance.now()) + 5));
    from.on('error', () => to.destroy());
  };
  const open = new Set();
  let down = 0;
  const s = createServer((a) => {
    if (Date.now() < down) { a.destroy(); return; }
    const b = connect(PORT, '127.0.0.1');
    for (const x of [a, b]) { open.add(x); x.on('close', () => open.delete(x)); }
    a.setNoDelay(true); b.setNoDelay(true); pipe(a, b); pipe(b, a);
  });
  s.listen(GAME, '127.0.0.1');
  s.cut = (ms) => { down = Date.now() + ms; for (const x of open) x.destroy(); };
  return s;
}
function tunnel() {
  const dir = mkdtempSync(join(tmpdir(), 'hulldown-cert-')), key = join(dir, 'k.pem'), cert = join(dir, 'c.pem');
  const made = spawnSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-keyout', key, '-out', cert, '-subj', `/CN=${PUBLIC_HOST}`], { env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
  if (made.status !== 0) { rmSync(dir, { recursive: true, force: true }); return null; }
  const s = createHttps({ key: readFileSync(key), cert: readFileSync(cert) });
  rmSync(dir, { recursive: true, force: true });
  const head = (q) => ({ ...q.headers, 'x-forwarded-for': '203.0.113.9', 'x-forwarded-proto': 'https' });
  s.on('request', (q, r) => { q.pipe(request({ port: PORT, host: '127.0.0.1', path: q.url, method: q.method, headers: head(q) }, (up) => { r.writeHead(up.statusCode, up.headers); up.pipe(r); })); });
  s.on('upgrade', (q, a, first) => {
    const up = request({ port: PORT, host: '127.0.0.1', path: q.url, headers: head(q) });
    up.on('upgrade', (res, b, rest) => {
      a.write(`HTTP/1.1 101 Switching Protocols\r\n${Object.entries(res.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n')}\r\n\r\n`);
      if (rest.length) a.write(rest);
      if (first.length) b.write(first);
      a.pipe(b).pipe(a);
      for (const x of [a, b]) x.on('error', () => { a.destroy(); b.destroy(); });
    });
    up.on('response', () => a.destroy());
    up.end();
  });
  s.listen(TLS, '127.0.0.1');
  return s;
}
let vite = null;
/** Without a finished build the pages come straight from the sources. */
async function openWeb() {
  if (DIST) return;
  vite = spawn(process.execPath, [join(ROOT, 'node_modules/vite/bin/vite.js'), '--port', String(WEB), '--strictPort'], { cwd: ROOT, env: { ...process.env, PORT: String(GAME), STILL: '1' }, stdio: 'ignore', windowsHide: true });
  process.once('exit', () => vite.kill());
  await poll('the pages', () => fetch(`http://127.0.0.1:${WEB}`).then((r) => r.ok, () => false));
}
const order = async (lobby, o) => { const r = await fetch(`http://127.0.0.1:${PORT}/__test/${lobby}`, { method: 'POST', body: JSON.stringify(o) }); if (!r.ok) throw new Error(`test hook answered ${r.status}`); };

function probe() {
  const g = window.game, Q = window.qa = { events: [], frames: [], rec: false, target: null, lift: 1.2, fire: false, aimErr: 9, fired: 0, stuck: 0, notices: [] };
  Q.slow = [];
  let wrapped = null, since = 0, lastPress = 0, lastFrame = 0, drawn = 0, visible = true;
  document.addEventListener('visibilitychange', () => { visible = false; });
  const me = () => { const s = g.session, id = s?.world.players.get(s.localPlayerId)?.vehicleId; return id == null ? null : s.world.vehicles.get(id) ?? null; };
  Q.me = me;
  const brief = (e) => {
    if (e.t === 'hit') return { t: 'hit', shooter: e.report.shooterId, victim: e.report.victimId, outcome: e.report.outcome, plates: e.report.plates.length, parts: e.report.parts.length, by: e.report.shooterName, dist: e.report.distM };
    if (e.t === 'kill') return { t: 'kill', killer: e.killerId, victim: e.victimId, by: e.killerName, who: e.victimName, cause: e.cause };
    if (e.t === 'shot') return { t: 'shot', vehicle: e.vehicleId, weapon: e.weapon, mm: e.shell.caliberMm };
    if (e.t === 'chat') return { t: 'chat', text: e.text, by: e.by, team: e.teamOnly };
    if (e.t === 'notice') return { t: 'notice', text: e.text, tone: e.tone };
    if (e.t === 'phase' || e.t === 'ping' || e.t === 'radio' || e.t === 'spawn' || e.t === 'reloaded') return { ...e };
    return null;
  };
  const loop = (now) => {
    requestAnimationFrame(loop);
    const s = g.session, gap = now - lastFrame;
    lastFrame = now;
    if (!s) return;
    if (gap > 80 && visible && Q.me()?.alive) Q.slow.push({ at: Math.round(now), ms: Math.round(gap), on: `${document.querySelector('main')?.className || 'battle'} ${g.station.view}, ${Math.round((now - since) / 1000)} s in`, after: Q.events.filter((e) => now - e.at < gap + 400 && e.t !== 'reloaded').map((e) => (e.t === 'hit' ? `hit ${e.outcome}` : e.t)).join(' ') });
    visible = !document.hidden;
    if (wrapped !== s) {
      wrapped = s;
      since = now;
      const drain = s.drainEvents.bind(s);
      s.drainEvents = () => { const l = drain(); for (const e of l) { const b = brief(e); if (b?.t === 'shot' && b.vehicle === me()?.id) Q.fired++; if (b) Q.events.push({ at: performance.now(), ...b }); } return l; };
    }
    const v = me(), screen = document.querySelector('html:not([data-rehearsal]) :is(.s-teams, .s-vehicle, .s-where)') ? 'deploy' : document.querySelector('.s-end') ? 'results' : document.querySelector('.s-pause') ? 'esc' : 'battle';
    Q.stuck = v?.alive && screen === 'deploy' ? Q.stuck + 1 : 0;
    Q.stuckMax = Math.max(Q.stuckMax ?? 0, Q.stuck);
    if (Q.rec && g.picture.last !== drawn) {
      drawn = g.picture.last;
      const f = { now: drawn, t: s.world.time, r: s.clock?.render, me: v && v.alive ? { id: v.id, p: v.pos.toArray(), v: v.vel.toArray(), q: v.quat.toArray() } : null, cam: g.camera.position.toArray(), o: [] };
      for (const x of s.world.vehicles.values()) if (x !== v && x.alive) f.o.push({ id: x.id, p: x.pos.toArray(), v: x.vel.toArray(), q: x.quat.toArray() });
      Q.frames.push(f);
      if (Q.frames.length > 4000) Q.frames.shift();
    }
    const t = Q.target == null ? null : s.world.vehicles.get(Q.target);
    if (t && v?.alive) {
      const c = g.camera.position, L = g.station.lookDir, sight = g.station.view === 'sight';
      const d = t.pos.clone(); d.y += Q.lift; d.sub(c);
      const want = Math.atan2(d.x, d.z), tilt = Math.atan2(d.y, Math.hypot(d.x, d.z));
      const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), dy = wrap(want - Math.atan2(L.x, L.z)), dp = tilt - Math.asin(L.y);
      const k = 0.0021 * (sight ? 1 / g.hudFrame.zoom : 1);
      g.input.dx -= Math.max(-900, Math.min(900, dy / k));
      g.input.dy -= Math.max(-900, Math.min(900, dp / k));
      const h = g.hudFrame, b = h?.bore, a = h?.aim;
      Q.aimErr = b && a ? Math.hypot(b.x - a.x, b.y - a.y) : 99;
      Q.on = h?.hovered?.id === t.id;
      const ready = Q.fire && t.alive && Q.on && Q.aimErr < 4 && Math.hypot(dy, dp) < 0.004;
      if (ready && now - lastPress > 300) { g.input.held.add('Mouse0'); lastPress = now; } else if (now - lastPress > 90) g.input.held.delete('Mouse0');
    }
  };
  requestAnimationFrame(loop);
}

let chrome = null;
async function launch(extra = []) {
  const free = await slot('browser', 2);
  const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
  const b = await puppeteer.launch({
    executablePath: exe, headless: !HEADED, protocolTimeout: 240_000,
    args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--force_high_performance_gpu', '--autoplay-policy=no-user-gesture-required', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', ...extra],
  });
  b.once('disconnected', free);
  return b;
}
const closeBrowser = async () => { const c = await chrome; chrome = null; await c?.close().catch(() => {}); };

class Player {
  constructor(name) { this.name = name; this.errors = []; this.bytes = 0; this.requests = []; }
  async open(base = `http://127.0.0.1:${WEB}`, extra = null, phone = false) {
    this.phone = phone;
    this.own = extra && await launch(extra);
    this.context = await (this.own ?? await (chrome ??= launch())).createBrowserContext();
    await this.tab(base);
    return this;
  }
  async tab(base) {
    this.base = base;
    const p = this.page = await this.context.newPage();
    await p.setViewport(this.phone ? { width: 915, height: 412, deviceScaleFactor: 2, isMobile: true, hasTouch: true, isLandscape: true } : this.view ?? { width: 1280, height: 720 });
    p.on('pageerror', (e) => { this.errors.push(e.stack ?? e.message); console.log(`[${this.name}] PAGE ERROR`, e.stack ?? e.message); });
    p.on('console', (m) => { if (m.type() === 'error') { const text = `${m.text()} ${m.location().url ?? ''}`; if (/WebSocket connection|ERR_CONNECTION|ERR_EMPTY_RESPONSE/.test(text)) return; this.errors.push(text); console.log(`[${this.name}] console`, text.slice(0, 600)); } });
    const cdp = await p.createCDPSession(), size = new Map();
    await cdp.send('Network.enable');
    cdp.on('Network.responseReceived', (e) => size.set(e.requestId, { url: e.response.url, enc: e.response.headers['content-encoding'] ?? e.response.headers['Content-Encoding'] ?? '', type: e.type }));
    cdp.on('Network.loadingFinished', (e) => { const r = size.get(e.requestId); if (!r) return; this.bytes += e.encodedDataLength; this.requests.push({ ...r, bytes: e.encodedDataLength }); });
    await p.evaluateOnNewDocument((q) => { if (!localStorage.getItem('hulldown.v1')) localStorage.setItem('hulldown.v1', JSON.stringify({ settings: { quality: q, showFps: true } })); }, QUALITY);
    const t0 = performance.now();
    await p.goto(base, { waitUntil: 'load', timeout: 60_000 });
    await p.waitForFunction('window.ready === true', { timeout: 60_000 });
    this.menuMs = performance.now() - t0;
    await p.evaluate(probe);
    return this;
  }
  eval(f, ...a) { return this.page.evaluate(f, ...a); }
  async shot(file) { const f = join(OUT, `${PING ? 'lag-' : ''}${file}.png`); await this.page.screenshot({ path: f }); return f; }
  async click(sel, text = '') {
    const h = await poll(`${sel} "${text}" for ${this.name}`, async () => {
      const x = await this.page.evaluateHandle((s, t) => [...document.querySelectorAll(s)].find((e) => !e.disabled && !('off' in e.dataset) && e.textContent.trim().startsWith(t)) ?? null, sel, text);
      return x.asElement();
    });
    await h.evaluate((e) => e.scrollIntoView({ block: 'nearest' }));
    if (this.phone) await h.tap(); else await h.click();
  }
  async pick(k) {
    await sleep(350);
    return this.click(`[data-k="${k}"]`);
  }
  async board(text = '') {
    await sleep(350);
    return this.click('.scr:last-of-type [data-board]', text);
  }
  text(sel) { return this.eval((s) => document.querySelector(s)?.innerText.replace(/\s+/g, ' ').trim() ?? '', sel); }
  async goOnline() {
    await this.page.waitForSelector('.s-main, .s-online');
    if (await this.eval(() => !!document.querySelector('.s-main'))) await this.pick('online');
    await poll('the list or the question for a name', () => this.eval(() => !!document.querySelector('.name.edit input, .tile')), 15_000);
    if (await this.page.$('.name.edit input')) { await this.page.keyboard.type(this.name); await this.page.keyboard.press('Enter'); }
    await this.page.waitForSelector('.tile', { timeout: 15_000 });
  }
  tiles() { return this.eval(() => [...document.querySelectorAll('.tile')].map((t) => ({ id: t.dataset.k, text: t.innerText.replace(/\s+/g, ' ').trim() }))); }
  /** Into a battle by its number, on a side or before the choice of one. */
  async enter(id, side) {
    const t0 = performance.now();
    await this.eval((i, s) => window.game.joinLobby(i, s), id, side);
    await this.inDeploy();
    this.joinMs = performance.now() - t0;
  }
  inDeploy(ms = 90_000) { return this.page.waitForSelector(DESK, { timeout: ms }); }
  state() {
    return this.eval(() => {
      const s = window.game.session, w = s?.world, v = window.qa.me();
      return s && {
        me: s.localPlayerId, team: w.players.get(s.localPlayerId)?.team, players: [...w.players.values()].map((p) => ({ ...p })), phase: w.phase, tickets: { ...w.tickets }, time: w.time, clock: w.clock,
        vehicle: v && { id: v.id, def: v.defId, alive: v.alive, pos: v.pos.toArray(), speed: v.vel.length(), weapons: v.weapons.map((x) => ({ ammo: x.ammo.reduce((a, b) => a + b, 0), reload: x.reload, total: x.reloadTotal })) },
        others: [...w.vehicles.values()].filter((x) => x !== v).map((x) => ({ id: x.id, def: x.defId, alive: x.alive, name: x.name, team: x.team, pos: x.pos.toArray() })),
        corrections: s.corrections, rtt: s.rtt, delay: s.clock?.delay, view: window.game.station.view, reconnecting: s.reconnecting, match: s.match, stuck: window.qa.stuckMax ?? 0,
      };
    });
  }
  async side(i) {
    await this.page.waitForSelector('.s-teams');
    await this.pick(`join${i}`);
    await this.page.waitForSelector('.s-vehicle', { timeout: 10_000 });
  }
  async deploy(vehicle, start = 2) {
    if (await this.page.$('.s-teams')) await this.side(await this.eval(() => { const s = window.game.session, mine = s.world.players.get(s.localPlayerId).team === 'red' ? 1 : 0; return document.querySelector(`[data-k="join${mine}"]:not([data-off])`) ? mine : 1 - mine; }));
    if (await this.eval((v) => !document.querySelector(`[data-k="v-${v}"].on`), vehicle)) await this.pick(`v-${vehicle}`);
    await this.board('Select');
    await this.page.waitForSelector('.s-where');
    if (await this.page.$(`[data-k="s${start - 1}"]:not(.on)`)) await this.pick(`s${start - 1}`);
    await this.board('Deploy');
    await this.page.waitForFunction((d) => window.qa.me()?.alive && !document.querySelector(d), { timeout: 15_000 }, DESK);
  }
  async backToVehicles() {
    await this.page.waitForSelector('.s-vehicle, .s-watch', { timeout: 40_000 });
    if (await this.page.$('.s-watch')) await this.board('Choose vehicle');
    await this.page.waitForSelector('.s-vehicle');
  }
  async menu() {
    await this.page.bringToFront();
    if (await this.eval(() => { const held = !!document.pointerLockElement; if (held) document.exitPointerLock(); return !held; })) for (let i = 0; i < 3 && !(await this.page.$('.s-pause')); i++) { await this.page.keyboard.press('Escape'); await sleep(450); }
    await this.page.waitForSelector('.s-pause');
  }
  async leave() {
    await this.menu();
    await this.pick('leave');
    await this.pick('yes');
    await this.page.waitForSelector('.s-main, .s-online');
  }
  hold(...keys) { return this.eval((k) => { const h = window.game.input.held; h.clear(); for (const x of k) h.add(x); }, keys); }
  events(t) { return this.eval((k) => window.qa.events.filter((e) => !k || e.t === k), t); }
  clear() { return this.eval(() => { window.qa.events.length = 0; }); }
  async record(ms) {
    await this.eval(() => { window.qa.frames = []; window.qa.rec = true; });
    await sleep(ms);
    return this.eval(() => { window.qa.rec = false; return window.qa.frames; });
  }
  async close() { await this.context?.close().catch(() => {}); await this.own?.close().catch(() => {}); }
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };
function motion(frames, pick, clock) {
  const err = [], step = [], stood = frames.map((f, i) => (i ? f.now - frames[i - 1].now : 0)).map((ms) => (ms > 120 ? ms : 0));
  let back = 0;
  for (let i = 1; i < frames.length; i++) {
    const a = pick(frames[i - 1]), b = pick(frames[i]), dt = clock(frames[i]) - clock(frames[i - 1]);
    if (stood[i] || stood[i - 1] || !a || !b || a.id !== b.id || !(dt > 0.001) || dt > 0.2) continue;
    const d = [0, 1, 2].map((k) => b.p[k] - a.p[k]), v = [0, 1, 2].map((k) => (a.v[k] + b.v[k]) / 2), sp = Math.hypot(...v);
    err.push(Math.hypot(...d.map((x, k) => x - v[k] * dt)));
    step.push(Math.hypot(...d));
    if (sp > 2 && d[0] * v[0] + d[1] * v[1] + d[2] * v[2] < -0.002) back++;
  }
  return { n: err.length, p50: pct(err, 0.5), p99: pct(err, 0.99), max: Math.max(0, ...err), step: Math.max(0, ...step), back, stood: stood.filter(Boolean) };
}
const cm = (m) => `${(m * 100).toFixed(1)} cm`;
const told = (m) => `p50 ${cm(m.p50)}, p99 ${cm(m.p99)}, max ${cm(m.max)}, backward ${m.back}, frames ${m.n}${m.stood.length ? `; the page stood still ${m.stood.length} times, ${Math.round(Math.max(...m.stood))} ms at most` : ''}`;

const field = (p, range) => p.eval((R) => {
  const m = window.game.session.map, V = window.game.camera.position.constructor, a = new V(), b = new V(), n = new V(), gone = window.game.session.world.destroyed;
  for (let i = 0; i < 60_000; i++) {
    const x = Math.random() * 2400 - 1200, z = Math.random() * 2400 - 1200, t = Math.random() * 6.283, X = x + Math.sin(t) * R, Z = z + Math.cos(t) * R;
    if (Math.abs(X) > 1500 || Math.abs(Z) > 1500 || m.zones.some((q) => Math.hypot(q.x - x, q.z - z) < q.radius + 60 || Math.hypot(q.x - X, q.z - Z) < q.radius + 60)) continue;
    if (![[x, z], [X, Z]].every(([u, w]) => m.normal(u, w, n).y > 0.994 && m.height(u, w) > m.waterLevel + 1 && !m.queryProps(u, w, 14, []).length)) continue;
    a.set(x, m.height(x, z) + 2.2, z); b.set(X, m.height(X, Z) + 0.7, Z);
    const low = (u, w, from, to) => m.normal(u, w, n).dot(to.clone().sub(from).normalize()) < -0.05;
    if (Math.abs(a.y - b.y) > 4 || low(x, z, a, b) || low(X, Z, b, a) || !m.visible(a, b, gone)) continue;
    const back = a.clone().addScaledVector(b.clone().sub(a).normalize(), -16).setY(a.y + 2.5);
    if (m.height(back.x, back.z) + 1 > back.y || !m.visible(back, b, gone)) continue;
    return { a: [x, z], b: [X, Z], yaw: Math.atan2(X - x, Z - z) };
  }
  return null;
}, range);

export const failures = () => failed;
export { openWeb, DESK, WEB, probe, Player, closeBrowser, startServer, slowLine, tunnel, order, field, motion, told, check, note, poll, sleep, PORT, GAME, TLS, PUBLIC_HOST, PING, JITTER, OUT, dist, pct, cm };
