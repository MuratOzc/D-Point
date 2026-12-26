import { gzipSync } from 'node:zlib';
import { GAME, JITTER, OUT, PING, PORT, PUBLIC_HOST, Player, TLS, check, closeBrowser, cm, dist, failures, field, motion, note, order, pct, poll, probe, sleep, slowLine, startServer, told, tunnel } from './e2e/kit.mjs';

const LOBBY = 'Fox Company', people = ['Ashdown', 'Birch', 'Corrigan', 'Dunmore'].map((n) => new Player(n)), [a, b, c, d] = people;
let server = await startServer('off');
const line = slowLine(), mb = (n) => `${(n / 1048576).toFixed(2)} MB`;
let lobbyId = '';
const step = async (name, f) => { console.log(`\n# ${name}`); try { await f(); } catch (e) { check(name, false, e.message); await Promise.all(people.map((p, i) => p.page && p.shot(`fail-${name.replace(/\W+/g, '-')}-${i}`).catch(() => {}))); } };
const all = (f) => Promise.all(people.map(f));
const onlyHumans = async (p) => (await p.state()).players.every((x) => !x.bot);

try {
  console.log(`${PING ? `ping ${PING} ms, jitter ${JITTER} ms` : 'no added latency'}; pictures in ${OUT}`);
  await all((p) => p.open());

  await step('menu, callsign and lobby list', async () => {
    await all((p) => p.goOnline());
    note('menu usable after', people.map((p) => `${Math.round(p.menuMs)} ms`).join(', '));
    note('downloaded for the menu', mb(a.bytes));
    const list = await a.lobbies();
    check('official lobbies are listed', list.length === 4 && list.every((r) => !r[0].includes('Hosted by')), list.map((r) => r[0]).join(' | '));
    await a.shot('01-lobbies-empty');
  });

  await step('host a custom lobby and join it from the list', async () => {
    await a.click('.lobbies .btn', 'Create lobby');
    const f = await a.page.waitForSelector('.setup .field input');
    await f.type(LOBBY);
    await a.click('.maps button', 'Saint-Orme');
    await a.click('.choice label', 'None');
    await a.click('.toggle', 'Country teams');
    const t0 = performance.now();
    await a.click('.setup button[type=submit]', 'Open the lobby');
    const row = await poll('the lobby and its host on another screen', async () => (await b.lobbies()).find((r) => r[0].startsWith(LOBBY) && r.slice(2).some((x) => x.includes(a.name))), 60_000);
    note('visible to others after', `${Math.round(performance.now() - t0)} ms, row: ${row.join(' / ')}`);
    check('the row names the host and says that there are no bots', row[0].includes('Hosted by Ashdown') && row[0].includes('Players only') && row.slice(2).some((x) => x.includes('1 of 10')));
    await b.shot('02-lobbies-custom');
    await a.inDeploy();
    await Promise.all([b, c, d].map((p) => p.join(LOBBY)));
    note('join to deploy screen', [b, c, d].map((p) => `${(p.joinMs / 1000).toFixed(1)} s`).join(', '));
    note('downloaded up to the first battle', mb(b.bytes));
    lobbyId = (await (await fetch(`http://127.0.0.1:${PORT}/healthz`)).json()).lobbies[0].id;
    await poll('all four listed', async () => (await all((p) => p.state())).every((s) => s.players.length === 4));
    const s = await a.state(), blue = s.players.filter((x) => x.team === 'blue').length;
    check('teams are two against two', blue === 2, s.players.map((x) => `${x.name} ${x.team}`).join(', '));
    check('no bots where the host wants none', (await all(onlyHumans)).every(Boolean));
    await a.shot('03-deploy');
  });

  const st = await a.state(), mate = (n) => people.find((p) => p.name === n), foeOf = (p, s) => mate(s.players.find((x) => x.team !== s.players.find((y) => y.name === p.name).team).name);
  const shooter = a, victim = foeOf(a, st), rest = people.filter((p) => p !== shooter && p !== victim), [wing, ally] = rest;

  await step('deploy four different vehicles', async () => {
    await Promise.all([shooter.deploy('Tiger', '2'), victim.deploy('T-34-85', '2'), wing.deploy('M4A3', '1'), ally.deploy('M18', '3')]);
    await poll('everyone in a vehicle and in sight of the team mate', async () => (await all((p) => p.state())).every((s) => s.vehicle?.alive && s.others.some((o) => o.alive && o.team === s.team)), 10_000);
    const s = await all((p) => p.state());
    check('four different vehicles', new Set(s.map((x) => x.vehicle.def)).size === 4, s.map((x) => x.vehicle.def).join(', '));
    await poll('the battle phase', async () => (await a.state()).phase === 'battle', 30_000);
  });

  await step('drive and watch each other', async () => {
    await all((p, i) => p.hold('KeyW', ...(i % 2 ? ['KeyA'] : [])));
    await sleep(3500);
    const from = await all((p) => p.state());
    await a.shot('04-drive');
    const rec = await all((p) => p.record(7000)), to = await all((p) => p.state());
    await all((p) => p.hold());
    people.forEach((p, i) => {
      const own = motion(rec[i], (f) => f.me, (f) => f.now / 1000);
      check(`${p.name} drives smoothly`, own.n > 40 && own.p99 < 0.2 && own.step < 2 && own.back <= 3 && dist(from[i].vehicle.pos, to[i].vehicle.pos) > 3, `${told(own)}, moved ${dist(from[i].vehicle.pos, to[i].vehicle.pos).toFixed(0)} m, corrections ${to[i].corrections}`);
      for (const o of to[i].others) {
        const m = motion(rec[i], (f) => f.o.find((x) => x.id === o.id), (f) => f.r);
        check(`  ${p.name} sees ${o.name} move smoothly`, m.n > 40 && m.p99 < 0.15 && m.step < 2 && m.back <= 3, told(m));
      }
    });
    check('no pose was refused', to.every((s) => s.corrections === 0));
    note('round trip', to.map((s) => `${Math.round(s.rtt * 1000)} ms, view ${Math.round(s.delay * 1000)} ms behind`).join('; '));
    note('frame rate', rec.map((f) => `${Math.round((f.length - 1) / ((f.at(-1).now - f[0].now) / 1000))} fps`).join(', '));
    note('unevenness of the shared clock per frame', rec.map((f) => `${(pct(f.slice(1).map((x, i) => Math.abs(x.r - f[i].r - (x.now - f[i].now) / 1000)), 0.99) * 1000).toFixed(1)} ms`).join(', '));
    await sleep(2500);
  });

  let death = 0, spot = null;
  await step('aim and shoot with real shells', async () => {
    await all((p) => p.hold());
    spot = await field(shooter, 160);
    if (!spot) throw new Error('no clear field of fire');
    await order(lobbyId, { player: shooter.name, at: [...spot.a, spot.yaw] });
    await order(lobbyId, { player: victim.name, at: [...spot.b, spot.yaw + Math.PI / 2] });
    await sleep(1500);
    await all((p) => p.clear());
    const vs = (await victim.state()).vehicle, before = await shooter.state();
    for (let i = 0; i < 3; i++) await shooter.page.keyboard.press('PageUp');
    await shooter.eval((id) => { window.qa.target = id; }, vs.id);
    await poll('the gun on target', () => shooter.eval(() => window.qa.on && window.qa.aimErr < 4), 25_000);
    await sleep(300);
    await shooter.shot('05-aim-chase');
    await shooter.eval(() => { window.qa.fire = true; });
    const first = await poll('the first hit report', async () => (await shooter.events('hit')).find((e) => e.victim === vs.id), 40_000, 30);
    await sleep(900);
    await shooter.shot('06-hit-inset');
    check('hit report reaches the shooter', first.plates + first.parts > 0, JSON.stringify(first));
    check('x-ray inset opens on the shooter', await shooter.eval(() => { const h = window.game.hits.canvas; if (!h.classList.contains('on')) return false; const x = h.getContext('2d').getImageData(0, 0, h.width, h.height).data, seen = new Set(); for (let i = 0; i < x.length; i += 404) seen.add(`${x[i] >> 4},${x[i + 1] >> 4},${x[i + 2] >> 4}`); return seen.size > 6; }));
    await poll('the kill', async () => (await shooter.events('kill')).find((e) => e.victim === vs.id), 120_000, 30);
    death = Date.now();
    await shooter.eval(() => { window.qa.fire = false; window.game.input.held.delete('Mouse0'); });
    await sleep(700);
    await shooter.shot('07-kill');
    const after = await shooter.state(), shown = (await shooter.events('shot')).filter((e) => e.vehicle === after.vehicle.id).length, used = before.vehicle.weapons[0].ammo - after.vehicle.weapons[0].ammo;
    check('every shot is shown once on the shooter', shown === used, `${shown} shown, ${used} rounds used`);
    for (const p of [victim, wing]) { const n = (await p.events('shot')).filter((e) => e.vehicle === after.vehicle.id).length; check(`${p.name} sees the same shots`, n === shown, `${n}`); }
    check('the victim gets the hit report too', (await victim.events('hit')).some((e) => e.victim === vs.id));
    const w = after.vehicle.weapons[0];
    note('reload after the shot', `${w.reload.toFixed(1)} of ${w.total.toFixed(1)} s`);
    check('kill and score on every screen', (await all((p) => p.state())).every((s) => { const k = s.players.find((x) => x.name === shooter.name); return k.kills === 1 && k.score > 0; }));
    check('the losing side paid tickets', (await a.state()).tickets[(await victim.state()).team] < 1000);
  });

  await step('reload timing agrees with the server', async () => {
    await Promise.all([shooter, wing].map((p) => p.clear()));
    const v = (await shooter.state()).vehicle, total = v.weapons[0].total;
    await poll('a loaded gun', async () => (await shooter.state()).vehicle.weapons[0].reload === 0, 30_000);
    const pulled = await shooter.eval(() => { window.qa.target = null; window.game.input.held.add('Mouse0'); return performance.now(); });
    await sleep(total * 2000 + 1500);
    await shooter.eval(() => window.game.input.held.delete('Mouse0'));
    const shots = (await shooter.events('shot')).filter((e) => e.weapon === 0 && e.vehicle === v.id), other = (await wing.events('shot')).filter((e) => e.vehicle === v.id && e.weapon === 0), gap = (l) => l.slice(1).map((e, i) => (e.at - l[i].at) / 1000);
    check('held trigger fires once per reload', shots.length === 3 && gap(shots).every((g) => Math.abs(g - total) < 0.35), `first ${((shots[0]?.at - pulled) / 1000).toFixed(2)} s after the trigger, gaps ${gap(shots).map((g) => g.toFixed(2)).join(', ')} s for a ${total.toFixed(2)} s reload`);
    check('others see the same shots', other.length === shots.length, `${other.length}, gaps ${gap(other).map((g) => g.toFixed(2)).join(', ')} s`);
    await poll('the reload to finish', async () => (await shooter.state()).vehicle.weapons[0].reload === 0, 30_000);
  });

  await step('death, replay and respawn', async () => {
    const seen = await victim.eval(() => ({ deploy: !!document.querySelector('html:not([data-rehearsal]) main.deploy'), title: document.querySelector('.death h2')?.textContent, rows: [...document.querySelectorAll('.death-words p')].map((x) => x.textContent), replay: window.game.replay.canvas.classList.contains('on') }));
    check('the victim is on the deploy screen with the replay', seen.deploy && seen.replay && /Destroyed by/.test(seen.title ?? ''), JSON.stringify(seen));
    const box = await victim.eval(() => { const { hits, replay } = window.game, [a, b] = [replay.canvas, document.querySelector('.death .replay')].map((x) => x.getBoundingClientRect()); return { off: Math.max(...['left', 'top', 'width', 'height'].map((k) => Math.abs(a[k] - b[k]))), size: `${Math.round(a.width)}x${Math.round(a.height)}`, lens: replay.camera.fov, corner: hits.canvas.classList.contains('on') }; });
    check('the replay fills its box with its own lens', box.off < 1 && box.lens === 26 && !box.corner, JSON.stringify(box));
    await victim.shot('08-death-replay');
  });

  await step('a second life after five seconds', async () => {
    await order(lobbyId, { player: victim.name, sp: 1500 });
    await poll('the deploy button', () => victim.eval(() => !!document.querySelector('.go:not(:disabled)')), 20_000);
    await all((p) => p.clear());
    const old = (await victim.state()).vehicle.id;
    const sides = await all((p) => p.state()), side = (p) => sides[people.indexOf(p)].team, watch = [victim, rest.find((p) => side(p) === side(victim)), shooter];
    await Promise.all(watch.map((p) => p.eval(() => { window.qa.frames = []; window.qa.rec = true; })));
    await victim.deploy('KV-2', '1');
    await sleep(2500);
    const rec = await Promise.all(watch.map((p) => p.eval(() => { window.qa.rec = false; return window.qa.frames; }))), id = (await victim.state()).vehicle.id;
    check('a new vehicle', id !== old);
    for (const [i, p] of watch.entries()) {
      const m = motion(rec[i], (f) => (f.me?.id === id ? f.me : f.o.find((x) => x.id === id)), (f) => f.now / 1000);
      check(`nothing flies across the map on ${p.name}`, m.step < 1 && (m.n > 20 || p === shooter), `largest step ${cm(m.step)}, ${m.n} frames`);
    }
    const cams = rec[0], first = cams.findIndex((f) => f.me?.id === id), far = first < 0 ? 0 : Math.max(...cams.slice(first).map((f) => dist(f.cam, f.me.p)));
    check('the camera starts at the vehicle', far < 40, `farthest ${far.toFixed(0)} m`);
    await victim.shot('09-second-life');
    const t = await victim.eval(async () => {
      const Q = window.qa, wait = (f) => new Promise((r) => { const go = () => { if (f()) r(performance.now()); else requestAnimationFrame(go); }; go(); });
      window.game.session.act({ type: 'bail' });
      const dead = await wait(() => !Q.me()?.alive), shown = await wait(() => document.querySelector('html:not([data-rehearsal]) main.deploy')), open = await wait(() => document.querySelector('.go:not(:disabled)'));
      return { shown: (shown - dead) / 1000, open: (open - dead) / 1000 };
    });
    check('respawn opens after five seconds', Math.abs(t.open - 5) < 0.6, `deploy screen after ${t.shown.toFixed(1)} s, button after ${t.open.toFixed(1)} s`);
  });

  await step('chat, scoreboard and ping', async () => {
    await all((p) => p.clear());
    await shooter.page.bringToFront();
    await shooter.page.keyboard.press('Enter');
    await shooter.page.keyboard.type('hold the ridge');
    await shooter.page.keyboard.press('Enter');
    await sleep(1200);
    const team = (await shooter.state()).team, heard = [];
    for (const p of people) if ((await p.events('chat')).some((e) => e.text === 'hold the ridge')) heard.push(p);
    const teams = await all((p) => p.state());
    check('team chat reaches the team only', people.every((p, i) => heard.includes(p) === (teams[i].team === team)), heard.map((p) => p.name).join(', '));
    await shooter.page.keyboard.press('Enter');
    await shooter.page.keyboard.press('Tab');
    await shooter.page.keyboard.type('good shooting all');
    await shooter.page.keyboard.press('Enter');
    await poll('chat to all', async () => (await Promise.all(people.map(async (p) => (await p.events('chat')).some((e) => e.text === 'good shooting all')))).every(Boolean), 5000);
    check('chat to everyone reaches everyone', true);
    check('typing does not drive the vehicle', await shooter.eval(() => window.game.input.held.size === 0));
    await shooter.page.keyboard.press('Tab');
    await sleep(500);
    const board = await shooter.eval(() => [...document.querySelectorAll('.scoreboard tbody tr')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()));
    check('the scoreboard lists four players', board.length === 4, board.join(' | '));
    const pings = (await shooter.state()).players.map((x) => x.ping);
    check('ping is plausible', pings.every((x) => x >= PING * 0.7 && x < PING + 80), pings.join(', '));
    await shooter.shot('10-scoreboard');
    await shooter.page.keyboard.press('Tab');
    await shooter.eval(() => window.game.presses.press('Mouse1', false));
  });

  await step('aircraft', async () => {
    await order(lobbyId, { player: victim.name, sp: 3000 });
    await poll('the deploy button', () => victim.eval(() => !!document.querySelector('.go')), 20_000);
    await victim.deploy('P-51');
    const s = await victim.state(), refused = s.corrections;
    check('the aircraft starts in the air at speed', s.vehicle.def === 'p51d' && s.vehicle.speed > 60, `${Math.round(s.vehicle.speed * 3.6)} km/h`);
    await sleep(1500);
    await victim.eval(() => { const t = window.qa.me().pos; window.qa.turn = setInterval(() => { window.game.input.dx += 6; }, 30); return t.x; });
    const [own, far] = await Promise.all([victim.record(6000), shooter.record(6000)]);
    await victim.shot('11-aircraft');
    await victim.eval(() => clearInterval(window.qa.turn));
    const id = (await victim.state()).vehicle.id, m = motion(own, (f) => f.me, (f) => f.now / 1000), r = motion(far, (f) => f.o.find((x) => x.id === id), (f) => f.r);
    check('it flies smoothly for the pilot', m.p99 < 0.6 && m.back === 0, told(m));
    check('and for an observer', r.p99 < 1 && r.back === 0 && r.n > 60, told(r));
    check('flight poses are accepted', (await victim.state()).corrections === refused);
  });

  await step('look at each other up close', async () => {
    const s2 = await field(shooter, 60);
    if (!s2) { note('skipped', 'no level ground'); return; }
    const s = await all((p) => p.state()), i = people.indexOf(shooter), foe = people.find((p, k) => s[k].vehicle?.alive && p !== shooter && p !== victim);
    if (!foe || !s[i].vehicle?.alive) { note('skipped', 'nobody is alive'); return; }
    await order(lobbyId, { player: shooter.name, at: [...s2.a, s2.yaw] });
    await order(lobbyId, { player: foe.name, at: [...s2.b, s2.yaw + 2] });
    await sleep(1500);
    await shooter.eval((id) => { window.qa.target = id; }, (await foe.state()).vehicle.id);
    await sleep(3000);
    await shooter.shot('12-close');
    await shooter.eval(() => { window.qa.target = null; });
    await shooter.page.keyboard.press('ShiftLeft');
    await sleep(600);
    await shooter.shot('13-sight');
    await shooter.page.keyboard.press('ShiftLeft');
  });

  await step('a broken line', async () => {
    const before = await all((p) => p.state());
    await all((p) => p.clear());
    line.cut(2500);
    await poll('the notice', async () => (await all((p) => p.state())).every((s) => s.reconnecting), 5000);
    await poll('everyone back', async () => (await all((p) => p.state())).every((s) => s && !s.reconnecting), 25_000);
    await sleep(1500);
    const after = await all((p) => p.state());
    check('everyone keeps the seat, score and vehicle', after.every((s, i) => s.me === before[i].me && s.vehicle?.id === before[i].vehicle?.id && s.players.length === 4), after.map((s) => s.vehicle?.def ?? 'none').join(', '));
    const i = people.indexOf(shooter), from = after[i].vehicle.pos;
    await shooter.hold('KeyW');
    await sleep(3000);
    await shooter.hold();
    const s = await shooter.state(), seen = (await wing.state()).others.find((o) => o.id === s.vehicle.id);
    check('driving goes on and others see it', dist(from, s.vehicle.pos) > 2 && dist(seen.pos, s.vehicle.pos) < 4, `${dist(from, s.vehicle.pos).toFixed(0)} m, seen ${dist(seen.pos, s.vehicle.pos).toFixed(1)} m off`);
  });

  await step('look at another tab for a while', async () => {
    await shooter.hold();
    const rolling = await shooter.state();
    await poll('the vehicle to stop', async () => (await shooter.state()).vehicle.speed < 0.1, 20_000);
    const before = await shooter.state(), other = await shooter.context.newPage();
    await other.bringToFront();
    await sleep(500);
    const drawn = await shooter.eval(() => new Promise((r) => { let n = 0; const f = () => { n++; requestAnimationFrame(f); }; requestAnimationFrame(f); setTimeout(() => r(n), 1000); }));
    await wing.hold('KeyW');
    await sleep(4000);
    await wing.hold();
    await poll('the driver to stop', async () => !((await wing.state()).vehicle?.speed > 0.1), 20_000);
    await other.close();
    await shooter.page.bringToFront();
    await sleep(1200);
    const s = await shooter.state(), w = await wing.state(), o = s.others.find((x) => x.id === w.vehicle?.id);
    note('rolled to a stop from', `${rolling.vehicle.speed.toFixed(1)} m/s in ${dist(rolling.vehicle.pos, before.vehicle.pos).toFixed(1)} m`);
    note('frames drawn in the hidden tab', drawn);
    check('the vehicle is still ours and where it was', s.vehicle.alive && s.vehicle.id === before.vehicle.id && dist(s.vehicle.pos, before.vehicle.pos) < 1, `${dist(s.vehicle.pos, before.vehicle.pos).toFixed(1)} m`);
    check('others are up to date', !w.vehicle?.alive || (o && dist(o.pos, w.vehicle.pos) < 1), o && `${dist(o.pos, w.vehicle.pos).toFixed(2)} m off`);
  });

  await step('leave and come back', async () => {
    const was = (await ally.state()).players.find((x) => x.name === ally.name);
    await ally.menu();
    await ally.click('.esc-nav button', 'Leave battle');
    await ally.page.waitForSelector('.menu nav');
    await poll('three players', async () => (await shooter.state()).players.length === 3, 8000);
    check('leaving frees the seat at once', true);
    await ally.click('.menu nav button', 'Play online');
    await ally.join(LOBBY);
    await poll('four players', async () => (await shooter.state()).players.length === 4, 8000);
    const now = (await ally.state()).players.find((x) => x.name === ally.name);
    check('back under the same name with a fresh score', now && now.score === 0, `${was.name}: ${was.score} before, ${now?.score} after`);
    await ally.deploy('M18', '1');
  });

  await step('reload the page', async () => {
    const { me: id, vehicle } = await wing.state(), tank = vehicle?.id;
    await wing.page.reload({ waitUntil: 'load' });
    await wing.page.waitForFunction('window.ready === true');
    await wing.eval(probe);
    await poll('the battle without a click', async () => (await wing.state())?.vehicle?.alive, 60_000);
    await sleep(1000);
    const s = await wing.state();
    check('a reload keeps the seat', s.me === id, `${id} then ${s.me}`);
    check('and puts the player straight back into the living vehicle', s.vehicle?.id === tank && s.vehicle.alive && await wing.eval(() => !document.querySelector('html:not([data-rehearsal]) main.deploy')));
  });

  await step('close one tab', async () => {
    const t0 = Date.now(), fixes = (await shooter.state()).corrections;
    await ally.page.close();
    await poll('the seat to be freed', async () => (await shooter.state()).players.length === 3, 45_000, 500);
    note('seat freed after', `${((Date.now() - t0) / 1000).toFixed(0)} s`);
    check('the others play on', (await shooter.state()).corrections === fixes && !(await shooter.state()).reconnecting);
    await ally.tab(ally.base);
    await ally.goOnline();
    await ally.join(LOBBY);
  });

  await step('the match ends and the next one starts by itself', async () => {
    const before = await all((p) => p.state()), loser = (await shooter.state()).team === 'blue' ? 'red' : 'blue';
    await order(lobbyId, { tickets: { [loser]: 0 } });
    await all((p) => p.page.waitForSelector('main.results', { timeout: 10_000 }));
    await sleep(800);
    check('the winner reads Victory', await shooter.eval(() => document.querySelector('.results h1').textContent) === 'Victory');
    await shooter.shot('14-results');
    const t0 = Date.now();
    await all((p) => p.page.waitForFunction((m) => document.querySelector('html:not([data-rehearsal]) main.deploy') && window.game.session?.match > m, { timeout: 90_000 }, before[0].match));
    const s = await all((p) => p.state());
    note('next battle ready after', `${((Date.now() - t0) / 1000).toFixed(1)} s`);
    check('a new map with fresh scores and four players', s.every((x) => x.seed !== before[0].seed && x.players.length === 4 && x.players.every((q) => q.score === 0 && q.kills === 0)), `seed ${before[0].seed} then ${s[0].seed}`);
    check('teams are balanced again', s[0].players.filter((x) => x.team === 'blue').length === 2);
    await Promise.all([shooter.deploy('Panther', '2'), wing.deploy('T-34-85', '2')]);
    check('deploying works in the next battle', (await shooter.state()).vehicle.alive);
    await sleep(1500);
    await shooter.shot('15-next-battle');
  });

  await step('server restart', async () => {
    await server.stop();
    await all((p) => p.page.waitForSelector('main.lobbies', { timeout: 15_000 }));
    const text = await shooter.eval(() => document.body.innerText);
    check('players are told why', /restarting/i.test(text), text.match(/.*restarting.*/i)?.[0] ?? text.slice(0, 200));
    await sleep(300);
    await shooter.shot('16-restarting');
    server = await startServer('off');
    const t0 = Date.now();
    await all((p) => p.page.waitForSelector('.lobby-list li', { timeout: 30_000 }));
    check('the lobby list returns without a click', true, `${((Date.now() - t0) / 1000).toFixed(1)} s`);
    await Promise.all([a, b].map((p) => p.join('Steel Front')));
    check('playing on after the restart', (await a.state()).players.length === 2);
  });

  await step('the players choose the next map', async () => {
    const before = await a.state();
    await order('official-1', { tickets: { blue: 0 } });
    await Promise.all([a, b].map((p) => p.page.waitForSelector('.vote button', { timeout: 10_000 })));
    const mapOf = (p) => p.eval(() => window.game.session.world.mapId), was = await mapOf(a);
    const maps = await a.eval(() => [...document.querySelectorAll('.vote button')].map((e) => ({ id: e.dataset.map, name: e.querySelector('b').textContent }))), pick = maps[1];
    check('three other maps to choose from', new Set(maps.map((m) => m.id)).size === 3 && maps.every((m) => m.id !== was), `${was} played, ${maps.map((m) => m.id).join(', ')} offered`);
    await Promise.all([a, b].map((p) => p.click('.vote button', pick.name)));
    await poll('both votes on both screens', async () => (await Promise.all([a, b].map((p) => p.eval(() => document.querySelector('.vote .on small')?.textContent)))).every((x) => x === '2 votes'));
    await a.shot('16-vote');
    await Promise.all([a, b].map((p) => p.page.waitForFunction((m) => document.querySelector('html:not([data-rehearsal]) main.deploy') && window.game.session?.match > m, { timeout: 120_000 }, before.match)));
    const next = await mapOf(a);
    check('the chosen map is played', next === pick.id, `${pick.id} chosen, ${next} played`);
  });

  await step('server crash', async () => {
    await a.deploy('Tiger', '2');
    await a.clear();
    await server.kill();
    await poll('the notice', async () => (await a.state())?.reconnecting, 15_000);
    await sleep(400);
    check('a lost line is announced in the battle', (await a.events('notice')).some((e) => /Reconnecting/.test(e.text)));
    await a.shot('17-reconnecting');
    server = await startServer('off');
    await poll('players back in a battle or the list', () => a.eval(() => (document.querySelector('.lobby-list li') ? 'list' : window.game.session && !window.game.session.reconnecting ? 'battle' : null)), 60_000);
    note('after the crash', await a.eval(() => `${document.querySelector('main')?.className ?? 'battle'}; ${document.querySelector('.toast p')?.textContent ?? ''}`));
    await a.shot('18-after-crash');
  });

  const slow = await all((p) => p.eval(() => window.qa.slow.sort((x, y) => y.ms - x.ms).slice(0, 6)));
  people.forEach((p, i) => note(`longest frames while driving, ${p.name}`, slow[i].map((x) => `${x.ms} ms (${x.on}) after ${x.after || 'nothing'}`).join('; ')));
  check('no page errors', people.every((p) => p.errors.length === 0), people.map((p) => p.errors.length).join(', '));
  check('the deploy screen never covered a live vehicle', (await all((p) => p.eval(() => window.qa.stuckMax ?? 0))).every((n) => n < 6), (await all((p) => p.eval(() => window.qa.stuckMax ?? 0))).join(', '));
} finally {
  await all((p) => p.close());
  await closeBrowser();
  line.close();
}

