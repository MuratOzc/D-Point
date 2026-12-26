// The player's hands in a real browser, by key presses: cruise, reverse steering, zoom, looking around, wheel, laser, map, key page. node tools/e2e-controls.mjs [--port 5401] [--out dir] [--part ground,tracks,wheel,air,page,online] [--grep text]
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { slot } from './slots.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const port = Number(opt('port', 5401)), OUT = opt('out', join(tmpdir(), 'dpoint-controls')), base = `http://localhost:${port}`, only = opt('grep', '');
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), up = () => fetch(base).then(() => true, () => false);
let vite = null, server = null;
const parts = opt('part', 'ground,tracks,wheel,air,page,online').split(',');
if (parts.includes('online')) {
  server = spawn(process.execPath, ['server/index.ts'], { stdio: 'ignore', windowsHide: true, env: { ...process.env, PORT: String(port + 40), HOST: '127.0.0.1', HULLDOWN_TEST: '1' } });
  process.once('exit', () => server.kill());
}
if (!(await up())) {
  vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(port), '--strictPort'], { stdio: 'ignore', windowsHide: true, env: { ...process.env, STILL: '1', PORT: String(port + 40) } });
  process.once('exit', () => vite.kill());
  for (let i = 0; i < 80 && !(await up()); i++) await sleep(250);
}
let failed = 0;
const DEG = 180 / Math.PI;

