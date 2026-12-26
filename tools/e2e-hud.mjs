// Pictures of the battle screen: one battle per scene, many vehicles, views and window sizes in it.
// node tools/e2e-hud.mjs <plan.mjs> <out dir> [--port 5411] [--only name]   The plan exports `scenes: [{ query, steps: [{ name, size?, take?, js?, wait? }] }]`.
// `take` puts the player into another vehicle; `js` runs in the page with g (game), s (session), v (own vehicle), store.
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';
import { slot } from './slots.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args.splice(i, 2)[1]; };
const port = Number(opt('port', 5411)), only = opt('only', null), [plan, out = '.'] = args, base = `http://localhost:${port}`;
const { scenes } = await import(pathToFileURL(resolve(plan)).href);
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await slot('browser', 2);
// Without watching: files saved while the pictures are taken must not reload the page.
const vite = await (await createServer({ logLevel: 'error', server: { port, strictPort: true, hmr: false, watch: null } })).listen();
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 240000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--force_high_performance_gpu', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] });
let errors = 0;
async function run({ query, steps, name = query }) {
  const page = await browser.newPage();
  const broken = new Promise((_, no) => page.on('pageerror', (e) => { errors++; console.log(name, 'PAGE ERROR', e.stack ?? e.message); no(e); }));
  broken.catch(() => {});
  page.on('console', (m) => { if (m.type() === 'error') console.log(name, m.text().slice(0, 400)); });
  await page.setViewport({ width: 1600, height: 900 });
  await page.goto(`${base}/?auto=solo&${query}`, { waitUntil: 'load', timeout: 90000 });
  await Promise.race([page.waitForFunction('window.ready === true', { timeout: 100000 }), broken]);
  let size = '1600x900';
  for (const q of steps) {
    if (q.size && q.size !== size) { size = q.size; const [width, height] = size.split('x').map(Number); await page.setViewport({ width, height }); }
    const said = await page.evaluate(async (take, js) => {
      const { store } = await import('/src/play/store.ts'), g = window.game, s = g.session, me = s.world.players.get(s.localPlayerId), wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const own = () => s.world.vehicles.get(me.vehicleId);
      if (take) {
        if (own()?.alive) { s.act({ type: 'bail' }); await wait(200); }
        Object.assign(me, { sp: 3000, respawnAt: 0, nukeReady: !!take.nuke });
        store.set({ screen: 'deploy' });
        for (let i = 0, err = 'x'; err && i < 20; i++) { me.respawnAt = 0; err = g.spawn(take.id, { point: 'air', ...take }); if (err) await wait(150); if (i === 19) return err; }
        await wait(700);
      }
      return js ? await new Function('g', 's', 'v', 'me', 'store', 'wait', `return (async () => { ${js} })()`)(g, s, own(), me, store, wait) ?? null : null;
    }, q.take ?? null, q.js ?? null);
    if (said) console.log(name, q.name, JSON.stringify(said));
    if (!q.name) continue;
    await sleep(q.wait ?? 350);
    await page.screenshot({ path: join(out, `${q.name}.png`) });
  }
  await page.close();
}
const list = scenes.filter((x) => !only || (x.name ?? x.query).includes(only));
await Promise.all(list.map((x) => run(x).catch((e) => { errors++; console.log(x.name ?? x.query, 'FAILED', e.message.slice(0, 500)); })));
await browser.close();
await vite.close();
process.exit(errors ? 1 : 0);
