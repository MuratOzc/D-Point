import { PORT, check, note, poll } from '../kit.mjs';
import { LOBBY, mb } from './match.mjs';

const onlyHumans = async (p) => (await p.state()).players.every((x) => !x.bot);

export async function listLobbies(match) {
  const { step, all, people, a } = match;
  await step('menu, callsign and lobby list', async () => {
    await all((p) => p.goOnline());
    note('menu usable after', people.map((p) => `${Math.round(p.menuMs)} ms`).join(', '));
    note('downloaded for the menu', mb(a.bytes));
    const list = await a.lobbies();
    check('official lobbies are listed', list.length === 4 && list.every((r) => !r[0].includes('Hosted by')), list.map((r) => r[0]).join(' | '));
    await a.shot('01-lobbies-empty');
  });
}

export async function hostLobby(match) {
  const { step, all, a, b, c, d } = match;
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
    match.lobbyId = (await (await fetch(`http://127.0.0.1:${PORT}/healthz`)).json()).lobbies[0].id;
    await poll('all four listed', async () => (await all((p) => p.state())).every((s) => s.players.length === 4));
    const s = await a.state(), blue = s.players.filter((x) => x.team === 'blue').length;
    check('teams are two against two', blue === 2, s.players.map((x) => `${x.name} ${x.team}`).join(', '));
    check('no bots where the host wants none', (await all(onlyHumans)).every(Boolean));
    await a.shot('03-deploy');
  });
}
