// One online battle in the finished build, from the menu to its end: npm run playthrough [-- <folder for the pictures>]
import { existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { slot } from './slots.mjs';

const CAMERA_MS = 3000, DIST = fileURLToPath(new URL('../dist', import.meta.url)), OUT = resolve(process.argv[2] ?? join(tmpdir(), 'dpoint-playthrough'));
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
if (!existsSync(join(DIST, 'index.html'))) { console.log('FAILED there is no finished build, run npm run build first'); process.exit(1); }
mkdirSync(OUT, { recursive: true });
process.env.MAPS_FOLDER = join(DIST, 'maps');
const { startServer } = await import('../server/index.ts');
await slot('browser');

const from = Date.now(), faults = [], sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
let server, browser, page, name = 'opens the game', count = 0;
const until = async (what, f, s = 20) => { for (const end = Date.now() + s * 1000; Date.now() < end; await sleep(100)) { const v = await f(); if (v) return v; } throw new Error(`${what} within ${s} s`); };
const sees = (text, s) => until(`the screen does not say "${text}"`, () => page.evaluate((t) => document.body.innerText.toLowerCase().includes(t.toLowerCase()), text), s);
const find = (text) => page.evaluate((t) => {
  for (const e of document.querySelectorAll('button, [role=button]')) {
    const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    if (!e.disabled && !('off' in e.dataset) && e.innerText.toLowerCase().includes(t.toLowerCase()) && e.contains(document.elementFromPoint(x, y))) return [x, y];
  }
  return null;
}, text);
const press = (text, s) => until(`no button "${text}" could be pressed`, async () => {
  const at = await find(text);
  if (!at) return false;
  await sleep(400);
  if (`${await find(text)}` !== `${at}`) return false;
  await page.mouse.click(...at);
  return true;
}, s);
const mine = () => page.evaluate(() => { const v = window.game.vehicle; return v?.alive ? { id: v.id, pos: v.pos.toArray(), rounds: v.weapons[0].ammo.reduce((a, b) => a + b, 0) } : null; });
const order = (o) => server.manager.post([...server.manager.lobbies.values()].find((l) => l.info.players), { k: 'test', o });
const step = async (what, f) => {
  name = what;
  await f();
  if (faults.length) throw new Error(`the page reported: ${faults.join(' | ')}`);
  await page.screenshot({ path: join(OUT, `${++count}-${what.replaceAll(' ', '-')}.png`) });
  console.log(`ok     ${what}, ${Math.round((Date.now() - from) / 1000)} s`);
};
const deploy = async () => { await press('Select'); await press('Deploy'); const v = await until('no vehicle on the field', mine); await sleep(CAMERA_MS); return v; };

try {
  server = await startServer({ port: 0, host: '127.0.0.1', dist: DIST, warmupS: 5, quiet: true });
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--force_high_performance_gpu'] });
  page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  page.on('pageerror', (e) => faults.push(e.stack ?? e.message));
  page.on('console', (m) => { if (m.type() === 'error') faults.push(`${m.text()} ${m.location().url ?? ''}`); });
  let tank;
  await step('opens the game', async () => { await page.goto(`http://127.0.0.1:${server.port}`); await sees('Play online', 60); });
  await step('joins an online battle', async () => {
    await press('Play online');
    await sees('Two letters or more');
    await page.keyboard.type('Playthrough');
    await page.keyboard.press('Enter');
    await press('Quick join');
    await press('Join ', 60);
  });
  await step('deploys', async () => { tank = await deploy(); });
  await step('drives', async () => {
    await page.keyboard.down('KeyW');
    await until('the vehicle did not drive 10 m', async () => { const v = await mine(); return v && Math.hypot(v.pos[0] - tank.pos[0], v.pos[2] - tank.pos[2]) > 10; });
    await page.keyboard.up('KeyW');
  });
  await step('shoots', async () => {
    await page.mouse.click(640, 360);
    await page.mouse.down();
    await until('the gun did not fire', async () => (await mine())?.rounds < tank.rounds);
    await page.mouse.up();
  });
  await step('loses the vehicle', async () => { await page.keyboard.down('KeyJ'); await until('the vehicle is still there', async () => !(await mine())); await page.keyboard.up('KeyJ'); });
  await step('comes back', async () => {
    order({ player: 'Playthrough', sp: 3000 });
    await until('no way back to the vehicles', async () => (await find('Select')) || press('Choose vehicle', 1).catch(() => false), 30);
    if ((await deploy()).id === tank.id) throw new Error('it is still the old vehicle');
  });
  await step('reaches the end of the battle', async () => { order({ clock: 1 }); await sees('Next map'); });
  console.log(`passed in ${Math.round((Date.now() - from) / 1000)} s, pictures in ${OUT}`);
} catch (e) {
  await page?.screenshot({ path: join(OUT, 'failed.png') }).catch(() => {});
  console.log(`FAILED at "${name}": ${e.message}. Pictures in ${OUT}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await server?.close();
  process.exit();
}
