// Flies bombing runs and drops the nuclear bomb in a real browser, checks the views and takes pictures: node tools/e2e-strike.mjs [--port 5316] [--out dir] [--only sight,cam,nuke] [--weather golden] [--map valley]
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { slot } from './slots.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const port = Number(opt('port', 5316)), OUT = opt('out', join(tmpdir(), 'dpoint-strike')), base = `http://localhost:${port}`;
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), up = () => fetch(base).then(() => true, () => false);
let vite = null, failed = 0;
if (!(await up())) {
  vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(port), '--strictPort'], { stdio: 'ignore', windowsHide: true, env: { ...process.env, STILL: '1' } });
  process.once('exit', () => vite.kill());
  for (let i = 0; i < 80 && !(await up()); i++) await sleep(250);
}

async function play(name, query, run) {
  await slot('browser', 2);
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 240000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--force_high_performance_gpu', '--autoplay-policy=no-user-gesture-required'] });
  const log = [`== ${name}`], check = (what, ok, detail = '') => { if (!ok) failed++; log.push(`${ok ? 'ok  ' : 'FAIL'} ${what}  ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`); };
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1600, height: 900 });
    let broken = null;
    const crashed = new Promise((_, no) => { broken = no; });
    crashed.catch(() => {});
    page.on('pageerror', (e) => { const code = /\/src\//.test(e.stack ?? ''); log.push(`${code ? 'PAGE ERROR' : 'asset'} ${e.stack ?? e.message}`); if (code) broken(new Error('page error')); });
    page.on('console', (m) => { if (m.type() === 'error') log.push('console ' + m.text().slice(0, 300)); });
    const ev = (code) => page.evaluate(`(()=>{const g=window.game,s=g.session,w=s?.world,v=g.vehicle;${code}})()`);
    const shot = (file) => page.screenshot({ path: join(OUT, `${file}.png`) });
    const until = async (what, code, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(`return !!(${code})`)) return true; await sleep(40); } await shot(`stuck-${name.split(',')[0].replace(/\W+/g, '-')}`); throw new Error(`waited in vain for ${what}`); };
    await Promise.race([crashed, (async () => {
      await page.goto(`${base}/?auto=solo&map=${opt('map', 'valley')}&weather=${opt('weather', 'golden')}&seed=7&${query}`, { waitUntil: 'load' });
      await page.waitForFunction('window.ready === true', { timeout: 150000 });
      await until('the aircraft', 'v && g.hudFrame', 20000);
      await run({ page, ev, until, check, shot });
    })()]);
  } catch (e) { failed++; log.push('STOPPED ' + e.message); }
  await browser.close();
  console.log(log.join('\n'));
}
const AIRBORNE = (x, y, z, ms, yaw = 0) => `s.smoother.restore(); if (w.phase==='warmup') w.clock=0; v.pos.set(${x},${y},${z}); v.quat.set(0,Math.sin(${yaw}/2),0,Math.cos(${yaw}/2)); v.vel.set(Math.sin(${yaw})*${ms},0,Math.cos(${yaw})*${ms}); g.station.pilot.reset(v); g.station.aimDir.set(Math.sin(${yaw}),0,Math.cos(${yaw}));`;

