// Plays the odd cases of Escape, focus, full screen and the sights in a real browser: node tools/e2e-input.mjs [--port 5316] [--out dir]
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { slot } from './slots.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const port = Number(opt('port', 5316)), OUT = opt('out', join(tmpdir(), 'dpoint-input')), base = `http://localhost:${port}`;
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), up = () => fetch(base).then(() => true, () => false);
let vite = null;
if (!(await up())) {
  vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(port), '--strictPort'], { stdio: 'ignore', windowsHide: true, env: { ...process.env, STILL: '1' } });
  process.once('exit', () => vite.kill());
  for (let i = 0; i < 80 && !(await up()); i++) await sleep(250);
}
let failed = 0;

async function play(half) {
  const free = await slot('browser', 2);
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 240000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--force_high_performance_gpu', '--autoplay-policy=no-user-gesture-required'] });
  const log = [];
  const check = (name, ok, detail = '') => { if (!ok) failed++; log.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : `  [${typeof detail === 'string' ? detail : ok ? 'as wanted' : JSON.stringify(detail)}]`}`); };
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  let broken = null;
  const crashed = new Promise((_, no) => { broken = no; });
  crashed.catch(() => {});
  page.on('pageerror', (e) => { const code = /\/src\//.test(e.stack ?? ''); log.push(`${code ? 'PAGE ERROR' : 'asset'} ${e.stack ?? e.message}`); if (code) { failed++; broken(new Error('the page does not load')); } });
  page.on('console', (m) => { if (m.type() === 'error') log.push('console ' + m.text().slice(0, 400)); });
  await page.evaluateOnNewDocument(() => { if (!localStorage.getItem('hulldown.v1')) localStorage.setItem('hulldown.v1', JSON.stringify({ callsign: 'Tester', settings: { quality: 'low' }, solo: { botsPerTeam: 1 } })); });
  const cdp = await page.createCDPSession();
  const ev = async (js) => { const r = await cdp.send('Runtime.evaluate', { expression: `(()=>{${js}})()`, returnByValue: true, awaitPromise: true, userGesture: false }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
  const until = async (what, js, ms = 10000) => { const end = Date.now() + ms; for (;;) { const v = await ev(js); if (v) return v; if (Date.now() > end) throw new Error(`timed out: ${what}`); await sleep(30); } };
  const state = () => ev(`const g=window.game,s=g.session,v=g.vehicle; return { screen: document.querySelector('.s-pause, .s-settings')?'menu':document.querySelector('main')?.className??'battle', mouse: g.input.grip.state, locked: !!document.pointerLockElement, t: s?.world.time??0, view: g.station.view, held: [...g.input.held], look: g.station.lookDir.toArray(), throttle: g.commands.control.throttle, grab: document.querySelector('.grab')?.innerText??null, alive: !!v, chat: !!document.querySelector('.chat'), map: g.hudFrame?.keysHeld.map, zoom: g.hudFrame?.zoom };`);
  const angle = (a, b) => (Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180) / Math.PI;
  const esc = () => page.keyboard.press('Escape');
  const inHand = () => until('the mouse', `return window.game.input.grip.state==='held' && !document.querySelector('.s-pause, .s-settings')`);
  const resume = async () => { await sleep(350); await page.click('[data-k=resume]'); };
  const cold = () => until('the last click to grow old', `return !navigator.userActivation.isActive`, 9000);
  const leaveWindow = (gone) => ev(gone ? `document.hasFocus=()=>false; dispatchEvent(new Event('blur'))` : `delete document.hasFocus; dispatchEvent(new Event('focus'))`);
  const still = async (ms = 400) => { const a = (await state()).t; await sleep(ms); return (await state()).t - a; };
  const cases = [];
  const test = (name, f, part = 0) => { if (part === half) cases.push([name, f]); };

  test('Escape opens the menu and stops the battle', async () => {
    await esc();
    await sleep(150);
    const s = await state();
    check('menu is up, mouse is free', s.screen === 'menu' && s.mouse === 'free' && !s.locked, s);
    check('battle stands still', (await still()) === 0);
  });
  test('Escape twice quickly', async () => {
    await esc(); await sleep(60);
    await ev(`const g=window.game, w=window.wait={ n:0, moved:0, asked:0, said:null }; let last=null; const look=()=>{ const away=g.input.grip.state!=='held', t=g.session.world.time; if (g.input.grip.state==='asking' && !document.pointerLockElement && !document.querySelector('.s-pause, .s-settings')) { w.asked++; w.said=document.querySelector('.grab')?.innerText??w.said; } if (last && last.away && away) { w.n++; w.moved=Math.max(w.moved, t-last.t); } last={ away, t }; w.id=requestAnimationFrame(look); }; look();`);
    await esc(); await sleep(250);
    await page.screenshot({ path: join(OUT, 'asking.png') });
    await inHand();
    const w = await ev(`cancelAnimationFrame(window.wait.id); return window.wait;`);
    check('menu closed, waiting for the browser', w.asked > 5, `${w.asked} frames`);
    check('it says so', !!w.said, w.said ?? 'nothing shown');
    check('battle waits with the player', w.n > 5 && w.moved === 0, `${w.n} frames without the mouse, ${w.moved.toFixed(3)} s of battle in them`);
    check('goes on by itself once the mouse is back', (await still()) > 0.2);
  });
  test('Escape twice, long after the last click', async () => {
    await cold();
    await esc(); await sleep(80); await esc(); await sleep(400);
    const s = await state();
    check('asks for a click', s.mouse === 'click' && /click/i.test(s.grab ?? ''), s);
    await sleep(1500);
    check('still waits', (await still()) === 0 && (await state()).mouse === 'click');
    await page.screenshot({ path: join(OUT, 'click.png') });
    await page.keyboard.down('w'); await inHand(); await sleep(300);
    const w = await state();
    check('a key brings it back and counts as pressed', w.held.includes('KeyW') && w.throttle === 1, w);
    await page.keyboard.up('w');
  });
  test('Escape three times quickly', async () => {
    await esc(); await sleep(50); await esc(); await sleep(50); await esc(); await sleep(1600);
    const s = await state();
    check('menu stays up and the mouse is not taken behind it', s.screen === 'menu' && !s.locked && s.mouse === 'free', s);
  });
  test('Escape held down', async () => {
    await page.keyboard.down('Escape');
    for (let i = 0; i < 8; i++) { await sleep(40); await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'Escape', key: 'Escape', windowsVirtualKeyCode: 27, autoRepeat: true }); }
    await page.keyboard.up('Escape');
    check('menu does not flicker', (await state()).screen === 'menu');
  });
  test('resume with the button, at once', async () => {
    const from = (await state()).look;
    await esc(); await page.waitForSelector('.s-pause');
    await resume();
    await sleep(200);
    const s = await state();
    check('refused by the browser, but kept waiting', s.mouse === 'asking' && s.screen === 'battle', s);
    await page.mouse.move(900, 500); await page.mouse.move(200, 100);
    await inHand();
    await page.mouse.move(210, 104);
    await sleep(120);
    check('view did not jump', angle(from, (await state()).look) < 1.5, `${angle(from, (await state()).look).toFixed(2)} deg`);
  });
  test('resume by clicking the picture does not fire', async () => {
    await cold(); await esc(); await sleep(60); await esc(); await sleep(1500);
    const rounds = () => ev(`return window.game.vehicle.weapons[0].ammo.reduce((a,b)=>a+b,0)`), had = await rounds();
    await page.mouse.click(640, 300, { delay: 150 });
    await inHand(); await sleep(400);
    check('no round left the gun', (await rounds()) === had);
  });
  test('leaving the window', async () => {
    await page.keyboard.down('w'); await page.mouse.down(); await sleep(100);
    await leaveWindow(true); await sleep(200);
    const s = await state();
    check('menu up, nothing stays pressed', s.screen === 'menu' && !s.held.length && !s.locked, s);
    await leaveWindow(false);
    await page.keyboard.up('w'); await page.mouse.up();
    await sleep(1500);
    check('coming back does not take the mouse by itself', !(await state()).locked);
    await resume();
    await inHand();
    check('resumes at once', (await still()) > 0.2);
  }, 1);
  for (const wait of [30, 1600]) for (const press of [15, 90, 260]) test(`back to the window after ${wait} ms, then Escape for ${press} ms`, async () => {
    await leaveWindow(true); await sleep(300); await leaveWindow(false); await sleep(wait);
    check('menu is up', (await state()).screen === 'menu', await state());
    const fresh = await ev(`return navigator.userActivation.isActive`);
    await page.keyboard.press('Escape', { delay: press });
    await sleep(250);
    const asks = (await state()).mouse === 'click';
    if (asks) await page.mouse.click(640, 300);
    check(`it wants a click only when the browser does (${fresh ? 'fresh' : 'old'} click)`, !asks || !fresh);
    await inHand();
    const from = (await state()).t;
    for (let i = 0; i < 8; i++) { await sleep(200); if ((await state()).screen === 'menu') break; }
    const s = await state();
    check('one Escape is enough and the menu stays shut', s.screen === 'battle' && s.mouse === 'held' && s.t - from > 1, s);
  }, 1);
  test('leaving the window while the mouse is being asked for', async () => {
    await esc(); await sleep(60); await esc(); await sleep(60);
    await leaveWindow(true); await sleep(1700);
    const s = await state();
    check('mouse is not taken from another program', !s.locked && s.mouse === 'click', s);
    await leaveWindow(false);
    await page.mouse.click(640, 300);
    await inHand();
  }, 1);
  test('Windows key and lost key-ups', async () => {
    await page.keyboard.down('w');
    await page.keyboard.down('Meta'); await page.keyboard.up('Meta');
    await sleep(80);
    check('nothing stays pressed', !(await state()).held.length, (await state()).held);
    await page.keyboard.up('w');
    await page.mouse.down({ button: 'right' }); await sleep(50);
    await ev(`dispatchEvent(new MouseEvent('mousemove',{buttons:0,movementX:1}))`);
    await sleep(50);
    check('a lost mouse-up is noticed', !(await state()).held.length);
    await page.mouse.up({ button: 'right' });
  }, 1);
  test('Escape with the map open', async () => {
    await page.keyboard.down('m'); await sleep(120);
    check('map is up', (await state()).map === true);
    await esc(); await sleep(150);
    check('Escape takes the map away, not the battle', (await state()).screen === 'battle' && !(await state()).map);
    await page.keyboard.up('m');
    await inHand();
    await esc(); await sleep(150);
    check('the next one opens the menu', (await state()).screen === 'menu');
  }, 1);
  test('leaving the window with the radio open', async () => {
    await page.keyboard.down('y'); await sleep(120);
    check('radio is up', await ev(`return !!document.querySelector('.radio')`));
    await leaveWindow(true); await sleep(120); await leaveWindow(false);
    await page.keyboard.up('y');
    await resume();
    await inHand();
    check('radio is gone after coming back', await ev(`return !document.querySelector('.radio')`));
  }, 1);
  test('Escape while writing to the team', async () => {
    await page.keyboard.press('Enter'); await page.waitForSelector('.chat input');
    await page.keyboard.type('wsad mb');
    check('letters do not drive', !(await state()).held.length, (await state()).held);
    await esc(); await sleep(250);
    const s = await state();
    check('chat closes, the menu stays shut', !s.chat && s.screen === 'battle', s);
    await inHand();
  }, 1);
  test('resizing and full screen', async () => {
    await page.setViewport({ width: 900, height: 600 }); await sleep(150);
    await page.setViewport({ width: 1280, height: 720 }); await sleep(150);
    check('mouse stays in hand', (await state()).locked);
    await page.keyboard.press('w');
    await page.evaluate(() => window.game.setSettings({ fullScreen: true }));
    await sleep(150);
    check('full screen is on', await ev(`return !!document.fullscreenElement`));
    await cold();
    await esc(); await sleep(120);
    check('Escape opens the menu without leaving it', (await state()).screen === 'menu' && await ev(`return !!document.fullscreenElement`));
    await esc(); await sleep(250);
    check('and closes it with the mouse back at once', (await state()).mouse === 'held', await state());
    await ev(`document.exitFullscreen()`); await sleep(100);
    check('leaving it by hand turns the setting off', await ev(`return JSON.parse(localStorage.getItem('hulldown.v1')).settings.fullScreen===false`));
  }, 1);
  test('binoculars and sight', async () => {
    const seen = () => ev(`const g=window.game,V=g.camera.position.constructor,o=new V(); g.station.seat.focus(g.station.sitting,g.vehicle,g.hudFrame.def,o,4000); return o.toArray()`);
    const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), off = async (p) => ev(`const g=window.game,V=g.camera.position.constructor,p=new V(${p}).sub(g.camera.position).normalize(); return g.camera.getWorldDirection(new V()).angleTo(p)*180/Math.PI`);
    const beside = async (p) => (await off(p)) / 180 * Math.PI * await ev(`const g=window.game,V=g.camera.position.constructor; return g.camera.position.distanceTo(new V(${p}))`);
    await page.keyboard.press('Shift'); await sleep(2500);
    check('sight is up', (await state()).view === 'sight');
    const p = await seen();
    await page.screenshot({ path: join(OUT, 'sight.png') });
    await page.keyboard.down('b'); await sleep(200);
    check('B raises the binoculars in the sight', (await state()).view === 'binocular' && (await off(p)) < 0.3, `${(await off(p)).toFixed(2)} deg off`);
    await page.screenshot({ path: join(OUT, 'binoculars.png') });
    await page.keyboard.up('b'); await sleep(300);
    check('letting go returns to the sight', (await state()).view === 'sight' && (await off(p)) < 0.6, `${(await off(p)).toFixed(2)} deg off`);
    await page.keyboard.down('b'); await sleep(100);
    for (let i = 1; i <= 12; i++) { await page.mouse.move(640 + i * 60, 360); await sleep(20); }
    await sleep(150);
    const q = await seen(), turned = await off(p);
    await page.keyboard.press('Shift');
    await until('the gun', `const g=window.game; return g.station.view==='sight' && g.station.lookDir.angleTo(g.camera.getWorldDirection(new g.camera.position.constructor()))<0.004`, 25000);
    await sleep(700);
    check('Shift in the binoculars turns the gun there', (await state()).view === 'sight' && (await off(q)) < 0.6, `turned ${turned.toFixed(1)} deg, ${(await off(q)).toFixed(2)} off, ${gap(q, await seen()).toFixed(0)} m apart`);
    await page.keyboard.up('b'); await sleep(100);
    const rounds = () => ev(`return window.game.vehicle.weapons[0].ammo.reduce((a,b)=>a+b,0)`), had = await rounds();
    await page.keyboard.down('b'); await sleep(150);
    for (let i = 1; i <= 8; i++) { await page.mouse.move(640 - i * 50, 360); await sleep(20); }
    await sleep(120);
    const laid = await seen();
    await page.mouse.down(); await sleep(150);
    await page.keyboard.up('b'); await sleep(150);
    await page.mouse.up();
    await sleep(6000);
    check('a click in the binoculars turns the gun there and fires nothing', (await state()).view === 'sight' && ((await off(laid)) < 0.6 || (await beside(laid)) < 0.5) && (await rounds()) === had, `${(await off(laid)).toFixed(2)} deg and ${(await beside(laid)).toFixed(2)} m off, ${had - (await rounds())} fired`);
    await page.keyboard.press('Shift'); await sleep(200);
    check('Shift again closes the sight', (await state()).view === 'chase');
  }, 1);

  try {
    await page.goto(base, { waitUntil: 'load', timeout: 60000 });
    await Promise.race([crashed, page.waitForFunction('window.ready === true', { timeout: 40000 })]);
    await page.evaluate(async () => { const { store } = await import('/src/play/store.ts'); store.set({ solo: { ...store.get().solo, own: 1, foes: 0 } }); void window.game.startSolo('valley'); });
    await Promise.race([crashed, page.waitForSelector('html:not([data-rehearsal]) :is(.s-teams, .s-vehicle, .s-where)', { timeout: 60000 })]);
    await sleep(300);
    const err = await page.evaluate(() => { const g = window.game; g.chooseTeam('blue'); return g.spawn('t34_85', { point: 1 }); });
    if (err) log.push(`spawn: ${err}`);
    await inHand();
    await sleep(500);
    for (const [name, f] of cases) {
      log.push(`-- ${name}`);
      const s = await state();
      if (!s.alive) throw new Error('the vehicle was lost');
      if (s.screen === 'menu') await resume();
      if ((await state()).mouse === 'click') await page.mouse.click(640, 300);
      await inHand();
      try { await f(); } catch (e) { check(name, false, e.message); }
    }
  } catch (e) { failed++; log.push(`FAIL ${e.stack}`); }
  await browser.close();
  free();
  console.log(log.join('\n'));
}
const only = opt('half', null);
await Promise.all((only === null ? [0, 1] : [Number(only)]).map(play));
vite?.kill();
console.log(failed ? `${failed} failed` : 'all good');
process.exit(failed ? 1 : 0);
