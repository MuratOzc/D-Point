import { check, note, order, poll, sleep } from '../kit.mjs';

export async function playOn(match) {
  const { step, all, shooter, wing } = match;
  await step('the match ends and the next one starts by itself', async () => {
    const before = await all((p) => p.state()), loser = (await shooter.state()).team === 'blue' ? 'red' : 'blue';
    await order(match.lobbyId, { tickets: { [loser]: 0 } });
    await all((p) => p.page.waitForSelector('main.results', { timeout: 10_000 }));
    await sleep(800);
    check('the winner reads Victory', await shooter.eval(() => document.querySelector('.results h1').textContent) === 'Victory');
    await shooter.shot('14-results');
    const t0 = Date.now();
    await all((p) => p.page.waitForFunction((m) => document.querySelector('html:not([data-rehearsal]) main.deploy') && window.game.session?.match > m, { timeout: 90_000 }, before[0].match));
    const s = await all((p) => p.state());
    note('next battle ready after', `${((Date.now() - t0) / 1000).toFixed(1)} s`);
    check('a new battle with fresh scores and four players', s.every((x) => x.match > before[0].match && x.players.length === 4 && x.players.every((q) => q.score === 0 && q.kills === 0)), `battle ${before[0].match} then ${s[0].match}`);
    check('teams are balanced again', s[0].players.filter((x) => x.team === 'blue').length === 2);
    await Promise.all([shooter.deploy('Panther', '2'), wing.deploy('T-34-85', '2')]);
    check('deploying works in the next battle', (await shooter.state()).vehicle.alive);
    await sleep(1500);
    await shooter.shot('15-next-battle');
  });
}

export async function voteMap(match) {
  const { step, a, b } = match;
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
}