async function open(name, { era, veh, point = 1, seed = 7, map = 'valley', settings = {}, online = false }) {
  const free = await slot('browser', 2);
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 240000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--force_high_performance_gpu', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage(), log = [];
  await page.setViewport({ width: 1280, height: 720 });
  page.on('pageerror', (e) => { log.push(`PAGE ERROR ${e.stack ?? e.message}`); if (/\/src\//.test(e.stack ?? '')) failed++; if (/does not provide an export|^SyntaxError/.test(e.stack ?? e.message)) { console.log(`the page does not load: ${e.message}`); vite?.kill(); process.exit(1); } });
  page.on('response', (r) => { if (r.status() !== 304 && /\.(png|jpe?g|webp|avif)(\?|$)/.test(r.url()) && !/^image/.test(r.headers()['content-type'] ?? '')) log.push(`NO PICTURE ${r.status()} ${new URL(r.url()).pathname}`); });
  await page.evaluateOnNewDocument((s) => { if (!localStorage.getItem('hulldown.v1')) localStorage.setItem('hulldown.v1', JSON.stringify({ callsign: 'Tester', settings: { quality: 'low', tips: false, ...s }, solo: { botsPerTeam: 1 } })); }, settings);
  const cdp = await page.createCDPSession();
  const ev = async (js) => { const r = await cdp.send('Runtime.evaluate', { expression: `(async()=>{const g=window.game,v=g?.session&&g.vehicle;${js}})()`, returnByValue: true, awaitPromise: true, userGesture: false }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
  const until = async (what, js, ms = 10000) => { const end = Date.now() + ms; for (;;) { const x = await ev(js); if (x) return x; if (Date.now() > end) throw new Error(`timed out: ${what}`); await sleep(30); } };
  const k = {
    page, ev, until, cdp, log,
    check: (what, ok, detail = '') => { if (!ok) failed++; log.push(`${ok ? 'ok  ' : 'FAIL'} ${what}${detail === '' ? '' : `  [${detail}]`}`); },
    note: (t) => log.push(`     ${t}`),
    shot: (n) => page.screenshot({ path: join(OUT, `${n}.png`) }),
    frames: (n = 3) => ev(`for (let i = 0; i < ${n}; i++) await new Promise((r) => requestAnimationFrame(r))`),
    down: async (c) => { await page.keyboard.down(c); await k.frames(); }, up: async (c) => { await page.keyboard.up(c); await k.frames(); }, tap: async (c, delay = 50) => { await page.keyboard.press(c, { delay }); await k.frames(); },
    wheel: async (y, n = 1) => { for (let i = 0; i < n; i++) { await page.mouse.wheel({ deltaY: y * 100 }); await sleep(25); } await k.frames(); },
    x: 640, y: 360,
    async slide(dx, dy = 0, steps = 8) { const { x, y } = k; if (x + dx > 1240 || x + dx < 40) dx = -dx; if (y + dy > 690 || y + dy < 30) dy = -dy; for (let i = 1; i <= steps; i++) { await page.mouse.move(k.x = x + (dx * i) / steps, k.y = y + (dy * i) / steps); await sleep(16); } await k.frames(); },
    state: () => ev(`const V=g.camera.position.constructor,d=g.camera.getWorldDirection(new V()),f=new V(0,0,1).applyQuaternion(v.quat),gun=(()=>{const y=v.turretYaw,p=v.gunPitch;return new V(Math.sin(y)*Math.cos(p),Math.sin(p),Math.cos(y)*Math.cos(p)).applyQuaternion(v.quat).toArray()})(); return { view:g.station.view, cruise:g.hudFrame?.cruise, throttle:g.commands.control.throttle, steer:g.commands.control.steer, u:f.dot(v.vel), yaw:Math.atan2(f.x,f.z), wy:v.angVel.y, fov:g.camera.fov, near:g.station.near, cam:g.camera.position.toArray(), dir:d.toArray(), aim:g.commands.control.aim.toArray(), gun, map:g.hudFrame?.keysHeld.map, zero:g.station.seat.zeroM, range:v.rangeM, dist:g.station.seat.dist, set:g.station.seat.camDist, pos:v.pos.toArray(), t:g.session.world.time, esc:!!document.querySelector('.esc'), mouse:g.input.grip.state, held:[...g.input.held], power:g.commands.throttle, aimAt:g.hudFrame?.aim }`),
    inHand: () => until('the mouse', `return g.input.grip.state==='held' && !document.querySelector('.esc')`),
    async stop() { await ev(`const sim=g.session.sim, step=sim.step.bind(sim); sim.step=(dt)=>{ sim.step=step; v.vel.set(0,0,0); v.angVel.set(0,0,0); step(dt); }`); await k.frames(6); },
    async close() { await browser.close(); free(); console.log(`== ${name}\n${log.join('\n')}`); },
  };
  await page.goto(base, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction('window.ready === true', { timeout: 60000 });
  if (veh) {
    await page.evaluate(async ({ era, map, seed, online }) => { const { store } = await import('/src/play/store.ts'); window.store = store; store.set({ solo: { ...store.get().solo, era, own: 1, foes: 0 } }); if (!online) { void window.game.startSolo(map, seed); return; } window.game.goOnline(); await window.game.lobby.whenOnline(); void window.game.createLobby({ name: 'Keys', era, max: 4, map, private: true, bots: 'off' }); }, { era, map, seed, online });
    await page.waitForSelector('html:not([data-rehearsal]) main.deploy', { timeout: 60000 });
    const err = await page.evaluate(({ veh, point }) => { const s = window.game.session; if (s.mode === 'solo') s.world.players.get(s.localPlayerId).sp = 3000; return window.game.spawn(veh, { point }); }, { veh, point });
    if (err) throw new Error(err);
    await until('the vehicle', `return !!v`, 15000);
    await k.inHand();
    await page.mouse.move(k.x, k.y);
    await sleep(700);
    await ev(`g.station.lookDir.set(0,0,1).applyQuaternion(v.quat)`);
  }
  return k;
}
const angle = (a, b) => Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * DEG;
const turned = (a, b) => { let d = (b - a) * DEG; while (d > 180) d -= 360; while (d < -180) d += 360; return d; };
const n1 = (x) => x.toFixed(1), n2 = (x) => x.toFixed(2);

async function run(name, o, cases) {
  const k = await open(name, o);
  try {
    for (const [what, f] of cases) {
      if (only && !what.includes(only)) continue;
      k.log.push(`-- ${what}`);
      try { await f(k); } catch (e) { k.check(what, false, e.message); }
      for (const key of ['w', 'a', 's', 'd', 'Alt', 'b', 'm']) await k.up(key).catch(() => {});
      await k.page.mouse.up({ button: 'right' }).catch(() => {});
    }
  } catch (e) { failed++; k.log.push(`FAIL ${e.stack}`); }
  await k.close();
}

const cruise = ['cruise steps', async (k) => {
  for (const [i, want] of [[1, 0.25], [2, 0.5], [3, 0.75], [4, 1], [4, 1]]) { await k.tap('e'); await sleep(60); const s = await k.state(); k.check(`E: step ${i}`, s.cruise === i && s.throttle === want, `cruise ${s.cruise}, throttle ${s.throttle}`); }
  await sleep(2500);
  k.check('it drives by itself', (await k.state()).u > 2, `${n1((await k.state()).u * 3.6)} km/h`);
  await k.tap('Shift'); await sleep(400);
  let s = await k.state();
  k.check('through the sight', s.view === 'sight' && s.throttle === 1, s.view);
  await k.down('b'); await sleep(250); s = await k.state();
  k.check('through the binoculars', s.view === 'binocular' && s.throttle === 1, s.view);
  await k.up('b'); await sleep(150); await k.tap('Shift'); await sleep(150);
  await k.down('m'); await sleep(250); s = await k.state();
  k.check('with the map up', s.map === true && s.throttle === 1);
  await k.up('m');
  const before = (await k.state()).u;
  await k.down('s'); await sleep(500); s = await k.state();
  k.check('S by hand ends it and brakes', s.cruise === 0 && s.throttle === -1 && s.u < before - 0.5, `${n1(before * 3.6)} to ${n1(s.u * 3.6)} km/h`);
  await k.up('s'); await sleep(100);
  k.check('and nothing drives on after S', (await k.state()).throttle === 0);
  await k.tap('e'); await k.tap('e'); await k.down('w'); await sleep(80); await k.up('w'); await sleep(80); s = await k.state();
  k.check('W by hand ends it too', s.cruise === 0 && s.throttle === 0);
  await k.tap('q'); await sleep(60); s = await k.state();
  k.check('Q from standing: reverse', s.cruise === -1 && s.throttle === -1);
  await k.until('backing up', `return new v.pos.constructor(0,0,1).applyQuaternion(v.quat).dot(v.vel) < -1`, 9000);
  k.check('it backs up by itself', true, `${n1((await k.state()).u * 3.6)} km/h`);
  await k.tap('e'); await sleep(60); k.check('E: off again', (await k.state()).cruise === 0);
  await k.stop();
}];
const reverse = (rule, noseLeft) => [`steering in reverse, ${rule}`, async (k) => {
  await k.ev(`g.setSettings({ reverse: '${rule}' })`);
  await k.stop();
  await k.down('w'); await sleep(1800); await k.down('a'); await sleep(900);
  const a = await k.state(); await sleep(400); const b = await k.state();
  k.check('forwards the left key turns the nose left', turned(a.yaw, b.yaw) > 1, `${n1(turned(a.yaw, b.yaw))} deg`);
  await k.ev(`window.seen=[]; const V=v.pos.constructor; window.tick=setInterval(()=>{const v=g.vehicle;window.seen.push([new V(0,0,1).applyQuaternion(v.quat).dot(v.vel), v.angVel.y, performance.now()])},16)`);
  await k.up('w'); await k.down('s');
  await k.until('backing up', `return window.seen.at(-1)?.[0] < -1.5`, 9000);
  await sleep(900);
  const c = await k.state(); await sleep(500); const d = await k.state();
  k.check(`backwards it turns the nose ${noseLeft ? 'left' : 'right'}`, noseLeft ? turned(c.yaw, d.yaw) > 0.8 : turned(c.yaw, d.yaw) < -0.8, `${n1(turned(c.yaw, d.yaw))} deg at ${n1(d.u * 3.6)} km/h`);
  const seen = await k.ev(`clearInterval(window.tick); return window.seen`);
  let jump = 0, over = 0; for (let i = 3; i < seen.length; i++) { const by = Math.abs(seen[i][1] - seen[i - 3][1]); if (by > jump) { jump = by; over = seen[i][2] - seen[i - 3][2]; } }
  const slow = seen.filter(([u]) => Math.abs(u) < 1).map(([, w]) => w * DEG);
  k.check('no jerk through standstill', jump < 0.35, `largest change ${n2(jump * DEG)} deg/s within ${over.toFixed(0)} ms; near standstill ${n1(Math.min(...slow))} to ${n1(Math.max(...slow))} deg/s`);
  await k.up('a'); await k.up('s'); await k.stop();
}];
const zoom = ['right mouse zooms outside', async (k) => {
  const a = await k.state();
  await k.slide(60); const a2 = await k.state();
  await k.page.mouse.down({ button: 'right' }); await k.frames(2); const mid = await k.state(); await k.until('the zoom', `return g.station.near>2.79`, 4000);
  const b = await k.state(); await k.shot('zoom-outside');
  await k.slide(60); const b2 = await k.state();
  const mag = Math.tan(a.fov / 2 / DEG) / Math.tan(b.fov / 2 / DEG);
  k.check('2.5 to 3 times', b.view === 'chase' && mag > 2.5 && mag < 3, `${n2(mag)}x, ${n1(a.fov)} to ${n1(b.fov)} deg`);
  k.check('smoothly', mid.fov < a.fov - 0.5 && mid.fov > b.fov + 1, `${n1(mid.fov)} deg on the way`);
  k.check('the mouse slows down with it', Math.abs(angle(a.dir, a2.dir) / angle(b.dir, b2.dir) - mag) < 0.5, `${n2(angle(a.dir, a2.dir))} and ${n2(angle(b.dir, b2.dir))} deg for the same way`);
  await k.page.mouse.up({ button: 'right' }); await k.until('zoom out', `return g.station.near<1.002`, 6000); await sleep(300);
  k.check('and back', Math.abs((await k.state()).fov - a.fov) < 0.5);
}];
const lookAround = ['Alt looks around, the gun stays', async (k) => {
  await sleep(2500);
  await k.ev(`window.alt=[]; for (const t of ['keydown','keyup']) addEventListener(t,(e)=>{ if(e.code==='AltLeft') window.alt.push([t,e.defaultPrevented]); })`);
  const a = await k.state();
  await k.down('Alt'); await sleep(80); await k.slide(500, -60, 20);
  const b = await k.state(); await k.shot('look-around'); await sleep(700); const c = await k.state();
  k.check('the camera turned', angle(a.dir, b.dir) > 30, `${n1(angle(a.dir, b.dir))} deg`);
  k.check('the aim and the gun did not', angle(a.aim, c.aim) < 0.3 && angle(a.gun, c.gun) < 0.5, `aim ${n2(angle(a.aim, c.aim))}, gun ${n2(angle(a.gun, c.gun))} deg`);
  await k.up('Alt'); await sleep(120); const mid = await k.state(); await sleep(1300); const d = await k.state();
  k.check('letting go swings back to the aim', angle(mid.dir, a.dir) > 5 && angle(d.dir, a.dir) < 0.6 && angle(a.aim, d.aim) < 0.3, `${n1(angle(mid.dir, a.dir))} deg on the way, ${n2(angle(d.dir, a.dir))} at the end`);
  k.check('the browser menu stays shut', (await k.ev(`return JSON.stringify(window.alt)`)) === '[["keydown",true],["keyup",true]]', await k.ev(`return JSON.stringify(window.alt)`));
  await k.tap('Shift'); await sleep(1500); const s = await k.state();
  await k.down('Alt'); await sleep(100); await k.slide(400, 0, 15); const p = await k.state();
  k.check('from the sight: a look outside', p.view === 'chase' && angle(s.gun, p.gun) < 0.5 && angle(s.dir, p.dir) > 20, `${p.view}, ${n1(angle(s.dir, p.dir))} deg`);
  await k.up('Alt'); await sleep(400); const q = await k.state();
  k.check('and back in the sight on the same point', q.view === 'sight' && angle(s.dir, q.dir) < 0.4, `${n2(angle(s.dir, q.dir))} deg off`);
  await k.tap('Shift'); await sleep(300);
  await k.down('Alt'); await sleep(60);
  await k.ev(`document.hasFocus=()=>false; dispatchEvent(new Event('blur'))`); await sleep(300);
  await k.ev(`delete document.hasFocus; dispatchEvent(new Event('focus'))`); await sleep(200);
  k.check('Alt+Tab leaves no Alt behind', !(await k.state()).held.length, (await k.state()).held.join());
  await k.up('Alt'); await sleep(1300);
  await (await k.page.$('.esc-nav button')).click(); await k.inHand();
  const e = await k.state(); await k.slide(100); const f = await k.state();
  k.check('afterwards the mouse aims again', angle(e.aim, f.aim) > 3 && f.held.length === 0, `${n1(angle(e.aim, f.aim))} deg`);
}];
const wheel = ['wheel: from the roof to not so far', async (k) => {
  await k.wheel(-1, 30); await sleep(900); const a = await k.state(); await k.shot(`near-${o(k)}`);
  await k.slide(0, 60); await sleep(300); await k.shot(`near-down-${o(k)}`); await k.slide(0, -160); await sleep(300); await k.shot(`near-up-${o(k)}`); await k.slide(0, 100);
  await k.wheel(1, 30); await sleep(1500); const b = await k.state(); await k.shot(`far-${o(k)}`);
  k.check('close', a.dist < 2.2, `${n1(a.dist)} m`); k.check('far, but less than 32 m', b.dist > 9 && b.dist < 18, `${n1(b.dist)} m`);
  await k.wheel(-1, 3); await sleep(400);
}];
const walls = ['camera at a house wall', async (k) => {
  const at = await k.ev(`const m=g.session.map, V=v.pos.constructor, away=(p)=>(p.x-v.pos.x)**2+(p.z-v.pos.z)**2, big=(p)=>p.half[1]>2&&Math.max(p.half[0],p.half[2])>2.5&&!g.session.world.destroyed.has(p.id);
    for (const p of m.props.filter(big).sort((a,b)=>away(a)-away(b)).slice(0,60)) for (let a=0;a<360;a+=15) { const d=new V(Math.sin(a/57.3),0,Math.cos(a/57.3)), from=new V(p.x,p.y,p.z).addScaledVector(d,30); from.y=m.height(from.x,from.z)+2.2; const h=m.raycastProps(from,d.clone().negate(),30,g.session.world.destroyed,true); if(!h||h.dist<14) continue; const back=g.hudFrame.def.dims[2]/2+0.9, x=from.x-d.x*(h.dist-back), z=from.z-d.z*(h.dist-back); if (m.slopeAt?.(x,z)>0.2) continue;
const sim=g.session.sim, step=sim.step.bind(sim); sim.step=(dt)=>{ sim.step=step; v.pos.set(x,m.height(x,z)+0.1,z); v.vel.set(0,0,0); v.angVel.set(0,0,0); v.quat.setFromAxisAngle(new V(0,1,0),a/57.3); step(dt); }; g.station.lookDir.set(d.x,0,d.z); return { kind:p.kind, x, z, m:+h.dist.toFixed(1) }; } return null`);
  if (!at) { k.check('found a house', false); return; }
  await sleep(1200);
  const now = (await k.state()).pos;
  k.check('stands at the wall', Math.hypot(now[0] - at.x, now[2] - at.z) < 2, `${n1(Math.hypot(now[0] - at.x, now[2] - at.z))} m off`);
  let worst = 0, inside = 0, held = 99, fast = 0;
  for (const [name, y] of [['far', 1], ['near', -1]]) {
    await k.wheel(y, 25); await sleep(900); await k.shot(`wall-${name}-${o(k)}`);
    for (let i = 0; i < 10; i++) {
      await k.slide(300, 0, 6);
      const deep = () => k.ev(`const V=v.pos.constructor,c=g.camera.position,r=g.station.seat.hub(v,g.hudFrame.def,new V()),d=c.clone().sub(r),l=d.length(),h=g.session.map.raycastProps(r,d.divideScalar(l),l,g.session.world.destroyed,true); return h&&h.prop.half[1]>0.9?l-h.dist:0`), quick = await deep();
      await k.frames(10);
      const r = await deep(), s = await k.state();
      held = Math.min(held, s.dist); worst = Math.max(worst, r); fast = Math.max(fast, quick);
      if (r > 0) { inside++; k.note(`${name}, view ${n1(Math.atan2(s.dir[0], s.dir[2]) * DEG)} deg: ${n2(r)} m deep, camera ${n1(s.dist)} of ${n1(s.set)} m`); await k.shot(`wall-inside-${o(k)}-${i}`); }
    }
  }
  k.check('never behind the wall, all the way round', inside === 0, `${at.kind}, deepest ${n2(worst)} m, ${n2(fast)} m right after a flick, held as close as ${n1(held)} m`);
}];
const o = (k) => k.veh;
const laser = ['laser sets the sight, wheel turned round', async (k) => {
  await k.tap('Shift'); await sleep(1500); await k.slide(0, 14); await sleep(900);
  await k.tap('r'); await sleep(1300); let s = await k.state();
  k.check('the sight is set to what the laser measured', s.range !== null && Math.abs(s.zero - s.range) < 0.01, `measured ${s.range} m, set ${s.zero} m`);
  await k.shot('laser');
  const z = s.zero; await k.wheel(-1); await sleep(80); s = await k.state();
  k.check('wheel up: nearer', s.zero < z && s.zero % 50 === 0, `${z} to ${s.zero} m`);
  await k.wheel(1, 2); await sleep(80); const f = await k.state();
  k.check('wheel down: farther', f.zero === s.zero + 100, `${s.zero} to ${f.zero} m`);
  await k.tap('r'); await sleep(1300); s = await k.state();
  k.check('measuring the same again sets it again', Math.abs(s.zero - s.range) < 0.01, `measured ${s.range} m, set ${s.zero} m`);
  await k.tap('Shift'); await sleep(200);
}];
const hitWhatWasMeasured = ['laser, then the next shot lands there', async (k) => {
  await k.tap('Shift'); await sleep(300);
  const goal = await k.ev(`const {rayHit}=await import('/src/play/sights/rays.ts'),V=v.pos.constructor, m=g.session.map; let best=null; for (let a=0;a<360;a+=2) for (let p=-3;p<3;p+=0.1) { const y=a/57.3,q=p/57.3,d=new V(Math.sin(y)*Math.cos(q),Math.sin(q),Math.cos(y)*Math.cos(q)),from=v.pos.clone(); from.y+=2.3; const t=rayHit(g.session,from,d,2200,v.id).dist; if (t>1100&&t<1700) { const n=m.normal? m.normal(from.x+d.x*t,from.z+d.z*t,new V()):null; const steep=n?-n.dot(d):0; if(!best||steep>best.steep) best={steep,t,d:d.toArray()}; } } if(!best) return null; g.station.lookDir.fromArray(best.d); g.station.seat.settle(v,g.hudFrame.def); return best`);
  if (!goal) { k.check('found ground 1100 to 1700 m away', false); return; }
  await k.until('the gun', `return g.station.lookDir.angleTo(g.camera.getWorldDirection(new v.pos.constructor()))<0.0008`, 15000); await sleep(1500);
  await k.ev(`window.hits=[]; const e0=g.news.tell.bind(g.news); g.news.tell=(e)=>{ if(e.t==='impact'&&e.shell.caliberMm>90) window.hits.push(e.pos); e0(e); }`);
  await k.tap('r'); await sleep(1300); const s = await k.state();
  k.check('measured and set', Math.abs(s.range - goal.t) < 60 && s.zero === s.range, `ground at ${n1(goal.t)} m, measured and set ${s.range} m`);
  await sleep(1500);
  const line = await k.ev(`const {rayHit}=await import('/src/play/sights/rays.ts'),V=v.pos.constructor,o=g.camera.position.clone(),d=g.camera.getWorldDirection(new V()),t=rayHit(g.session,o,d,4000,v.id).dist; return o.addScaledVector(d,t).toArray()`);
  await k.page.mouse.down(); await sleep(60); await k.page.mouse.up(); await k.shot('laser-shot');
  const hit = await k.until('the hit', `return window.hits[0]`, 9000), side = Math.hypot(hit[0] - s.cam[0], hit[2] - s.cam[2]) - Math.hypot(line[0] - s.cam[0], line[2] - s.cam[2]), up = (hit[1] - line[1]);
  const off = (Math.hypot(hit[0] - line[0], hit[1] - line[1], hit[2] - line[2])), mil = angle(...[hit, line].map((p) => { const d = p.map((x, i) => x - s.cam[i]), l = Math.hypot(...d); return d.map((x) => x / l); })) / DEG * 1000;
  k.check('the shot lands under the cross', mil < 1.2, `${n2(mil)} mrad, ${n1(mil * s.range / 1000)} m at ${s.range} m (${n1(side)} m along, ${n1(up)} m up, ${n1(off)} m on the ground)`);
  await k.tap('Shift'); await sleep(200);
}];
const maps = ['map and artillery', async (k) => {
  const mode = () => k.ev(`return window.store.get().mapMode`);
  await k.down('m'); await sleep(120); k.check('M held: map', (await mode()) === 'map'); await k.up('m'); await sleep(120); k.check('let go: gone', (await mode()) === 'off');
  await k.tap('5'); await sleep(200); k.check('5: artillery map stays up', (await mode()) === 'artillery'); await k.shot('artillery-map');
  const had = await k.state(); await k.slide(200, 60); k.check('the mouse moves the cursor, not the gun', angle(had.aim, (await k.state()).aim) < 0.2);
  await k.tap('Escape'); await sleep(250); let s = await k.state(); k.check('Escape closes it and opens no menu', (await mode()) === 'off' && !s.esc, `${await mode()}, menu ${s.esc}`);
  await k.inHand();
  await k.tap('5'); await sleep(100); await k.tap('5'); await sleep(100); k.check('5 again closes it', (await mode()) === 'off');
  await k.tap('5'); await sleep(100); await k.ev(`document.exitPointerLock()`); await sleep(300); s = await k.state();
  k.check('the browser takes the mouse on Escape: map gone, no menu', (await mode()) === 'off' && !s.esc && (s.mouse === 'asking' || s.mouse === 'held'), `${s.mouse}, menu ${s.esc}`);
  await k.inHand();
  await k.ev(`g.setSettings({ grasps: { map: 'toggle' } })`);
  await k.tap('m'); await sleep(300); k.check('as a toggle the map stays', (await mode()) === 'map'); await k.tap('m'); await sleep(100); k.check('and M closes it', (await mode()) === 'off');
  await k.tap('m'); await sleep(80); await k.tap('5'); await sleep(80); k.check('5 on the open map: artillery', (await mode()) === 'artillery'); await k.page.mouse.click(640, 360, { button: 'right' }); await sleep(120); k.check('right mouse closes', (await mode()) === 'off');
  await k.ev(`g.setSettings({ grasps: {} }); window.store.set({ mapMode: 'off' })`);
}];
const grasps = ['hold or toggle', async (k) => {
  await k.ev(`g.setSettings({ grasps: { binoculars: 'toggle', zoom: 'toggle', freeLook: 'toggle', sight: 'hold' } })`);
  const view = async () => (await k.state()).view;
  await k.tap('b'); await sleep(200); k.check('binoculars stay up after a press', (await view()) === 'binocular'); await k.tap('b'); await sleep(200); k.check('and go down at the next', (await view()) === 'chase');
  await k.down('Shift'); await sleep(200); k.check('sight only while held', (await view()) === 'sight'); await k.down('b'); await k.up('b'); await sleep(120); k.check('binoculars from it', (await view()) === 'binocular');
  await k.up('Shift'); await sleep(120); await k.tap('b'); await sleep(150); k.check('sight key gone meanwhile: back outside', (await view()) === 'chase', await view());
  await k.down('Shift'); await sleep(150); await k.up('Shift'); await sleep(900); k.check('let go: outside', (await view()) === 'chase');
  const click = async () => { await k.page.mouse.down({ button: 'right' }); await sleep(40); await k.page.mouse.up({ button: 'right' }); await sleep(500); };
  const f = (await k.state()).fov; await click(); k.check('zoom stays', (await k.state()).fov < f / 2); await click(); k.check('and goes', Math.abs((await k.state()).fov - f) < 1);
  await k.tap('Alt'); await sleep(60); const a = await k.state(); await k.slide(300); const b = await k.state(); k.check('looking around stays', angle(a.dir, b.dir) > 15 && angle(a.aim, b.aim) < 0.3); await k.tap('Alt'); await sleep(900); k.check('and swings back', angle((await k.state()).dir, a.dir) < 1);
  await k.tap('b'); await sleep(100); await k.tap('Escape'); await sleep(200); await (await k.page.$('.esc-nav button')).click(); await k.inHand(); await sleep(200);
  k.check('the menu ends what was switched on', (await view()) === 'chase', await view());
  await k.ev(`g.setSettings({ grasps: {} })`);
}];

const air = [
  ['zoom and looking around in the air', async (k) => {
    for (const view of ['chase', 'cockpit']) {
      if (view === 'cockpit') { await k.tap('c'); await sleep(900); }
      const a = await k.state(); await k.page.mouse.down({ button: 'right' }); await sleep(600); const b = await k.state(); await k.shot(`air-zoom-${view}`);
      const mag = Math.tan(a.fov / 2 / DEG) / Math.tan(b.fov / 2 / DEG);
      k.check(`${view}: right mouse zooms`, b.view === view && mag > 2.4 && mag < 3.1, `${n2(mag)}x`);
      const ring = await k.ev(`return g.station.aimDir.toArray()`); await k.slide(40); const moved = await k.ev(`return g.station.aimDir.toArray()`);
      k.check(`${view}: the mouse still flies while zoomed`, angle(ring, moved) > 0.5, `${n1(angle(ring, moved))} deg`);
      await k.page.mouse.up({ button: 'right' }); await sleep(600);
      const c = await k.ev(`return g.station.aimDir.toArray()`); await k.down('Alt'); await sleep(60); await k.slide(400, 0, 16); const d = await k.state(), e = await k.ev(`return g.station.aimDir.toArray()`); await k.shot(`air-look-${view}`);
      k.check(`${view}: Alt looks around, the course stays`, angle(c, e) < 0.05 && angle(a.dir, d.dir) > 20, `course ${n2(angle(c, e))}, view ${n1(angle(a.dir, d.dir))} deg`);
      await k.up('Alt'); await sleep(1200);
    }
    await k.tap('c'); await sleep(300);
  }],
  ['Q and E are the rudder, F the flaps', async (k) => {
    await k.down('q'); await sleep(60); k.check('Q', (await k.ev(`return g.commands.control.yaw`)) === -1); await k.up('q'); await k.down('e'); await sleep(60); k.check('E', (await k.ev(`return g.commands.control.yaw`)) === 1); await k.up('e');
    k.check('no cruise in the air', (await k.state()).cruise === 0);
    const a = await k.ev(`return v.flapsSet ?? 0`); await k.tap('f'); await sleep(200); const b = await k.ev(`return v.flapsSet ?? 0`); k.check('F moves the flaps on', b !== a, `${a} to ${b}`);
  }],
];
const press = async (page, sel, text) => { await page.waitForSelector(sel); for (const b of await page.$$(sel)) if ((await b.evaluate((x) => x.textContent)) === text) return b.click(); throw new Error(`${sel} ${text}`); };
const pageCases = [
  ['key page', async (k) => {
    const { page } = k, controls = async () => { await press(page, '.menu nav button', 'Settings'); await press(page, '.words button', 'Controls'); };
    const cell = (id, i = 0) => page.$(`li[data-action="${id}"] .slot:nth-of-type(${i + 1}) button`), told = () => page.$eval('.keys-told', (e) => e.innerText);
    const slotOf = async (id, i = 0) => (await page.$$(`li[data-action="${id}"] .slot`))[i].$('button'), text = async (id, i = 0) => (await slotOf(id, i)).evaluate((b) => b.textContent);
    void cell;
    await controls(); await page.waitForSelector('.keys-list li'); await sleep(200); await k.shot('keys-ground');
    await (await slotOf('smoke')).click(); await sleep(60); k.check('asks for a key', /Press a key/.test(await told())); await k.shot('keys-asking');
    await k.tap('r'); await sleep(120); k.check('R is smoke, and says who lost it', (await text('smoke')) === 'R' && /Measure the distance.*lost/.test(await told()), await told()); await k.shot('keys-conflict');
    await k.page.$eval('.keys-told button', (b) => b.click()); await sleep(100); k.check('undo', (await text('smoke')) === 'G' && (await text('range')) === 'R');
    await (await slotOf('smoke')).click(); await k.down('Alt'); await sleep(80); await k.up('Alt'); await sleep(80); k.check('Alt alone is a key', (await text('smoke')) === 'Left Alt' && /Look around/.test(await told()), await told());
    await (await slotOf('scout')).click(); await sleep(60); await page.mouse.click(300, 400, { button: 'middle' }); await sleep(150); k.check('a mouse button', (await text('scout')) === 'Middle mouse' && /in any vehicle.*lost/.test(await told()), await told());
    await (await slotOf('thermal', 1)).click(); await sleep(60); await page.mouse.wheel({ deltaY: -100 }); await sleep(120); k.check('the wheel, as a second key', (await text('thermal', 1)) === 'Wheel up', await told());
    await (await slotOf('left')).click(); await sleep(60); await page.mouse.click(640, 300); await sleep(200); k.check('left mouse, without pressing what lies under it', (await text('left')) === 'Left mouse' && !/Press a key/.test(await told()));
    await (await slotOf('right')).click(); await sleep(60); await k.tap('Escape'); await sleep(120); k.check('Escape cancels and the page stays', (await text('right')) === 'D' && !!(await page.$('.keys-page')));
    await page.$eval('li[data-action="left"] .back-one', (b) => b.click()); await sleep(80); k.check('one row back to default', (await text('left')) === 'A' && (await text('fire')) === '+', await told());
    await page.$eval('li[data-action="fire"] .back-one', (b) => b.click()); await sleep(80); k.check('and the one that lost it', (await text('fire')) === 'Left mouse');
    await page.$$eval('li[data-action="binoculars"] .grasp button', (b) => b[1].click()); await sleep(80);
    const saved = await k.ev(`return localStorage.getItem('hulldown.v1')`); k.check('saved with the settings', /"smoke":\["AltLeft"\]/.test(saved) && /"binoculars":"toggle"/.test(saved));
    await page.reload({ waitUntil: 'load' }); await page.waitForFunction('window.ready === true'); await controls(); await page.waitForSelector('.keys-list li'); k.check('still there after a reload', (await text('smoke')) === 'Left Alt');
    await page.$$eval('.keys-page header label', (l) => l[1].click()); await sleep(150); await k.shot('keys-air'); await page.$$eval('.keys-page header label', (l) => l[2].click()); await sleep(150); await k.shot('keys-common');
    await page.$eval('.keys-page header .btn', (b) => b.click()); await sleep(100); k.check('everything back to default', /"keys":\{"ground":\{\},"air":\{\},"common":\{\}\}/.test(await k.ev(`return localStorage.getItem('hulldown.v1')`)));
    await k.tap('Escape'); await sleep(150); k.check('Escape leaves the page', !!(await page.$('.menu')));
  }],
  ['old saved settings keep loading', async (k) => {
    await k.ev(`localStorage.setItem('hulldown.v1', JSON.stringify({ callsign: 'Oldie', settings: { master: 0.3, fov: 70, keys: 5, grasps: { sight: 'x', zoom: 'toggle' }, reverse: 'up' } }))`);
    await k.page.reload({ waitUntil: 'load' }); await k.page.waitForFunction('window.ready === true');
    const s = await k.page.evaluate(async () => (await import('/src/play/store.ts')).store.get().settings);
    k.check('kept and filled up', s.master === 0.3 && s.fov === 70 && s.reverse === 'nose' && JSON.stringify(s.grasps) === '{"zoom":"toggle"}' && JSON.stringify(s.keys) === '{"ground":{},"air":{},"common":{}}', JSON.stringify([s.grasps, s.keys, s.reverse]));
  }],
];
const inBattle = ['a changed key works at once, also from the Escape menu', async (k) => {
  await k.tap('Escape'); await k.page.waitForSelector('.esc-nav');
  await press(k.page, '.esc-nav button', 'Settings'); await press(k.page, '.esc .words button', 'Controls');
  await k.page.waitForSelector('.keys-list li'); await sleep(200); await k.shot('keys-in-battle');
  await (await (await k.page.$$('li[data-action="gearUp"] .slot'))[0].$('button')).click(); await sleep(60); await k.tap('Escape'); await sleep(100);
  k.check('Escape while asked closes neither page nor menu', !!(await k.page.$('.esc .keys-page')));
  await (await (await k.page.$$('li[data-action="gearUp"] .slot'))[0].$('button')).click(); await sleep(60); await k.page.mouse.click(700, 400, { button: 'back' }).catch(() => k.tap('u')); await sleep(200);
  const code = await k.ev(`return window.store.get().settings.keys.ground.gearUp?.[0]`); k.note(`gearUp is ${code}`);
  await k.tap('Escape'); await sleep(80); await k.tap('Escape'); await sleep(200); await k.inHand();
  if (code === 'Mouse3') { await k.page.mouse.click(640, 360, { button: 'back' }); } else await k.tap('u');
  await sleep(100); k.check('the new key drives', (await k.state()).cruise === 1, code); await k.tap('e'); await sleep(80); k.check('the old one no longer', (await k.state()).cruise === 1);
  await k.tap('q'); await k.ev(`g.setSettings({ keys: { ground: {}, air: {}, common: {} } })`);
}];

const online = [['cruise with the menu open, online', async (k) => {
  const speed = async () => (await k.state()).u;
  for (let i = 0; i < 4; i++) { await k.tap('e'); await sleep(50); }
  await k.until('driving', `return v.vel.length() > 3`, 9000);
  await k.tap('Escape'); await k.page.waitForSelector('.esc-nav'); await sleep(2500);
  let s = await k.state(); k.check('the menu is up and the tank drives on', s.esc && s.cruise === 4 && s.throttle === 1 && s.u > 3, `${n1(s.u * 3.6)} km/h`);
  await k.ev(`g.input.touched -= 18500`); await sleep(2600); s = await k.state();
  k.check('20 s without a touch: it stops by itself', s.cruise === 0 && s.throttle === 0, `cruise ${s.cruise}`);
  await k.until('standing', `return v.vel.length() < 0.3`, 12000); k.check('it stands', true);
  await (await k.page.$('.esc-nav button')).click(); await k.inHand(); await sleep(300);
  k.check('and does not start again after the menu', (await k.state()).throttle === 0 && Math.abs(await speed()) < 0.4);
  await k.tap('e'); await k.tap('e'); await sleep(1500);
  await k.ev(`document.hasFocus=()=>false; dispatchEvent(new Event('blur'))`); await sleep(1500); s = await k.state();
  k.check('another window in front: it drives on for the same while', s.esc && s.cruise === 2 && s.u > 1, `${n1(s.u * 3.6)} km/h`);
  await k.ev(`g.input.touched -= 19000`); await sleep(1500); k.check('and stops', (await k.state()).cruise === 0);
  await k.ev(`delete document.hasFocus; dispatchEvent(new Event('focus'))`); await sleep(1200); await (await k.page.$('.esc-nav button')).click(); await k.inHand();
  await k.tap('e'); await sleep(200); await k.ev(`g.input.touched -= 58500`); await sleep(400); k.check('with the mouse in hand it holds longer', (await k.state()).cruise === 1); await sleep(1600); k.check('a minute without a touch ends it', (await k.state()).cruise === 0);
}]];
const PARTS = {
  ground: () => run('centauro, wheels', { era: 'modern', veh: 'centauro' }, [zoom, lookAround, laser, hitWhatWasMeasured, cruise, reverse('nose', true), reverse('car', false)]),
  tracks: () => run('t34_85, tracks', { era: 'ww2', veh: 't34_85' }, [grasps, maps, inBattle, reverse('nose', true), reverse('car', false)]),
  wheel: () => Promise.all([run('kv2', { era: 'ww2', veh: 'kv2' }, [['near and far', (k) => { k.veh = 'kv2'; return wheel[1](k); }], walls]), run('bmp2m', { era: 'modern', veh: 'bmp2m' }, [['near and far', (k) => { k.veh = 'bmp2m'; return wheel[1](k); }], walls])]),
  air: () => run('p51d', { era: 'ww2', veh: 'p51d', point: 'air' }, air),
  page: () => run('menu', {}, pageCases),
  online: () => run('online', { era: 'ww2', veh: 't34_85', online: true }, online),
};
await Promise.all(parts.map((p) => PARTS[p]()));
vite?.kill();
server?.kill();
console.log(failed ? `${failed} failed` : 'all good');
process.exit(failed ? 1 : 0);
