// One player at a real browser, led step by step: node tools/e2e-play.mjs <dir> [--port 5352] [--size 1600x900] [--online] [--idle 300]
// Runs every <dir>/in/<name>.js as an async function body with { page, player, browser, ev, key, hold, click, shot, sleep, until, state } and writes <dir>/out/<name>.txt. While the player is at the PC (file `player` of slots.mjs) it draws 12 pictures a second and none between scripts, so frame times then mean nothing. Ends after `idle` seconds without work, or by <dir>/in/stop.js.
import { fork, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { constants, setPriority, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { slot } from './slots.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args.splice(i, 2)[1]; };
const WEB = Number(opt('port', 5352)), GAME = WEB + 20, [w, h] = opt('size', '1600x900').split('x').map(Number), idle = Number(opt('idle', 300)) * 1000;
const online = args.includes('--online'), DIR = resolve(args.find((a) => !a.startsWith('--')) ?? '.'), ROOT = fileURLToPath(new URL('..', import.meta.url)), base = `http://localhost:${WEB}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), answers = (url) => fetch(url).then((r) => r.ok, () => false);
const calm = existsSync(join(tmpdir(), 'dpoint-slots', 'player'));
setPriority(constants.priority.PRIORITY_BELOW_NORMAL);
for (const d of ['in', 'out', 'pix']) mkdirSync(join(DIR, d), { recursive: true });
for (const f of readdirSync(join(DIR, 'in'))) rmSync(join(DIR, 'in', f));

const env = { ...process.env, PORT: String(GAME), HOST: '127.0.0.1', HULLDOWN_TEST: '1', STILL: '1' }, kids = [];
kids.push(spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(WEB), '--strictPort'], { cwd: ROOT, env, stdio: 'ignore', windowsHide: true }));
if (online) kids.push(fork(join(ROOT, 'server/index.ts'), [], { cwd: ROOT, env, stdio: ['ignore', 'ignore', 'inherit', 'ipc'] }));
process.once('exit', () => kids.forEach((k) => k.kill('SIGKILL')));
while (!(await answers(base)) || (online && !(await answers(`http://127.0.0.1:${GAME}/healthz`)))) await sleep(200);
await slot('browser', 2);
const browser = await puppeteer.launch({ executablePath: ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].find(existsSync), headless: true, protocolTimeout: 240_000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--force_high_performance_gpu', '--autoplay-policy=no-user-gesture-required', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
let log = [];
const listen = (p) => {
  p.on('pageerror', (e) => log.push(`PAGE ERROR ${e.stack ?? e.message}`));
  p.on('console', (m) => { if (['error', 'warn', 'warning'].includes(m.type())) log.push(`${m.type()} ${m.text().slice(0, 500)} ${m.location().url ?? ''}`); });
  p.on('response', (r) => { if (r.status() >= 400) log.push(`${r.status()} ${r.url()}`); });
};
const slow = () => {
  const raf = window.requestAnimationFrame.bind(window), held = new Map(), state = window.calm = { ms: 1000 / 12, run: true };
  let id = 0, last = 0;
  window.requestAnimationFrame = (f) => {
    const n = ++id, wait = () => { held.set(n, setTimeout(() => (state.run ? raf((t) => { if (held.delete(n)) { last = Math.max(last, t); f(t); } }) : wait()), Math.max(0, state.run ? last + state.ms - performance.now() : 100))); };
    wait();
    return n;
  };
  window.cancelAnimationFrame = (n) => { clearTimeout(held.get(n)); held.delete(n); };
};
const pages = [];
const player = async () => {
  const p = await (pages.length ? await browser.createBrowserContext() : browser).newPage();
  pages.push(p);
  await p.setViewport({ width: w, height: h });
  listen(p);
  if (calm) await p.evaluateOnNewDocument(slow);
  return p;
};
const page = await player();
const draw = (on) => (calm ? Promise.all(pages.map((p) => (p.isClosed() ? 0 : p.evaluate((on) => { window.calm.run = on; }, on).catch(() => {})))) : undefined);
const T = {
  page, player, browser, base, sleep, listen, log: (...a) => log.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')),
  ev: (f, ...a) => page.evaluate(f, ...a),
  key: (...k) => (async () => { for (const x of k) { await page.keyboard.press(x); await sleep(60); } })(),
  hold: async (keys, ms) => { for (const k of keys) await page.keyboard.down(k); await sleep(ms); for (const k of keys) await page.keyboard.up(k); },
  shot: async (name) => { const path = join(DIR, 'pix', `${name}.jpg`); await page.screenshot({ path, type: 'jpeg', quality: 86 }); log.push(path); },
  until: async (what, f, ms = 60_000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) { const v = await (typeof f === 'string' ? page.evaluate(f) : f()); if (v) return v; } throw new Error(`timed out waiting for ${what}`); },
  click: async (sel, text = '') => {
    const e = await T.until(`${sel} "${text}"`, async () => (await page.evaluateHandle((s, t) => [...document.querySelectorAll(s)].find((x) => !x.disabled && x.textContent.includes(t)) ?? null, sel, text)).asElement(), 10_000);
    await e.evaluate((x) => x.scrollIntoView({ block: 'nearest' }));
    await e.click();
  },
  state: () => page.evaluate(() => {
    const g = window.game, s = g?.session, v = g?.vehicle, me = s?.world.players.get(s.localPlayerId), r = (x) => Math.round(x * 10) / 10;
    return { screen: document.querySelector('.s-pause, .s-settings') ? 'esc' : document.querySelector('main')?.className ?? 'battle', view: g?.station.view, mouse: g?.input.grip.state, ...(s && { t: r(s.world.time), phase: s.world.phase, map: s.map.id, tickets: s.world.tickets, zones: s.world.zones.map((z) => z.owner ?? '-').join(), kind: s.world.weather.kind, hour: r(s.world.weather.hour), sp: Math.round(me.sp), score: Math.round(me.score), kills: me.kills, team: me.team }), ...(v && { veh: v.defId, pos: v.pos.toArray().map(r), kmh: Math.round(v.vel.length() * 3.6), fire: v.fire, ammo: v.weapons.map((x) => x.ammo.join('/')).join(' | ') }) };
  }),
};
await page.goto(base, { waitUntil: 'load', timeout: 90_000 });
await page.waitForFunction('window.ready === true', { timeout: 120_000 }).catch(() => log.push('window.ready never set'));
writeFileSync(join(DIR, 'out', '_ready.txt'), `${log.join('\n')}\nready pid ${process.pid}\n`);
log = [];
await draw(false);
const Fn = Object.getPrototypeOf(async () => {}).constructor;
for (let last = Date.now(); Date.now() - last < idle; await sleep(80)) {
  const next = readdirSync(join(DIR, 'in')).filter((f) => f.endsWith('.js')).sort()[0];
  if (!next) continue;
  if (next === 'stop.js') break;
  const name = next.slice(0, -3), t = Date.now();
  let out;
  await draw(true);
  try { out = await new Fn(...Object.keys(T), readFileSync(join(DIR, 'in', next), 'utf8'))(...Object.values(T)); } catch (e) { out = `FAILED ${e.stack}`; await T.shot(`fail-${name}`).catch(() => {}); }
  await draw(false);
  rmSync(join(DIR, 'in', next));
  writeFileSync(join(DIR, 'out', `${name}.tmp`), `${log.join('\n')}${log.length ? '\n' : ''}${typeof out === 'string' ? out : JSON.stringify(out)}\n(${((Date.now() - t) / 1000).toFixed(1)} s)\n`);
  renameSync(join(DIR, 'out', `${name}.tmp`), join(DIR, 'out', `${name}.txt`));
  log = [];
  last = Date.now();
}
await browser.close();
process.exit(0);
