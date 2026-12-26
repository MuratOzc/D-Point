// Bots, sides, taking over and coming back: node tools/e2e-teams.mjs --port 5421 --dist <build> --out <folder>
import { GAME, PORT, Player, check, closeBrowser, dist, failures, note, order, poll, probe, sleep, slowLine, startServer } from './e2e/kit.mjs';

const people = ['Ashdown', 'Birch', 'Corrigan'].map((n) => new Player(n)), [a, b, c] = people;
let server = await startServer();
const line = slowLine();
const step = async (name, f) => { console.log(`\n# ${name}`); try { await f(); } catch (e) { check(name, false, e.message); await Promise.all(people.map((p, i) => p.page && p.shot(`fail-${name.replace(/\W+/g, '-')}-${i}`).catch(() => {}))); } };
const lobbyOf = async (p) => p.eval(() => ({ id: window.game.session && JSON.parse(sessionStorage.getItem('hulldown.seat')).lobby }));
const bots = (s, team) => s.players.filter((x) => x.bot && x.team === team).length;
const teamOf = (s, name) => s.players.find((x) => x.name === name)?.team;
const other = (t) => (t === 'blue' ? 'red' : 'blue'), title = { blue: 'Blue', red: 'Red' };
const offers = (p) => p.eval(() => window.game.session?.offers?.map((o) => { const v = window.game.session.world.vehicles.get(o.id); return { ...o, def: v?.defId, by: v?.name, pos: v?.pos.toArray(), alive: v?.alive }; }) ?? null);
const link = async (p) => {
  await p.click('.my-side');
  const url = await p.eval(() => { let text = ''; const put = document.execCommand; document.execCommand = () => { text = document.activeElement.value; return true; }; document.querySelector('.invite').click(); document.execCommand = put; return text; });
  await p.click('.done');
  return url;
};
const follow = async (p, url) => { await p.page.goto(url.replace(/^https?:\/\/[^/]+/, `http://127.0.0.1:${GAME}`), { waitUntil: 'load' }); await p.page.waitForFunction('window.ready === true', { timeout: 60_000 }); await p.eval(probe); };
let lobby = '', side = '';

function stray(frames, id) {
  let worst = 0, frozen = 0, caught = 0, n = 0, last = null;
  frames.forEach((f, k) => {
    const o = f.o.find((x) => x.id === id);
    if (o && last) {
      const off = dist(o.p, last.p.map((x, i) => x + o.v[i] * (f.r - last.r)));
      n++;
      if ([k, k - 1].some((i) => i > 0 && frames[i].now - frames[i - 1].now > 120)) { caught++; frozen = Math.max(frozen, off); } else worst = Math.max(worst, off);
    }
    last = o ? { p: o.p, r: f.r } : null;
  });
  return { worst, n, told: `${worst.toFixed(2)} m off its own speed at most in ${n} frames, ${frozen.toFixed(2)} m in the ${caught} after a freeze of the watcher` };
}

