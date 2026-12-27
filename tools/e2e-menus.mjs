// The whole way through the game, a desktop and a phone side by side, with a picture of every step:
// node tools/e2e-menus.mjs tank|late|solo|drive [--port 8790] [--out dir] [--dist <build>]. A minute or two each; the parts stand alone.
import { DESK, GAME, OUT, Player, WEB, check, closeBrowser, failures, field, note, openWeb, order, poll, probe, sleep, slowLine, startServer } from './e2e/kit.mjs';

const parts = { tank, late, solo, drive }, part = process.argv[2], a = new Player('Ashdown'), b = new Player('Birch'), both = [a, b];
if (!parts[part]) throw new Error(`the parts are ${Object.keys(parts).join(', ')}`);
a.view = { width: 1920, height: 1080 };
let n = 0;
const line = slowLine(), all = (f) => Promise.all(both.map(f)), num = () => String(++n).padStart(2, '0');
const pic = async (name, who = both) => { const at = num(); for (const p of who) await p.shot(`${part}-${at}-${name}-${p.phone ? 'phone' : 'desk'}`); };
const step = async (name, f) => { const t = Date.now(); try { await f(); console.log(`-- ${name}, ${((Date.now() - t) / 1000).toFixed(1)} s`); } catch (e) { check(name, false, e.message); await pic(`FAIL-${name.replace(/\W+/g, '-')}`).catch(() => {}); throw e; } };
const seen = (p, sel, ms = 20_000) => p.page.waitForSelector(sel, { timeout: ms }), gone = (p, sel) => p.page.waitForFunction((s) => !document.querySelector(s), { timeout: 20_000 }, sel);
const teamOf = async (p) => { const s = await p.state(); return s.players.find((x) => x.name === p.name)?.team; };
const lobbyOf = (p) => p.eval(() => JSON.parse(sessionStorage.getItem('hulldown.seat')).lobby);
const alive = (p) => p.eval(() => !!window.qa.me()?.alive);

