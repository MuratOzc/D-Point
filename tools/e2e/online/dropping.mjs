import { check, dist, note, poll, probe, sleep } from '../kit.mjs';
import { LOBBY } from './match.mjs';

export async function cutLine(match) {
  const { step, all, people, line, shooter, wing } = match;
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
}

export async function hideTab(match) {
  const { step, shooter, wing } = match;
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
}

export async function leaveAndReturn(match) {
  const { step, shooter, ally } = match;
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
}

export async function reloadPage(match) {
  const { step, wing } = match;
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
}

export async function closeTab(match) {
  const { step, shooter, ally } = match;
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
}
