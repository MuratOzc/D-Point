// node tools/shot.mjs "/lab.html?bench=vehicle&id=tiger1" out.png [--wait 1500] [--size 1600x900] [--eval "js; may be async"] [--frames 3 --gap 300] [--each "js run before every frame, i counts from 0; then --gap passes"] [--port 5173]
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { slot } from './slots.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args.splice(i, 2)[1]; };
const wait = Number(opt('wait', 1200)), [w, h] = opt('size', '1600x900').split('x').map(Number), js = opt('eval', null), each = opt('each', null);
const frames = Number(opt('frames', 1)), gap = Number(opt('gap', 300)), port = Number(opt('port', 5173));
const [path = '/', out = 'shot.png'] = args;
const base = `http://localhost:${port}`;
const up = () => fetch(base).then(() => true, () => false);
let vite = null;
if (!(await up())) {
  vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(port), '--strictPort'], { stdio: 'ignore', windowsHide: true });
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 250));
}
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
await slot('browser', 2);
const browser = await puppeteer.launch({ executablePath: exe, headless: true, protocolTimeout: 240000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--force_high_performance_gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
await page.setViewport({ width: w, height: h });
let errors = 0, unload;
const broken = new Promise((r) => { unload = r; });
page.on('pageerror', (e) => { errors++; if (e.name === 'SyntaxError' || /^SyntaxError/.test(e.stack ?? '')) unload('broken'); console.log('PAGE ERROR', e.stack ?? e.message); });
page.on('response', (r) => { if (r.status() >= 500) { console.log(r.status(), r.url()); unload('broken'); } });
page.on('console', (m) => { if (['error', 'warn', 'warning'].includes(m.type()) || m.text().startsWith('[lab]')) console.log(m.type(), m.text().slice(0, 1500)); });
await page.goto(base + path, { waitUntil: 'load', timeout: 60000 });
if (await Promise.race([broken, page.waitForFunction('window.ready === true', { timeout: 120000 }).catch(() => console.log('window.ready never set'))]) === 'broken') { console.log('the page does not load'); await browser.close(); vite?.kill(); process.exit(1); }
if (js) console.log('eval:', JSON.stringify(await page.evaluate(`(async()=>{${js}})()`)));
await new Promise((r) => setTimeout(r, wait));
for (let i = 0; i < frames; i++) {
  if (each) { await page.evaluate(`(async()=>{const i=${i};${each}})()`); await new Promise((r) => setTimeout(r, gap)); }
  const file = frames > 1 ? out.replace(/(\.\w+)$/, `-${i}$1`) : out;
  await page.screenshot({ path: file });
  console.log(file);
  if (!each && i < frames - 1) await new Promise((r) => setTimeout(r, gap));
}
await browser.close();
vite?.kill();
process.exit(errors ? 1 : 0);
