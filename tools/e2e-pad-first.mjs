// The first press of a controller on every page as Chrome tells of it, and a program that moves the mouse along with the stick: node tools/e2e-pad-first.mjs early|pages|deploy|battle|asked [--port 5340] [--out dir]
// With a finished build already served on the port, all parts but asked play that one.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { BUTTONS, PLAYSTATION, shyPad } from './debug/pretend.mjs';
import { slot } from './slots.mjs';

const args = process.argv.slice(2), part = args.shift(), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const parts = { early, pages, deploy, battle, asked }, port = Number(opt('port', 5340 + Object.keys(parts).indexOf(part))), OUT = opt('out', join(tmpdir(), 'dpoint-pad')), base = `http://localhost:${port}`;
if (!parts[part]) throw new Error(`the parts are ${Object.keys(parts).join(', ')}`);
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), up = () => fetch(base).then(() => true, () => false);
let vite = null, failed = 0, page;
if (!(await up())) {
  vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(port), '--strictPort'], { stdio: 'ignore', windowsHide: true, env: { ...process.env, STILL: '1' } });
  process.once('exit', () => vite.kill());
  for (let i = 0; i < 80 && !(await up()); i++) await sleep(250);
}
const free = await slot('browser', 2);
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 60000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--force_high_performance_gpu'] });
const check = (name, ok, detail) => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail === undefined ? '' : `  ${JSON.stringify(detail)}`}`); };
const ev = (f, ...a) => page.evaluate(f, ...a), frames = () => ev(() => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))); }));
const hold = (b, on) => ev((n, on) => window.hold(n, on), BUTTONS[b], on), press = async (...list) => { for (const b of list) { await hold(b, true); await frames(); await hold(b, false); await frames(); } };
const state = () => ev(() => { const at = document.querySelector('[data-fo]'), g = window.game; return { pad: document.documentElement.dataset.pad ?? null, page: [...document.querySelectorAll('html:not([data-rehearsal]) main.scr')].at(-1)?.className.match(/s-([\w-]+)/)[1] ?? (g?.session ? 'battle' : ''), on: at?.dataset.k ?? null, ring: !!at }; });
const until = async (what, f, ms = 40000) => { const end = Date.now() + ms; for (;;) { const s = await state().catch(() => ({})); if (await f(s)) return s; if (Date.now() > end) throw new Error(`timed out: ${what} ${JSON.stringify(s)}`); await sleep(60); } };
const shot = (name) => page.screenshot({ path: join(OUT, `first-${name}.png`) });

async function open({ index = 0, late = false, slow = 0, wait = true } = {}) {
  await page?.close();
  page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  page.on('pageerror', (e) => { failed++; console.log('PAGE ERROR', e.stack ?? e.message); });
  await page.evaluateOnNewDocument(() => { localStorage.setItem('hulldown.v1', JSON.stringify({ callsign: 'Gunner', settings: { quality: 'low' }, solo: { own: 2, foes: 2, countries: false } })); });
  await page.evaluateOnNewDocument(shyPad, PLAYSTATION, index, late);
  if (slow) {
    await page.setRequestInterception(true);
    page.on('request', (r) => { setTimeout(() => { r.continue().catch(() => {}); }, r.resourceType() === 'script' && /main\.tsx|\/assets\/main-/.test(r.url()) ? slow : 0); });
    await page.emulateCPUThrottling(4);
  }
  page.goto(base).catch(() => {});
  if (wait) await page.waitForFunction('window.ready === true && document.querySelector(".s-main [data-k=online]")', { timeout: 40000 });
}

async function early() {
  for (const late of [false, true]) {
    const chrome = late ? 'a page that does not listen is not told' : 'the only event comes too early';
    await open({ slow: 4000, wait: false, late });
    await page.waitForSelector('.boot');
    check(`${chrome}: the game is not there yet`, await ev(() => !window.game));
    await hold('A', true); await sleep(100); await hold('A', false);
    check('nor after the press', await ev(() => !window.game));
    await page.waitForFunction('document.querySelector(".s-main [data-k=online]")', { timeout: 40000 });
    await sleep(800);
    let presses = 0;
    while (presses < 5 && (await state()).pad !== 'ps') { await press('Down'); presses++; }
    check('the next press works', presses === 1 && (await state()).ring, [presses, await state()]);
  }
  await shot('early');
  await open({ slow: 4000, wait: false });
  await page.waitForSelector('.boot');
  await hold('Down', true);
  await page.waitForFunction('document.querySelector(".s-main [data-k=online]")', { timeout: 40000 });
  await sleep(800);
  check('a button held since the loading page counts', (await state()).pad === 'ps', await state());
}
async function pages() {
  await open();
  await press('Down');
  check('the first press in the menu shows the mark', (await state()).pad === 'ps' && (await state()).ring, await state());
  await shot('menu');
  await open({ index: 2 });
  await ev((n) => { window.hold(n, true); window.hold(n, false); }, BUTTONS.A);
  await frames();
  check('so does a tap shorter than a frame, in the third place', (await state()).pad === 'ps', await state());
  await page.mouse.move(300, 300); await page.mouse.move(420, 420, { steps: 4 });
  check('the mouse takes over', (await state()).pad === null);
  await press('Down');
  check('and the next press takes it back', (await state()).pad === 'ps');
  for (let i = 0; i < 8 && (await state()).on !== 'vehicles'; i++) await press(i < 4 ? 'Down' : 'Up');
  await press('A');
  await until('the hangar', (s) => s.page === 'vehicles');
  await sleep(500);
  await hold('RT', true); await sleep(500); await hold('RT', false); await frames();
  check('the triggers bring the vehicle closer and the controller stays', (await state()).pad === 'ps', await state());
  await press('B');
  await until('the menu', (s) => s.page === 'main');
  await ev(() => { window.gp.connected = false; }); await sleep(100);
  check('pulled out', (await state()).pad === null);
  await ev(() => { window.gp.connected = true; }); await sleep(700);
  await press('Down');
  check('and in again', (await state()).pad === 'ps', await state());
}
const lean = (...axes) => ev((a) => { window.gp.axes = a; }, axes), solo = () => ev(() => { void window.game.startSolo('valley'); });
/** Real mouse movement next to a pushed stick, 5 to 15 pixels a frame. */
async function doubled(where, ms = 1000) {
  const seen = new Set(), end = Date.now() + ms;
  let x = 300, n = 0;
  await page.mouse.move(x, 400);
  while (Date.now() < end || n < 20) { x += 5 + (n % 11); n++; await page.mouse.move(x > 1100 ? x = 300 : x, 400 + (n % 3)); await frames(); seen.add((await state()).pad); }
  await lean(0, 0, 0, 0);
  for (let i = 0; i < 4; i++) await page.mouse.move(x + i * 9, 400);
  await frames();
  seen.add((await state()).pad);
  check(`${where}: the pointer that follows the stick changes nothing`, [...seen].join() === 'ps', [n, [...seen]]);
}
async function handBack(where) {
  await sleep(450);
  await page.mouse.move(500, 300); await page.mouse.move(620, 380, { steps: 5 });
  await frames();
  check(`${where}: a hand on the mouse has it at once`, (await state()).pad === null);
}
async function goIn() {
  await press('A');
  for (const next of ['vehicle', 'where']) { await until(next, (s) => s.page === next); await sleep(400); await press('X'); }
  await until('the battle', () => ev(() => !!window.game.vehicle && !document.querySelector('main')));
}
async function deploy() {
  await open();
  await press('Down');
  await lean(0.8, 0, 0, 0);
  await doubled('menu');
  await handBack('menu');
  await open();
  await solo();
  await until('the loading screen', (s) => s.page === 'loading');
  await press('Down');
  check('the first press while a battle loads', (await state()).pad === 'ps');
  await until('the sides', (s) => s.page === 'teams', 60000);
  await sleep(600);
  check('the mark is there', (await state()).ring, await state());
  await lean(0, 0, 0.7, 0);
  await doubled('deploy');
  await shot('deploy');
  await goIn();
  check('and into the battle', (await state()).pad === 'ps', await state());
}
async function battle() {
  await open();
  await solo();
  await until('the sides', (s) => s.page === 'teams', 60000);
  await sleep(600);
  for (const [at, next] of [['teams', 'vehicle'], ['vehicle', 'where'], ['where', 'battle']]) { await page.click(at === 'teams' ? '[data-k=join0]' : `.s-${at} [data-board]`); await until(next, (s) => s.page === next); await sleep(400); }
  await sleep(500);
  const look = () => ev(() => window.game.station.lookDir.toArray()), turned = (a, b) => (Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180) / Math.PI;
  check('the mouse is held', await ev(() => !!document.pointerLockElement));
  const own = await look();
  await page.mouse.move(400, 300); await page.mouse.move(520, 300, { steps: 6 }); await sleep(200);
  check('and aims', turned(own, await look()) > 1, turned(own, await look()));
  await press('L3');
  check('the first press in a battle', (await state()).pad === 'ps');
  await lean(-0.8, 0, 0, 0); await sleep(400);
  await lean(0, 0, 0, 0); await sleep(600);
  await ev(() => { const { input } = window.game, take = input.consume.bind(input); window.moved = 0; input.consume = () => { const d = take(); window.moved += Math.abs(d.dx) + Math.abs(d.dy); return d; }; });
  await lean(-0.8, 0, 0, 0);
  await doubled('battle');
  check('nor does it aim', (await ev(() => window.moved)) === 0, await ev(() => window.moved));
  await hold('B', true); await page.keyboard.press('Escape'); await frames(); await hold('B', false); await sleep(200);
  check('Escape made from a button does not open the menu', (await state()).page === 'battle', await state());
  await press('Menu');
  await until('the pause menu', (s) => s.page === 'pause');
  await press('B');
  await until('the battle again', (s) => s.page === 'battle');
  await shot('battle');
}
async function asked() {
  const reach = async (word, ways) => { for (let i = 0; i < 24; i++) { if ((await state()).on === word) return true; await press(ways[i % ways.length]); } return false; };
  await open();
  await press('Down');
  await ev(() => window.game.rescue.giveUp());
  await sleep(300);
  check('Reload in the menu', await reach('yes', ['Down', 'Up']), await state());
  await shot('reload-menu');
  await open();
  await solo();
  await until('the loading screen', (s) => s.page === 'loading');
  await press('Down');
  await until('the sides', (s) => s.page === 'teams', 60000);
  await sleep(600);
  await goIn();
  await ev(async () => { (await import('/src/play/slowness.ts')).noteSlow(22); });
  await press('Menu');
  await until('the pause menu', (s) => s.page === 'pause');
  await sleep(300);
  check('the question about the resolution', await reach('slow-yes', ['Down', 'Down', 'Down', 'Down', 'Right', 'Right', 'Up']), await state());
  await shot('slow');
  await press('A'); await sleep(200);
  check('is answered', !(await ev(() => document.querySelector('.slow'))), await state());
  await ev(() => window.game.rescue.giveUp());
  await sleep(300);
  check('Reload in the pause menu', await reach('yes', ['Down', 'Up']), await state());
  await shot('reload-pause');
}

try { await parts[part](); } catch (e) { failed++; console.log(`FAIL ${e.stack}`); await shot('broken').catch(() => {}); }
await browser.close();
free?.();
vite?.kill();
console.log(failed ? `${failed} failed` : 'all well');
process.exit(failed ? 1 : 0);
