// node tools/e2e-menus.mjs [--out dir] [--port 5317] : two people, one lobby, from the menu into battle and out again. About a minute.
import { fork, spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { slot } from './slots.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const ROOT = fileURLToPath(new URL('..', import.meta.url)), OUT = resolve(opt('out', join(tmpdir(), 'dpoint-menus'))), WEB = Number(opt('port', 5317)), GAME = WEB + 20, base = `http://127.0.0.1:${WEB}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : `  [${detail}]`}`); };
const until = async (what, f, ms = 30_000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(80)) { const v = await f(); if (v) return v; } throw new Error(`timed out waiting for ${what}`); };
const answers = (url) => fetch(url).then((r) => r.ok, () => false);

const env = { ...process.env, PORT: String(GAME), HOST: '127.0.0.1', HULLDOWN_TEST: '1', STILL: '1' };
const server = fork(join(ROOT, 'server/index.ts'), [], { cwd: ROOT, env, stdio: ['ignore', 'ignore', 'inherit', 'ipc'] }), vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(WEB), '--strictPort'], { cwd: ROOT, env, stdio: 'ignore', windowsHide: true });
process.once('exit', () => { server.kill('SIGKILL'); vite.kill('SIGKILL'); });
await until('the servers', async () => await answers(base) && await answers(`http://127.0.0.1:${GAME}/healthz`));
await slot('browser', 2);
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const browser = await puppeteer.launch({ executablePath: exe, headless: true, protocolTimeout: 120_000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--force_high_performance_gpu', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });

class Person {
  async open(path, width, height) {
    const p = this.page = await (await browser.createBrowserContext()).newPage();
    await p.setViewport({ width, height });
    p.on('pageerror', (e) => check('no page errors', false, e.stack ?? e.message));
    await p.evaluateOnNewDocument(() => localStorage.getItem('hulldown.v1') ?? localStorage.setItem('hulldown.v1', JSON.stringify({ settings: { quality: 'medium' } })));
    await p.goto(base + path, { waitUntil: 'load', timeout: 90_000 });
    await p.waitForFunction('window.ready === true');
    return this;
  }
  ev(f, ...a) { return this.page.evaluate(f, ...a); }
  shot(name) { return this.page.screenshot({ path: join(OUT, `${name}.png`) }); }
  text(sel) { return this.ev((s) => document.querySelector(s)?.innerText.replace(/\s+/g, ' ').trim() ?? '', sel); }
  async click(sel, text = '') {
    const h = await until(`${sel} "${text}"`, async () => (await this.page.evaluateHandle((s, t) => [...document.querySelectorAll(s)].find((e) => !e.disabled && e.textContent.includes(t)) ?? null, sel, text)).asElement());
    await h.evaluate((e) => e.scrollIntoView({ block: 'nearest' }));
    await h.click();
  }
  async type(sel, text) { const f = await this.page.waitForSelector(sel); await f.click({ count: 3 }); await f.type(text); }
  deploy() { return this.page.waitForSelector('html:not([data-rehearsal]) main.deploy', { timeout: 30_000 }); }
}

const step = async (name, f) => { if (failed) return; const t = Date.now(); try { await f(); console.log(`-- ${name}, ${((Date.now() - t) / 1000).toFixed(1)} s`); } catch (e) { check(name, false, e.message); for (const [i, p] of [a, b].entries()) await p.page?.screenshot({ path: join(OUT, `fail-${name.replace(/\W+/g, '-')}-${i}.png`) }).catch(() => {}); } };
const a = new Person(), b = new Person();
let invite = '';

await step('the list comes first', async () => {
  await a.open('/', 1920, 1080);
  await a.type('.callsign input', 'Ashdown');
  await a.click('.menu nav button', 'Play online');
  await a.page.waitForSelector('.lobby-list li');
  check('only the list and one button', await a.ev(() => document.querySelectorAll('.lobbies input, .lobbies form').length === 0 && document.querySelectorAll('.lobbies .btn').length === 1));
  await a.shot('1-list');
});
await step('create a private lobby', async () => {
  await a.click('.lobbies .btn', 'Create lobby');
  await a.type('.setup .field input', 'Night shift');
  await a.click('.maps button', 'Hvitdal');
  await a.click('.more-line', '');
  await a.click('.toggle', 'Private');
  await a.click('.toggle', 'ountr');
  await a.shot('2-create');
  await a.click('.setup button[type=submit]', 'Open the lobby');
  await a.deploy();
  const lobby = await a.ev(async () => (await import('/src/play/store.ts')).store.get().lobby);
  invite = lobby?.invite ?? '';
  check('the host sits in a private lobby with a link', lobby?.host && lobby.private && /\/\?join=/.test(invite), JSON.stringify(lobby));
  // Replaced so that a test never writes to the clipboard of whoever uses this PC.
  await a.ev(() => { document.execCommand = () => { window.copied = document.activeElement.value; return true; }; });
  await a.click('.my-side');
  await a.click('.invite', 'Copy');
  check('the copy button takes the whole link', await a.ev(() => window.copied) === invite && await a.text('.invite') === 'Link copied');
  await a.shot('2-sides');
  await a.click('.done');
});
await step('a friend follows the link', async () => {
  await b.open(new URL(invite).search ? `/${new URL(invite).search}` : '/', 1366, 768);
  await b.type('.invited input', 'Birch');
  await b.shot('3-invited');
  await b.click('.invited button', 'Join the battle');
  await b.deploy();
  await sleep(900);
  await b.shot('3-deploy');
  await until('both listed', () => a.ev(() => [...window.game.session.world.players.values()].filter((x) => !x.bot).length === 2));
  check('both fight in the same lobby', (await b.ev(async () => (await import('/src/play/store.ts')).store.get().lobby.name)) === 'Night shift');
});
await step('dress, load and deploy by keyboard', async () => {
  const key = (k) => a.page.keyboard.press(k);
  await a.click('.car', 'Tiger I');
  await key('Digit3');
  await a.page.waitForSelector('.mixer li');
  await a.click('.presets button', 'Full');
  check('full means full', /^92 of 92/.test(await a.text('.hold p')), await a.text('.hold p'));
  await a.click('.presets button', 'Light');
  await a.type('.mixer li:nth-child(2) .count', '999');
  await key('Tab');
  await sleep(200);
  const mix = await a.ev(async () => (await import('/src/play/store.ts')).store.get().loads.tiger1.mix), limits = await a.ev(() => [...document.querySelectorAll('.mixer .count')].map((e) => Number(e.value)));
  check('a typed number stops at the limit', mix[1] < 999 && mix.reduce((x, y) => x + y) <= 92 && mix.join() === limits.join(), mix.join());
  await sleep(700);
  await a.shot('4-load');
  await a.ev(() => document.activeElement?.blur());
  await key('Enter');
  await until('the tank', () => a.ev(() => window.game.session.world.players.get(window.game.session.localPlayerId).vehicleId != null));
  const aboard = await a.ev(() => { const s = window.game.session; return s.world.vehicles.get(s.world.players.get(s.localPlayerId).vehicleId).weapons[0].ammo; });
  check('nothing lies over the battle', await a.ev(() => { const r = document.querySelector('#root'); return !r.children.length && getComputedStyle(r).backgroundImage === 'none' && getComputedStyle(r).backgroundColor === 'rgba(0, 0, 0, 0)'; }));
  await a.shot('5-battle');
  check('the tank carries that mix', Math.abs(aboard.reduce((x, y) => x + y) - mix.reduce((x, y) => x + y)) <= 1 && aboard[2] === mix[2], `${aboard} of ${mix}`);
});
await step('the host removes the friend', async () => {
  await sleep(600);
  await a.ev(() => { if (document.pointerLockElement) document.exitPointerLock(); });
  await until('the menu', async () => { if (await a.ev(() => !!document.querySelector('.esc-nav'))) return true; await a.page.keyboard.press('Escape'); await sleep(300); return false; });
  await a.click('.esc-nav button', 'Lobby');
  await a.page.waitForSelector('.seating');
  await a.shot('5-lobby');
  await a.click('.seating li button', 'Remove');
  await a.shot('5-sure');
  await a.click('.seating li button', 'Really remove?');
  await until('the friend outside', () => b.ev(() => !!document.querySelector('.lobbies')), 10_000);
  check('the friend reads why', /remov/i.test(await b.text('.toast p')), await b.text('.toast p'));
  await b.shot('6-removed');
  await b.page.goto(`${base}/?join=AAAAAAAAAAAA`, { waitUntil: 'load' });
  await until('a refusal', () => b.text('.toast p'), 15_000);
  check('an old link says why it does not work', await b.ev(() => !!document.querySelector('.lobbies')), await b.text('.toast p'));
  await b.shot('7-old-link');
});
await browser.close();
if (server.exitCode === null) { const gone = new Promise((r) => server.once('exit', r)); server.send('stop'); await Promise.race([gone, sleep(3000)]); }
console.log(failed ? `${failed} failed` : 'all passed', OUT);
process.exit(failed ? 1 : 0);
