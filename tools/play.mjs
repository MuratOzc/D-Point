// A bot flies or drives the player's seat in a real browser: node tools/play.mjs "era=ww2&veh=t34_85&bots=10&seed=7&q=high" out/prefix 200 20 [mix|chase|sight|cockpit] [1600x900]   (PORT=5173, needs a running dev client)
import puppeteer from 'puppeteer-core';
import { slot } from './slots.mjs';
const [q, out, secs, every, mode='mix', size='1600x900'] = process.argv.slice(2);
const [w,h]=size.split('x').map(Number);
await slot('browser', 2);
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 240000, args: ['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist','--mute-audio','--force_high_performance_gpu','--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage(); await page.setViewport({ width: w, height: h });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.stack ?? e.message));
page.on('console', (m) => { if (m.type()==='error') console.log('ERR', m.text().slice(0, 600)); });
await page.goto(`http://localhost:${process.env.PORT ?? 5173}/?auto=solo&${q}`, { waitUntil: 'load' });
await page.waitForFunction('window.ready === true', { timeout: 120000 });
console.log('eval', JSON.stringify(await page.evaluate(`(async()=>{
 const {BotBrain}=await import('/src/battle/bots/index.ts'); const g=window.game,s=g.session; window.ft=[];
 const b=new BotBrain(s.localPlayerId,'veteran',5); let acc=0,last={input:null};
  g.commands.build=(v,dt)=>{ acc+=dt; if(!last.input||acc>0.05){ last=b.think(s.sim,acc); acc=0; for(const a of last.actions) s.act(a);} const i=last.input; g.commands.throttle=i.throttle; g.station.seat.zeroM=i.zeroM??0; g.station.lookDir.lerp(i.aim,0.12).normalize(); g.station.aimDir.copy(i.aim); return i; };
 let p=performance.now(); const tick=()=>{const n=performance.now(); window.ft.push(n-p); p=n; requestAnimationFrame(tick)}; requestAnimationFrame(tick);
 return {keys:Object.keys(s)};})()`)));
const n = Math.floor(secs/every);
for (let i=0;i<n;i++){
  await new Promise(r=>setTimeout(r,every*1000));
  const st = await page.evaluate(`(()=>{const g=window.game,s=g.session,v=g.vehicle; const md='${mode}'; 
   if(v){ const air=(v.vel.length()>40||v.pos.y>200); g.station.view = md==='mix' ? (air?(${i}%2?'cockpit':'chase'):(${i}%2?'sight':'chase')) : md; }
   const a=window.ft.splice(0).sort((x,y)=>x-y), w=s.world; const st=[...w.vehicles.values()].filter(x=>x.alive).length;
   return {t:+w.time.toFixed(0),view:g.station.view,spd:v?+(v.vel.length()*3.6).toFixed(0):null,alive:st,wrecks:w.vehicles.size-st,p50:a[a.length>>1],p99:a[(a.length*0.99)|0],max:a.at(-1),tickets:w.tickets,score:w.players.get(s.localPlayerId).score,k:w.players.get(s.localPlayerId).kills}})()`);
  await new Promise(r=>setTimeout(r,200));
  await page.screenshot({ path: `${out}-${i}.png` });
  console.log(i, JSON.stringify(st));
}
await browser.close();