async function tank() {
  let id = '';
  await step('main menu and a name', async () => {
    await pic('main');
    await all((p) => p.goOnline());
    const tiles = await a.tiles();
    check('six battles, each starts when somebody joins', tiles.length === 6 && tiles.every((t) => t.text.includes('Starts when you join')), tiles.map((t) => t.text).join(' | '));
    await sleep(600);
    await pic('online');
  });
  await step('into the same battle', async () => {
    id = (await a.tiles()).find((t) => /^6 v 6/.test(t.text)).id;
    for (const p of both) await p.pick(id);
    await all((p) => p.board());
    await all((p) => seen(p, '.s-loading'));
    await pic('loading');
    await all((p) => seen(p, '.s-teams', 90_000));
    const { phase, clock } = await a.eval(() => window.game.session.world);
    check('the first one to have loaded gets the whole time before a battle of six', phase === 'warmup' && clock <= 20, `${phase} ${clock.toFixed(1)}`);
    check('the sides are countries', /Join (Germany|Allies)/.test(await a.text('.s-teams')), await a.text('.s-teams'));
    await pic('teams');
  });
  await step('side, vehicle, start and into the battle', async () => {
    await a.side(0);
    await b.side(1);
    for (const p of both) await p.pick(await p.page.$('[data-k="v-tiger1"]') ? 'v-tiger1' : 'v-t34_85');
    await sleep(1200);
    await pic('vehicle');
    for (const p of both) { await p.board('Select'); await seen(p, '.s-where'); }
    await sleep(900);
    await pic('where');
    await all((p) => p.board('Deploy'));
    await all((p) => gone(p, DESK));
    await poll('both in a tank', async () => (await all(alive)).every(Boolean), 10_000);
    await sleep(1500);
    await pic('deployed');
    await poll('the battle', async () => (await a.state()).phase === 'battle', 40_000);
  });
  await step('fight, kill and own loss', async () => {
    await all((p) => p.hold('KeyW'));
    await sleep(1500);
    check('both drive', (await all((p) => p.state())).every((s) => s.vehicle.speed > 1));
    await pic('drive');
    await all((p) => p.hold());
    const spot = await field(a, 160);
    if (!spot) throw new Error('no clear field of fire');
    await order(id, { player: a.name, at: [...spot.a, spot.yaw] });
    await order(id, { player: b.name, at: [...spot.b, spot.yaw + Math.PI / 2] });
    await sleep(1200);
    const foe = (await b.state()).vehicle.id;
    await a.eval((v) => { window.qa.target = v; window.qa.fire = true; }, foe);
    await poll('a hit', async () => (await a.events('hit')).some((e) => e.victim === foe), 40_000, 40);
    await sleep(1100);
    await pic('hit');
    await poll('the kill', async () => (await a.events('kill')).some((e) => e.victim === foe), 90_000, 40);
    await a.eval(() => { window.qa.fire = false; window.qa.target = null; window.game.input.held.clear(); });
    await sleep(500);
    await pic('kill');
    await sleep(2200);
    await pic('killcam', [b]);
  });
  await step('back to Vehicle, watching, and deploying again', async () => {
    await order(id, { player: b.name, sp: 3000 });
    await seen(b, '.s-vehicle', 30_000);
    await sleep(500);
    await pic('vehicle-again', [b]);
    await b.pick('back');
    await seen(b, '.s-watch');
    await sleep(1200);
    await pic('watch', [b]);
    await b.board('Choose vehicle');
    await b.board('Select');
    await seen(b, '.s-where');
    await b.board('Deploy');
    await poll('alive again', () => alive(b), 15_000);
    await gone(b, '.scr');
    await sleep(2500);
  });
  await step('pause, leave the vehicle, the table', async () => {
    await a.menu();
    if (await a.eval(() => !!window.qa.me()?.alive)) await seen(a, '[data-k="wreck"]');
    await b.page.touchscreen.tap(883, 32);
    await seen(b, '.s-pause');
    await sleep(500);
    await pic('pause');
    await all((p) => p.pick('resume'));
    await all((p) => gone(p, '.s-pause'));
    await a.page.bringToFront();
    await a.page.keyboard.down('Tab');
    await seen(a, '.scores');
    await sleep(300);
    await pic('table', [a]);
    await a.page.keyboard.up('Tab');
    await sleep(200);
    if (await a.page.$('.scores')) await a.page.keyboard.press('Tab');
    await gone(a, '.scores');
  });
  await step('the end, a vote and the next map', async () => {
    const before = await a.state();
    await order(id, { tickets: { blue: before.team === 'blue' ? 50 : 0, red: before.team === 'red' ? 50 : 0 } });
    await all((p) => seen(p, '.s-end'));
    await pic('verdict');
    await all((p) => seen(p, '.s-end .nx'));
    await sleep(700);
    const maps = await a.eval(() => [...document.querySelectorAll('.nx')].map((e) => e.dataset.k));
    check('three maps to choose from', maps.length === 3, maps.join(', '));
    for (const p of both) { await p.pick(maps[1]); await p.board('Vote'); }
    await poll('two dots', () => a.eval((k) => document.querySelectorAll(`[data-k="${k}"] .dots i`).length === 2, maps[1]));
    await pic('end');
    await all((p) => p.page.waitForFunction((m, d) => document.querySelector(d) && window.game.session?.match > m, { timeout: 120_000 }, before.match, DESK));
    check('the chosen map', await a.eval(() => window.game.session.world.mapId) === maps[1].slice(2));
    await sleep(1200);
    await pic('next-map');
  });
  await step('the other side as long as it is open', async () => {
    const was = await teamOf(b);
    await b.pick('back');
    await seen(b, '.s-teams');
    await sleep(500);
    await pic('change-side', [b]);
    await b.side(await b.eval(() => (document.querySelector('.h0 .cnt.us') ? 1 : 0)));
    await poll('the other side', async () => await teamOf(b) !== was, 5000);
    check('the side is changed', true);
    await a.leave();
  });
}

async function late() {
  let id = '';
  await step('one plays, with aircraft', async () => {
    await a.goOnline();
    id = (await a.tiles()).find((t) => /^12 v 12/.test(t.text)).id;
    await a.pick(id);
    await a.board();
    await seen(a, '.s-teams', 90_000);
    await a.side(0);
    await order(id, { player: a.name, sp: 5000 });
    await order(id, { clock: 3 });
    await sleep(600);
    await a.pick('v-p51d').catch(async () => { await a.pick('v-bf109k'); });
    await sleep(1200);
    await pic('vehicle-plane', [a]);
    await a.board('Select');
    await seen(a, '.s-where');
    await sleep(800);
    await pic('where-plane', [a]);
    await a.board('Deploy');
    await gone(a, DESK);
    await sleep(2500);
    await pic('plane', [a]);
    check('it flies', (await a.state()).vehicle.speed > 60);
  });
  let link = '';
  await step('the invite link', async () => {
    await a.eval(() => { document.execCommand = () => { window.copied = document.querySelector('textarea').value; return true; }; });
    await a.menu();
    await a.pick('invite');
    link = await a.eval(() => window.copied);
    check('the link names battle and sender', /\/\?join=[\w-]+&by=p\d+$/.test(link), link.replace(/^.*\/\?/, ''));
    await a.pick('resume');
    await b.page.goto(`http://127.0.0.1:${WEB}/${new URL(link).search}`, { waitUntil: 'load' });
    await b.page.waitForFunction('window.ready === true');
    await b.eval(probe);
    await seen(b, '.s-invited');
    await sleep(500);
    await pic('invited', [b]);
    await b.board('Join the battle');
    if (await b.page.$('.name.edit input')) { await b.page.keyboard.type(b.name); await b.page.keyboard.press('Enter'); }
    await seen(b, DESK, 90_000);
    check('late, on the side of the friend', await teamOf(b) === await teamOf(a));
  });
  await step('taking over a bot', async () => {
    await sleep(500);
    if (await b.page.$('.s-teams')) await b.side(0);
    await b.pick('source-bot');
    await poll('bots with a vehicle', () => b.eval(() => document.querySelectorAll('.bots .car-card').length > 0), 40_000);
    await sleep(900);
    await pic('bots', [b]);
    await b.board('Take over');
    await gone(b, DESK);
    await poll('in the vehicle of the bot', () => alive(b), 10_000);
    await sleep(1200);
    await pic('taken', [b]);
  });
  await step('a plane on the phone', async () => {
    const into = await b.eval(() => { const { world, localPlayerId } = window.game.session; return world.blocs?.[world.players.get(localPlayerId).team] === 'germany' ? 'bf109k' : 'p51d'; });
    await order(id, { player: b.name, into });
    await poll('the plane', async () => (await b.state()).vehicle?.def === into, 10_000);
    await sleep(1800);
    await pic('plane', [b]);
  });
  await step('a reload keeps the seat', async () => {
    const was = (await b.state()).me;
    await b.page.reload({ waitUntil: 'load' });
    await b.page.waitForFunction('window.ready === true');
    await b.eval(probe);
    await poll('back in the battle', async () => (await b.state())?.vehicle?.alive, 60_000);
    check('the same place', (await b.state()).me === was);
    await a.leave();
  });
}