const runs = {
  sight: () => play('bombsight and bomb camera, B-29', 'era=ww2&veh=b29&bots=4&q=high', async ({ ev, until, check, shot }) => {
    await ev(`${AIRBORNE(-200, 1500, -2600, 115)} g.input.onPress('ShiftLeft',false);`);
    await until('the bombsight', `g.station.view==='bombsight' && g.hudFrame.bomb`);
    await sleep(1500);
    await shot('sight-open');
    const down = await ev(`const V=g.camera.position.constructor; return g.camera.getWorldDirection(new V()).y`);
    check('looks straight down', down < -0.9999, down.toFixed(5));
    await ev(`g.input.dx=70; g.input.dy=-420;`);
    await sleep(700);
    await shot('sight-marked');
    const goal = await ev(`return g.station.bombsight.mark.toArray()`), alt = await ev(`return v.pos.y`);
    await until('the mark to come under the cross', `g.station.bombsight.marked && Math.hypot(g.station.bombsight.hit.x-g.station.bombsight.mark.x,g.station.bombsight.hit.z-g.station.bombsight.mark.z)<20`, 40000);
    await ev(`g.input.held.add('Space')`); await sleep(120);
    await shot('sight-drop');
    await ev(`g.input.held.delete('Space'); window.hits=[]; const e0=g.news.tell.bind(g.news); g.news.tell=(e)=>{ if(e.t==='explosion'&&e.tntKg>50) window.hits.push([e.pos[0],e.pos[2]]); e0(e); };`);
    check('stays level', Math.abs((await ev(`return v.pos.y`)) - alt) < 40, `${((await ev(`return v.pos.y`)) - alt).toFixed(0)} m`);
    await sleep(600);
    await ev(`g.input.held.add('KeyV')`); await sleep(500);
    check('bomb camera is on', (await ev(`return g.station.view`)) === 'bombcam');
    await shot('cam-start');
    await until('half the fall', `g.hudFrame.bomb && g.hudFrame.bomb.fallS<8`, 30000); await shot('cam-fall');
    await until('the last second', `g.hudFrame.bomb && g.hudFrame.bomb.fallS<0.8`, 30000); await shot('cam-close');
    await until('the hit', `window.hits.length>0`, 10000); await sleep(150); await shot('cam-hit');
    await sleep(1400); await shot('cam-after');
    await sleep(1500);
    const hits = await ev(`return window.hits`), mid = hits.reduce((a, h) => [a[0] + h[0] / hits.length, a[1] + h[1] / hits.length], [0, 0]);
    check('middle of the stick on the mark', Math.hypot(mid[0] - goal[0], mid[1] - goal[2]) < 45, `${hits.length} bombs, ${Math.hypot(mid[0] - goal[0], mid[1] - goal[2]).toFixed(0)} m off`);
    await ev(`g.input.held.delete('KeyV')`); await sleep(150);
    check('release returns to the bombsight', (await ev(`return g.station.view`)) === 'bombsight', await ev(`return g.station.view`));
    await ev(`g.input.onPress('KeyC',false)`); await sleep(400); await shot('cockpit-after');
    check('aircraft is well', await ev(`return !!v && v.alive && Math.abs(v.vel.y)<8`));
  }),
  cam: () => play('bomb camera with rockets and a bomb, P-51', 'era=ww2&veh=p51d&bots=4&q=high', async ({ ev, until, check, shot }) => {
    const weapon = (kind) => `const wi=g.hudFrame.def.weapons.findIndex(w=>w.kind==='${kind}'); s.act({t:0,type:'selectWeapon',weapon:wi});`;
    await ev(`${AIRBORNE(0, 700, -1500, 140)} g.station.aimDir.set(0,-0.42,0.9).normalize(); ${weapon('rockets')}`);
    await sleep(1800);
    await ev(`g.input.held.add('Space')`); await sleep(120); await ev(`g.input.held.delete('Space'); g.input.held.add('KeyV')`);
    await sleep(250); await shot('rocket-start');
    await until('rocket hit', `g.hudFrame.bomb && g.hudFrame.bomb.fallS===0`, 20000); await sleep(120); await shot('rocket-hit');
    await until('the view to come back by itself', `g.station.view==='chase'`, 8000);
    check('pulled out', await ev(`return v.alive && v.pos.y - s.map.height(v.pos.x,v.pos.z) > 60`), `${await ev(`return (v.pos.y - s.map.height(v.pos.x,v.pos.z)).toFixed(0)`)} m up`);
    await ev(`g.input.held.delete('KeyV')`); await sleep(300); await shot('back-in-chase');
    await ev(`${weapon('bombs')} ${AIRBORNE(0, 900, -1500, 150)}`); await sleep(300);
    await ev(`g.input.held.add('Space')`); await sleep(100); await ev(`g.input.held.delete('Space')`); await sleep(100); await ev(`g.input.held.add('KeyV')`); await sleep(700);
    await shot('bomb-early');
    await ev(`g.input.held.delete('KeyV')`); await sleep(60);
    check('release returns at once', (await ev(`return g.station.view`)) === 'chase');
  }),
};
const bomber = async ({ ev, until, check }) => {
  await ev(`const b=[...w.players.values()].find(p=>p.bot&&p.team==='red'); if (w.phase==='warmup') w.clock=0; b.nukeReady=true; b.sp=9000; const old=b.vehicleId!==null&&w.vehicles.get(b.vehicleId); if(old) s.sim.act(b.id,{type:'bail'}); window.bomber=b.id;`);
  await sleep(300);
  await ev(`const p=w.players.get(window.bomber); p.respawnAt=0; window.err=s.sim.spawn(p.id,'b2',{point:'air',nuke:true});`);
  check('bomber is up', (await ev(`return window.err`)) === null, String(await ev(`return window.err`)));
  await ev(`const p=w.players.get(window.bomber), b=w.vehicles.get(p.vehicleId), z=s.map.zones[1]; s.smoother.restore(); b.pos.set(z.x+150,1500,z.z-300); b.vel.set(0,0,150); s.sim.act(p.id,{type:'selectWeapon',weapon:b.weapons.findIndex(x=>x.ammo.length===1&&x.ammo[0]===1)}); let on=false; window.hold=setInterval(()=>{const i=s.sim.c.inputs.get(p.id); on=!on; if(i) i.fireSecondary=on;},60);`);
  await until('the release', `[...w.shells.values()].some(x=>x.def.type==='NUKE')`, 15000);
  await sleep(600);
};
const hurry = (ev) => ev(`s.smoother.restore(); for (const x of w.shells.values()) if (x.def.type==='NUKE') x.pos.y=s.map.height(x.pos.x,x.pos.z)+190; clearInterval(window.hold);`);
runs.nuke = () => play('nuke view', 'era=modern&veh=m1a2&bots=8&q=high', async (t) => {
  const { ev, until, check, shot } = t;
  await bomber(t);
  await shot('nuke-warning');
  await hurry(ev);
  await until('the flash', `g.station.view==='nuke'`);
  for (const [at, file] of [[0.25, 'nuke-00'], [1.2, 'nuke-01'], [3, 'nuke-03'], [4.4, 'nuke-04'], [7, 'nuke-07'], [10, 'nuke-10'], [13, 'nuke-13']]) { await until(`second ${at}`, `g.life.nuke.t>=${at}`); if (at === 13) check('still filming', await ev(`return g.life.filming`)); await shot(file); }
  await until('the results', `g.life.filming===false`); await sleep(900); await shot('nuke-results');
  check('view stays on the cloud behind the results', (await ev(`return g.station.view`)) === 'nuke');
});
const elsewhere = (name, away, there) => () => play(`nuke while ${name}`, 'era=modern&veh=m1a2&bots=8&q=medium', async (t) => {
  const { page, ev, until, check, shot } = t;
  await ev(away);
  await until(name, there);
  await bomber(t);
  const said = await page.evaluate(() => document.body.innerText);
  check('is told that the bomb falls', /nuclear bomb/i.test(said) || await ev(`return g.station.view!=='nuke' && g.hudOverlay.feeds.nuke?.stage==='released'`));
  await shot(`${name}-warning`);
  await hurry(ev);
  await until('the flash', `g.station.view==='nuke'`);
  await until('second 5', `g.life.nuke.t>=5`);
  check('sees the cloud with nothing in front of it', await page.evaluate(() => !document.querySelector('main.deploy, .esc, [class*="esc-"]')));
  await shot(`${name}-cloud`);
  await until('the results', `g.life.filming===false`);
  await sleep(500);
  check('then the results', /Defeat|Victory/i.test(await page.evaluate(() => document.body.innerText)));
});
runs.choosing = elsewhere('choosing', `s.act({type:'bail'});`, `!v && document.querySelector('html:not([data-rehearsal]) main.deploy')`);
runs.dead = elsewhere('dead', `window.lose=setInterval(()=>{ if ([...w.shells.values()].some(x=>x.def.type==='NUKE')) { clearInterval(window.lose); s.act({type:'bail'}); } },30);`, `v`);
runs.menu = elsewhere('menu', `s.mode='online'; g.overlays.openMenu();`, `/Resume|Settings/i.test(document.body.innerText)`);
const only = opt('only', 'sight,cam,nuke,choosing,dead,menu').split(',');
await Promise.all(only.map((k) => runs[k]()));
vite?.kill();
console.log(failed ? `${failed} failed` : 'all ok');
process.exit(failed ? 1 : 0);