await step('compression, caching and a public address', async () => {
  const base = `http://127.0.0.1:${PORT}`, html = await (await fetch(base)).text(), js = /src="(\/assets\/[^"]+\.js)"/.exec(html)[1];
  const enc = async (accept) => { const r = await fetch(base + js, { headers: { 'accept-encoding': accept, host: PUBLIC_HOST } }), body = Buffer.from(await r.arrayBuffer()); return { enc: r.headers.get('content-encoding'), cache: r.headers.get('cache-control'), length: Number(r.headers.get('content-length')), body }; };
  const br = await enc('gzip, deflate, br'), gz = await enc('gzip'), raw = await enc('identity');
  check('brotli and gzip are served', br.enc === 'br' && gz.enc === 'gzip' && raw.enc === null, `script ${mb(raw.length)} raw, ${mb(gz.length)} gzip, ${mb(br.length)} brotli (${mb(gzipSync(raw.body).length)} by zlib default)`);
  check('hashed files are cached for good', /immutable/.test(br.cache));
  const t = tunnel();
  if (!t) { note('public address', 'openssl not found, skipped'); return; }
  const p = new Player('Tunnel');
  try {
    await p.open(`https://${PUBLIC_HOST}`, ['--ignore-certificate-errors', `--host-resolver-rules=MAP ${PUBLIC_HOST}:443 127.0.0.1:${TLS}`]);
    await p.goOnline();
    await p.join('Combined Arms');
    check('wss through a tunnel with a foreign Host header', (await p.state()).players.length === 1 && p.errors.length === 0, await p.eval(() => location.href));
    await p.deploy('Leo 2A7');
    const kinds = {};
    for (const r of p.requests) { const k = kinds[r.type] ??= [0, 0]; k[0]++; k[1] += r.bytes; }
    note('total download, menu to battle', `${mb(p.bytes)} in ${p.requests.length} files: ${Object.entries(kinds).map(([k, [n, z]]) => `${k} ${n} / ${mb(z)}`).join(', ')}`);
    note('load', `menu ${Math.round(p.menuMs)} ms, join ${(p.joinMs / 1000).toFixed(1)} s`);
    await sleep(1000);
    await p.shot('19-tunnel');
  } finally { await p.close(); t.close(); t.closeAllConnections(); }
});
await server.stop();
console.log(`\n${failures() ? `${failures()} checks failed` : 'all checks passed'}`);
process.exit(failures() ? 1 : 0);