async function solo() {
  await step('solo: map, sides and start', async () => {
    for (const p of both) {
      await p.pick('solo');
      if (await p.page.waitForSelector('.name.edit input', { timeout: 1500 }).catch(() => null)) { await p.page.keyboard.type(p.name); await p.page.keyboard.press('Enter'); }
      await seen(p, '.s-solo');
    }
    await sleep(900);
    await pic('solo');
    await all((p) => p.pick('map-desert'));
    await sleep(700);
    for (const p of both) { await p.board(); await seen(p, '.s-loading'); }
    await sleep(500);
    await pic('loading');
    await all((p) => seen(p, DESK, 90_000));
    await sleep(700);
    await pic('sides');
    for (const p of both) if (await p.page.$('.s-teams')) await p.side(1);
    await sleep(900);
    await pic('vehicle');
    await a.deploy('tiger1', 1).catch(() => a.deploy('t34_85', 1));
    await b.board('Select');
    await b.board('Deploy');
    await all((p) => gone(p, DESK));
    await sleep(1500);
    await pic('battle');
  });
  await step('the pause holds the battle', async () => {
    await a.menu();
    const t = (await a.state()).time;
    await sleep(700);
    check('time stands still', (await a.state()).time === t);
    await a.pick('settings');
    await seen(a, '.s-settings');
    await sleep(400);
    await pic('settings', [a]);
    await a.pick('back');
    await seen(a, '.s-pause');
    await sleep(1500);
    await a.pick('wreck');
    await poll('out of the vehicle', async () => !await alive(a));
    await seen(a, '.s-watch, .s-vehicle', 30_000);
    await a.leave();
  });
}

async function drive() {
  await step('test drive and back', async () => {
    for (const p of both) await p.pick('vehicles');
    await all((p) => seen(p, '.s-vehicles'));
    await sleep(2500);
    await pic('vehicles');
    for (const p of both) {
      await p.board('Test drive');
      await seen(p, '.s-loading');
      await sleep(250);
      check('a picture behind the loading screen', await p.eval(() => { const i = document.querySelector('.pics i'), im = new Image(); im.src = i.style.backgroundImage.slice(5, -2); return im.complete && im.naturalWidth > 0; }));
      await pic('loading', [p]);
      await p.page.waitForFunction(() => window.qa.me()?.alive && !document.querySelector('.scr'), { timeout: 90_000 });
    }
    await sleep(1500);
    await pic('drive');
    await a.menu();
    await sleep(300);
    await pic('pause', [a]);
    await a.pick('leave');
    await seen(a, '.s-vehicles');
    check('back at the vehicles', true);
  });
}

process.env.COUNTRIES = '1';
const server = await startServer('mixed');
try {
  await openWeb();
  await a.open();
  await b.open(undefined, null, true);
  await parts[part]();
  check('no page errors', both.every((p) => !p.errors.length), both.flatMap((p) => p.errors).join(' ').slice(0, 300));
} catch (e) { console.log(e.message); } finally {
  await all((p) => p.close());
  await closeBrowser();
  line.close();
  await server.stop();
}
console.log(failures() ? `${failures()} failed` : 'all passed', OUT, GAME);
process.exit(failures() ? 1 : 0);
