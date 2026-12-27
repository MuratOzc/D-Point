// Plays with a pretend controller alone, from the first menu into a tank, a plane and a helicopter: node tools/e2e-pad.mjs menus|tank|plane|helicopter [--port 5326] [--out dir]
// The parts stand alone and may run at the same time.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { BUTTONS, XBOX, pretendPad } from './debug/pretend.mjs';
import { slot } from './slots.mjs';

const args = process.argv.slice(2), part = args.shift(), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const PARTS = ['menus', 'tank', 'plane', 'helicopter'], port = Number(opt('port', 5326 + PARTS.indexOf(part))), OUT = opt('out', join(tmpdir(), 'dpoint-pad')), base = `http://localhost:${port}`;
if (!PARTS.includes(part)) throw new Error(`the parts are ${PARTS.join(', ')}`);
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), up = () => fetch(base).then(() => true, () => false);
let vite = null, failed = 0;
if (!(await up())) {
  vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(port), '--strictPort'], { stdio: 'ignore', windowsHide: true, env: { ...process.env, STILL: '1' } });
  process.once('exit', () => vite.kill());
  for (let i = 0; i < 80 && !(await up()); i++) await sleep(250);
}
const free = await slot('browser', 2);
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 240000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--force_high_performance_gpu'] });
const page = await browser.newPage(), check = (name, ok, detail) => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail === undefined ? '' : `  ${JSON.stringify(detail)}`}`); };
await page.setViewport({ width: 1280, height: 720 });
page.on('pageerror', (e) => { failed++; console.log('PAGE ERROR', e.stack ?? e.message); });
await page.evaluateOnNewDocument(() => {
  if (!localStorage.getItem('hulldown.v1')) localStorage.setItem('hulldown.v1', JSON.stringify({ settings: { quality: 'low' }, solo: { own: 2, foes: 2, countries: false } }));
});
await page.evaluateOnNewDocument(pretendPad, XBOX);
const ev = (f, ...a) => page.evaluate(f, ...a), set = (b, on) => ev((i, on) => { window.gp.buttons[i] = { pressed: on, value: on ? 1 : 0 }; }, BUTTONS[b], on), frames = () => ev(() => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))); }));
const press = async (...list) => { for (const b of list) { await set(b, true); await frames(); await set(b, false); await frames(); } }, stick = (...axes) => ev((a) => { window.gp.axes = a; }, axes);
const both = async (b) => { await set('LB', true); await frames(); await press(b); await set('LB', false); await frames(); };
const state = () => ev(() => { const g = window.game, v = g.vehicle, s = g.station, at = document.querySelector('[data-fo]'); return { page: [...document.querySelectorAll('html:not([data-rehearsal]) main.scr')].at(-1)?.className.match(/s-([\w-]+)/)[1] ?? 'battle', on: at?.dataset.k, def: v?.defId ?? null, view: s.view, speed: v ? v.vel.length() : 0, height: v ? v.pos.y : 0, yaw: v?.turretYaw, look: s.lookDir.toArray(), aim: s.aimDir.toArray(), throttle: g.commands.control.throttle, fire: g.commands.control.fire, shakes: window.gp.shakes, time: g.session?.world.time ?? 0, pad: document.documentElement.dataset.pad ?? null, grab: !!document.querySelector('.grab'), map: g.hudFrame?.keysHeld.map ?? false, shots: v ? v.weapons.map((w) => w.ammo.reduce((a, b) => a + b, 0)) : [] }; });
const until = async (what, f, ms = 90000) => { const end = Date.now() + ms; for (;;) { const s = await state(); if (await f(s)) return s; if (Date.now() > end) throw new Error(`timed out: ${what} ${JSON.stringify(s)}`); await sleep(60); } };
const angle = (a, b) => (Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180) / Math.PI;
const reach = async (k, ways, most = 40) => { for (let i = 0; i < most; i++) { const s = await state(); if (k instanceof RegExp ? k.test(s.on) : s.on === k) return s; await press(ways[i % ways.length]); } throw new Error(`the mark never came to ${k}: ${(await state()).on}`); };
const shot = (name) => page.screenshot({ path: join(OUT, `${part}-${name}.png`) });

async function setOut(modern) {
  await reach('solo', ['Down', 'Down', 'Down', 'Up', 'Up']);
  await press('A');
  await until('the setup', (x) => x.page === 'solo');
  await sleep(350);
  if (modern) { await reach(/^modern|^era-modern/, ['Right', 'Up', 'Right', 'Up', 'Left']); }
  await shot('setup');
  await press('X');
  await until('the sides', (x) => x.page === 'teams', 180000);
  await sleep(700);
  await shot('sides');
  await press('Right');
  check('left and right go from side to side', (await state()).on === 'join1', (await state()).on);
  await press('A');
  await until('the vehicles', (x) => x.page === 'vehicle');
  await sleep(500);
}
async function menus() {
  let s;
  await reach('vehicles', ['Down', 'Down', 'Down', 'Up']);
  await press('A');
  s = await until('the vehicles', (x) => x.page === 'vehicles');
  await sleep(350);
  const first = s.on;
  await press('Down', 'Down');
  check('the cross walks the vehicles', (await state()).on !== first, (await state()).on);
  await stick(0, 0, 1, 0); await sleep(700); await stick(0, 0, 0, 0);
  await shot('vehicles');
  await press('B');
  await until('the menu again', (x) => x.page === 'main');
  await sleep(350);
  await reach('settings', ['Down', 'Down', 'Down', 'Up']);
  await press('A');
  await until('the settings', (x) => x.page === 'settings');
  await sleep(350);
  const tab = (g) => ev((n) => document.querySelector(`[data-g="${n}"].on`)?.innerText.trim(), g);
  for (let i = 0; i < 6 && (await tab('tab')) !== 'Controls'; i++) await press('RB');
  check('the shoulder turns the pages', (await tab('tab')) === 'Controls', await tab('tab'));
  for (let i = 0; i < 8 && (await tab('kind')) !== 'Controller'; i++) await press('RT');
  check('the trigger turns the kinds', (await tab('kind')) === 'Controller', await tab('kind'));
  await shot('settings');
  await reach('psens', ['Down', 'Down', 'Up', 'Up', 'Up', 'Up']);
  const sense = () => ev(() => JSON.parse(localStorage.getItem('hulldown.v1')).settings?.padSensitivity);
  await press('Right', 'Right');
  check('a slider follows the cross', (await sense()) > 1.05, await sense());
  await press('Left', 'Left');
  for (let i = 0; i < 8 && (await tab('kind')) !== 'Tanks'; i++) await press('LT');
  await reach(/-\d$/, ['Down']);
  for (let i = 0; i < 9; i++) await press('Down');
  check('the mark walks the list and stays in sight', await ev(() => { const r = document.querySelector('[data-fo]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), (await state()).on);
  await shot('list');
  const smoke = () => ev(() => JSON.parse(localStorage.getItem('hulldown.v1')).settings?.padKeys?.ground?.smoke?.join()), asks = () => ev(() => !!document.querySelector('[data-action=smoke] .ask'));
  await reach('smoke-0', ['Down', 'Down', 'Down', 'Down', 'Down', 'Down', 'Down', 'Down', 'Down', 'Down', 'Down', 'Down', 'Right', 'Up', 'Up', 'Up', 'Up', 'Up', 'Up', 'Up', 'Up', 'Up', 'Up', 'Up', 'Up'], 100);
  await press('A');
  check('it asks for a button', await asks());
  await shot('choosing');
  await set('LB', true); await frames(); await press('RT'); await set('LB', false); await frames();
  check('a button is changed with the controller', (await smoke()) === 'Pad2RT' && (await state()).on === 'smoke-0', [await smoke(), (await state()).on]);
  await press('A');
  await press('Menu');
  check('Menu keeps it as it was', (await smoke()) === 'Pad2RT' && !(await asks()), await smoke());
  await press('Right', 'Right', 'Right', 'Right');
  await reach(/^(undo|reset)$/, ['Up'], 40);
  await press('A');
  await sleep(300);
  check('and back to default', (await smoke()) === undefined, await smoke());
  await press('B');
  await until('the menu', (x) => x.page === 'main');
}
/** From the vehicles over the start into the battle. */
async function goIn(what) {
  await press('X');
  await until('the starts', (x) => x.page === 'where');
  await sleep(700);
  await shot('where');
  await press('X');
  return until(what, (x) => x.page === 'battle' && x.def);
}
async function tank() {
  let s;
  await setOut();
  check('a player without a name gets one', (await ev(() => JSON.parse(localStorage.getItem('hulldown.v1')).callsign)).length > 3);
  await stick(0, 0, 1, 0); await sleep(300); await stick(0, 0, 0, 0);
  await shot('vehicle');
  s = await goIn('the tank');
  check('in the battle without a mouse', !s.grab && s.pad === 'xbox', s.def);
  const t0 = s.time;
  await sleep(400);
  check('the battle runs', (await state()).time > t0);
  await stick(0, -1, 0, 0); await sleep(2500);
  s = await state();
  check('the left stick drives', s.speed > 1.5, s.speed);
  await stick(0, 0, 0, 0); await sleep(150);
  check('and stops', (await state()).throttle === 0);
  const a = (await state()).look;
  await stick(0, 0, 1, 0); await sleep(500); await stick(0, 0, 0, 0); await frames();
  s = await state();
  check('the right stick turns the view', angle(a, s.look) > 30, angle(a, s.look));
  await shot('tank');
  await set('LT', true); await sleep(250);
  check('the left trigger opens the sight', (await state()).view === 'sight');
  const b = (await state()).look;
  await stick(0, 0, 0.5, 0); await sleep(500); await stick(0, 0, 0, 0);
  check('and aims finely there', angle(b, (await state()).look) > 0.2 && angle(b, (await state()).look) < 8, angle(b, (await state()).look));
  await shot('sight');
  await set('LT', false); await sleep(200);
  check('and closes it', (await state()).view === 'chase');
  await until('the start of the battle', () => ev(() => window.game.session.world.phase === 'battle'));
  await ev(() => { const g = window.game; for (const w of g.vehicle.weapons) { w.reload = 0; } });
  const before = await state();
  await set('RT', true); await sleep(900); await set('RT', false);
  s = await state();
  check('the right trigger fires and the controller shakes', s.shots[0] < before.shots[0] && s.shakes > before.shakes, [before.shots, s.shots, s.shakes]);
  await press('View');
  check('the map opens', (await state()).map);
  await stick(0, 0, 0.7, 0.5); await sleep(400); await stick(0, 0, 0, 0);
  await shot('map');
  await press('B');
  check('and closes', !(await state()).map);
  await both('X');
  check('artillery on the second layer', (await state()).map);
  await shot('artillery');
  await press('B');
  await set('LB', true); await frames(); await set('B', true); await frames(); await stick(0, 0, 1, 0); await sleep(200); await stick(0, 0, 0, 0); await sleep(100);
  await shot('radio');
  check('the radio wheel follows a stick', (await ev(() => document.querySelector('.radio .on')?.innerText ?? '')).length > 0);
  await set('B', false); await set('LB', false); await frames();
  await press('Menu');
  const halt = await until('the pause menu', (x) => x.page === 'pause');
  await sleep(350);
  check('the pause menu holds the battle', (await state()).time === halt.time && (await state()).on === 'resume', (await state()).on);
  await press('B');
  await until('the battle again', (x) => x.page === 'battle' && !x.grab);
  await page.keyboard.press('KeyH');
  await sleep(200);
  check('a key brings the keys back', (await state()).pad === null);
  await shot('keys');
  await press('L3');
  check('a button brings the buttons back', (await state()).pad === 'xbox');
  await stick(0, -1, 0, 0); await sleep(600);
  await ev(() => { window.gp.connected = false; }); await sleep(300);
  s = await state();
  await sleep(200);
  check('a lost controller stops the battle', s.page === 'pause' && (await state()).time === s.time, s.page);
  await stick(0, 0, 0, 0); await ev(() => window.plug());
  await sleep(350); await press('Down'); await press('B');
  await until('the battle after the loss', (x) => x.page === 'battle' && x.time > s.time);
  check('and nothing drives on', (await state()).throttle === 0);
}
async function fly(name, veh) {
  let s;
  await setOut(veh === 'ka52');
  await sleep(600);
  await ev(() => { const g = window.game; g.session.world.players.get(g.session.localPlayerId).sp = 5000; });
  await sleep(500);
  const way = () => ev((k) => { const [a, b] = ['[data-fo]', `[data-k="${k}"]`].map((q) => document.querySelector(q).getBoundingClientRect()), x = b.left - a.left, y = b.top - a.top; return Math.abs(y) > 9 ? (y > 0 ? 'Down' : 'Up') : Math.abs(x) > 9 ? (x > 0 ? 'Right' : 'Left') : null; }, `v-${veh}`);
  for (let i = 0, to; i < 20 && (to = await way()); i++) { await press(to); await sleep(250); }
  await sleep(400);
  await shot(`vehicle-${name}`);
  s = await goIn(name);
  check(`${name}: the vehicle that was marked`, s.def === veh, s.def);
  await stick(0, -1, 0, 0); await sleep(name === 'plane' ? 1500 : 4000); await stick(0, 0, 0, 0);
  const from = await state();
  check(`${name}: up on the left stick`, name === 'plane' ? from.throttle > 0.95 : from.height > s.height + 1, [s.height, from.height, from.throttle]);
  await stick(0, 0, 0.8, -0.3); await sleep(600); await stick(0, 0, 0, 0); await frames();
  const now = await state();
  check(`${name}: the right stick moves the aim`, angle(from.aim, now.aim) > 8 && angle(from.aim, now.aim) < 80, angle(from.aim, now.aim));
  await until('the start of the battle', () => ev(() => window.game.session.world.phase === 'battle'));
  await set('RT', true); await sleep(700); await shot(name); await set('RT', false);
  check(`${name}: the guns fire`, (await state()).shots.some((n, i) => n < now.shots[i]), [now.shots, (await state()).shots]);
  await press('R3'); await sleep(150);
  check(`${name}: cockpit`, (await state()).view === 'cockpit');
  await shot(`${name}-cockpit`);
  await press('R3');
  await stick(1, 0, 0, 0); await sleep(300);
  check(`${name}: roll or slide`, (await ev(() => window.game.commands.control.roll)) > 0.9);
  await set('LB', true); await sleep(120);
  check(`${name}: rudder with the shoulder held`, (await ev(() => [window.game.commands.control.yaw, window.game.commands.control.roll])).join() === '1,0');
  await stick(0, 0, 0, 0); await set('LB', false); await frames();
}

try {
  await page.goto(base, { waitUntil: 'load' });
  await page.waitForFunction('window.ready === true && document.querySelector(".s-main [data-k=online]")', { timeout: 90000 });
  await ev(() => window.plug());
  check('plugged in changes nothing', (await state()).pad === null);
  await press('Down');
  await until('a mark', (s) => s.pad === 'xbox' && !!s.on);
  await shot('menu');
  if (part === 'menus') await menus(); else if (part === 'tank') await tank(); else await fly(part, part === 'plane' ? 'p51d' : 'ka52');
} catch (e) { failed++; console.log(`FAIL ${e.stack}`); await shot('broken'); }
await browser.close();
free?.();
vite?.kill();
console.log(failed ? `${failed} failed` : 'all well');
process.exit(failed ? 1 : 0);