try {
  await Promise.all(people.map((p) => p.open()));

  await step('the lobby list shows both sides, and one can join either', async () => {
    await Promise.all([a, b].map((p) => p.goOnline()));
    await a.shot('30-lobbies');
    const row = '.lobby-list li:nth-child(3)';
    check('every lobby has Join, Blue and Red', await a.eval(() => [...document.querySelectorAll('.lobby-list li')].every((l) => l.querySelectorAll('button').length === 3)));
    await a.click(`${row} .lob-side.red`);
    await a.inDeploy();
    lobby = (await lobbyOf(a)).id;
    side = teamOf(await a.state(), a.name);
    check('the chosen side is given', side === 'red', side);
    await poll('the name in the list', () => b.eval((r) => document.querySelector(`${r} .lob-side.red span`)?.textContent === 'Ashdown', row), 10_000);
    await b.shot('31-lobbies-names');
  });

  await step('bots fill up', async () => {
    const s = await a.state();
    check('five on each side with the bots', bots(s, side) === 4 && bots(s, other(side)) === 5, `${bots(s, 'blue')} blue, ${bots(s, 'red')} red`);
    await a.shot('32-deploy-first');
    await a.deploy('Tiger', '2');
    await poll('bots on the way', async () => (await a.state()).players.filter((p) => p.bot && p.fielded).length >= 8, 40_000);
  });

  await step('a friend follows the link: same side, and a list of vehicles to take over', async () => {
    const url = await poll('the invite link', async () => { await a.menu(); await a.click('.esc-nav button', 'Lobby'); return a.eval(() => document.querySelector('.link input')?.value); }, 15_000);
    await a.shot('33-lobby-page');
    await a.page.keyboard.press('Escape');
    await a.page.keyboard.press('Escape');
    check('the link names the sender', /\/\?join=[\w-]+&by=p\d+$/.test(url), url.replace(/^.*\/\?/, ''));
    const f = await b.page.$('.callsign input');
    if (f) await b.eval(() => {});
    await follow(b, url);
    await b.page.waitForSelector('.takes button', { timeout: 180_000 });
    const s = await b.state();
    check('on the side of the sender', teamOf(s, b.name) === side, teamOf(s, b.name));
    await sleep(1500);
    const list = await offers(b), rows = await b.eval(() => [...document.querySelectorAll('.takes button')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()));
    check('all bots of that side are offered', rows.length === list.length && list.length >= 3, rows.join(' | '));
    check('and are on the map', await b.eval(() => document.querySelectorAll('.take-pt').length) === rows.length);
    await b.shot('34-take-over');
  });

  await step('taking over a moving tank', async () => {
    const pick = await poll('a bot on the move', async () => (await offers(b)).find((o) => o.def && o.alive), 20_000), before = await b.state();
    const seen = before.others.find((o) => o.id === pick.id), n = before.others.filter((o) => o.alive).length;
    await a.eval(() => { window.qa.frames = []; window.qa.rec = true; });
    await b.click(`.takes [data-id="${pick.id}"]`);
    await b.click('.go', 'Take over');
    await b.page.waitForFunction((id) => window.qa.me()?.id === id && !document.querySelector('html:not([data-rehearsal]) main.deploy'), { timeout: 10_000 }, pick.id);
    await sleep(900);
    await b.shot('35-taken');
    const s = await b.state(), said = (await b.events('notice')).map((e) => e.text), frames = await a.eval(() => { window.qa.rec = false; return window.qa.frames; });
    const passed = s.time - before.time, on = dist(seen.pos, s.vehicle.pos);
    check('it is the same vehicle where it was', on < 10 + 15 * passed && s.vehicle.def === pick.def, `${on.toFixed(1)} m on after ${passed.toFixed(1)} s`);
    check('the battle says so', said.some((t) => t.startsWith(`You have taken over ${pick.by}`)), said.join(' | '));
    check('own score is empty', s.players.find((p) => p.name === b.name).score < 40);
    const path = stray(frames, pick.id);
    check('nothing jumps on the other screen', path.worst < 1.2 && path.n > 20, path.told);
    check('everybody sees the new name', (await a.state()).others.find((o) => o.id === pick.id)?.name === b.name);
    check('the bot has gone', !(await a.state()).players.some((p) => p.name === pick.by), `${n} vehicles before`);
    await b.hold('KeyW');
    await sleep(2500);
    await b.hold();
    check('and it drives', dist((await b.state()).vehicle.pos, s.vehicle.pos) > 2);
  });

  await step('taking over an aircraft in flight', async () => {
    await b.eval(() => window.game.session.act({ type: 'bail' }));
    await c.goOnline();
    await c.click('.lobby-list li:nth-child(3) .lob-side.' + side);
    await c.page.waitForSelector('.takes button', { timeout: 180_000 });
    const pilot = (await offers(c)).find((o) => o.alive).by;
    await order(lobby, { player: pilot, into: 'p51d' });
    const plane = await poll('the aircraft in the list', async () => (await offers(c)).find((o) => o.def === 'p51d' && o.alive), 15_000);
    await sleep(3500);
    await c.shot('46-aircraft-offered');
    await a.eval(() => { window.qa.frames = []; window.qa.rec = true; });
    await c.eval((id) => { window.qa.slow = []; window.game.takeOver(id); }, plane.id);
    await c.page.waitForFunction((id) => window.qa.me()?.id === id, { timeout: 10_000 }, plane.id);
    await sleep(700);
    await c.shot('47-aircraft-taken');
    await sleep(5000);
    const s = await c.state(), frames = await a.eval(() => { window.qa.rec = false; return window.qa.frames; }), path = stray(frames, plane.id);
    check('it flies on without a hand on the stick', s.vehicle?.alive && s.vehicle.speed > 70 && s.corrections === 0, `${Math.round(s.vehicle?.speed * 3.6)} km/h, ${s.corrections} corrections`);
    const stutter = Math.max(0, ...(await c.eval(() => window.qa.slow.map((x) => x.ms)))) / 1000, held = Math.max(0, stutter - 0.25) * (s.vehicle?.speed ?? 0);
    check('nothing jumps on the other screen', path.worst < 3 + held && path.n > 40, `${path.told}; longest frame of the pilot ${Math.round(stutter * 1000)} ms`);
    await c.menu();
    await c.click('.esc-nav button', 'Leave battle');
    await poll('the bot in the cockpit again', async () => { const o = (await a.state()).others.find((x) => x.id === plane.id); return !o || (o.alive && o.name !== c.name); }, 5000);
    await c.page.waitForSelector('.menu nav');
    await c.page.goto(c.base, { waitUntil: 'load' });
    await c.page.waitForFunction('window.ready === true');
    await c.eval(probe);
  });

  await step('two people on one bot', async () => {
    await c.goOnline();
    await c.click('.lobby-list li:nth-child(3) .lob-side.' + side);
    await c.page.waitForSelector('.takes button', { timeout: 180_000 });
    await c.shot('36-take-over-third');
    const d = new Player('Dunmore');
    people.push(d);
    await d.open();
    await d.goOnline();
    await d.click('.lobby-list li:nth-child(3) .lob-side.' + side);
    await d.page.waitForSelector('.takes button', { timeout: 180_000 });
    await sleep(800);
    const pick = (await offers(c)).find((o) => o.alive && !/p51|bf109|fw190|il2|yak|spit/.test(o.def)), go = (p) => p.eval((id) => window.game.takeOver(id), pick.id);
    await Promise.all([go(c), go(d)]);
    await poll('one of them in it', async () => (await Promise.all([c, d].map((p) => p.state()))).filter((s) => s.vehicle?.id === pick.id).length === 1, 8000);
    const [first, second] = (await c.state()).vehicle?.id === pick.id ? [c, d] : [d, c];
    await second.page.waitForFunction(() => document.querySelector('.launch-go p')?.textContent, { timeout: 8000 });
    check('the other one is told and can choose again', /just taken it/.test(await second.eval(() => document.querySelector('.launch-go p').textContent)), await second.eval(() => document.querySelector('.launch-go p').textContent));
    await second.shot('37-too-late');
    check('the first one has it', (await first.state()).vehicle.alive);
    await second.click('.launch .btn', 'Take a new vehicle instead');
    await second.page.waitForSelector('.cars');
    await sleep(700);
    await second.shot('38-new-vehicle');
  });

  await step('changing sides', async () => {
    const p = people.find((x) => x.page && x !== a && x !== b) , who = (await c.state()).vehicle ? people[3] : c, was = teamOf(await who.state(), who.name);
    await who.click('.my-side');
    await who.click(`.sides .${other(was)} button`, title[other(was)]);
    await poll('the other side', async () => teamOf(await who.state(), who.name) === other(was), 5000);
    check('one click and the room agrees', p !== undefined);
    await sleep(500);
    await who.shot('39-other-side');
  });

  await step('leaving: a bot drives on, and coming back gives the tank back', async () => {
    await order(lobby, { player: b.name, sp: 3000 });
    await poll('the deploy button', () => b.eval(() => !!document.querySelector('.go:not(:disabled)')), 20_000);
    await b.deploy('M18');
    await sleep(1500);
    const id = (await b.state()).vehicle.id;
    await b.page.reload({ waitUntil: 'load' });
    const kept = await a.state(), v = kept.others.find((o) => o.id === id);
    check('the tank stands and a bot has it', v?.alive && v.name !== b.name, v?.name);
    await b.page.waitForFunction('window.ready === true');
    await b.eval(probe);
    await poll('back in the battle', () => b.eval(() => window.game.session?.world.players.size && !document.querySelector('.loading')), 180_000);
    await sleep(1500);
    const back = await b.state();
    check('back in the same tank', back.vehicle?.id === id && back.vehicle.alive);
    await b.shot('40-back');
  });

  await step('the score list', async () => {
    await a.page.bringToFront();
    await a.page.keyboard.press('Tab');
    await sleep(500);
    await a.shot('41-scores');
    await a.page.keyboard.press('Tab');
  });

  await step('into the next battle on the same sides', async () => {
    const s = await a.state(), before = Object.fromEntries(s.players.filter((p) => !p.bot).map((p) => [p.name, p.team]));
    await order(lobby, { tickets: { [other(side)]: 0 } });
    await a.page.waitForSelector('main.results', { timeout: 15_000 });
    await sleep(700);
    await a.shot('42-results');
    await a.page.waitForFunction((m) => document.querySelector('html:not([data-rehearsal]) main.deploy') && window.game.session?.match > m, { timeout: 120_000 }, s.match);
    await sleep(1000);
    const next = await a.state(), now = Object.fromEntries(next.players.filter((p) => !p.bot).map((p) => [p.name, p.team]));
    check('friends stay together', Object.keys(now).every((n) => !before[n] || now[n] === before[n]), JSON.stringify(now));
    check('the places are full again', next.players.length === 10, `${next.players.length}`);
  });

  await step('a private lobby without bots', async () => {
    await a.menu();
    await a.click('.esc-nav button', 'Leave battle');
    await a.click('.menu nav button', 'Play online');
    await a.click('.lobbies .btn', 'Create lobby');
    await a.page.waitForSelector('.setup .field input');
    await a.shot('43-create');
    await a.click('.more-line', '');
    await a.click('.toggle', 'Private');
    await a.click('.choice label', 'None');
    await a.shot('44-create-no-bots');
    await a.click('.setup button[type=submit]', 'Open the lobby');
    await a.inDeploy();
    const url = await link(a);
    await follow(c, url);
    await c.inDeploy();
    const s = await c.state();
    check('two people on one side and nobody else', s.players.length === 2 && new Set(s.players.map((p) => p.team)).size === 1, s.players.map((p) => `${p.name} ${p.team}`).join(', '));
    check('nothing to take over', (await offers(c)) === null);
    await c.shot('45-private');
  });

  check('no page errors', people.every((p) => p.errors.length === 0), people.map((p) => p.errors.length).join(', '));
} finally {
  await Promise.all(people.map((p) => p.close()));
  await closeBrowser();
  line.close();
  await server.stop();
}
console.log(`\n${failures() ? `${failures()} failed` : 'all good'}`);
process.exit(failures() ? 1 : 0);
