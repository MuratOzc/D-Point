import { check, note, poll } from '../kit.mjs';
import { mb } from './match.mjs';

const onlyHumans = async (p) => (await p.state()).players.every((x) => !x.bot);

export async function listLobbies(match) {
  const { step, all, people, a } = match;
  await step('menu, name and the list', async () => {
    await all((p) => p.goOnline());
    note('menu usable after', people.map((p) => `${Math.round(p.menuMs)} ms`).join(', '));
    note('downloaded for the menu', mb(a.bytes));
    const list = await a.tiles();
    check('six official battles are listed', list.length === 6, list.map((r) => r.text).join(' | '));
    await a.shot('01-battles');
  });
}

export async function hostLobby(match) {
  const { step, all, a, b, c, d } = match;
  await step('a private battle for four', async () => {
    await a.eval(() => window.game.createLobby({ name: 'Fox Company', era: 'ww2', max: 10, map: 'valley', private: true, bots: 'off' }));
    await a.inDeploy();
    match.lobbyId = await a.eval(() => JSON.parse(sessionStorage.getItem('hulldown.seat')).lobby);
    const host = (await a.state()).team;
    await Promise.all([b, c, d].map((p) => p.enter(match.lobbyId, p === c ? 'blue' : p === b || host === 'blue' ? 'red' : 'blue')));
    note('join to deploy screen', [b, c, d].map((p) => `${(p.joinMs / 1000).toFixed(1)} s`).join(', '));
    note('downloaded up to the first battle', mb(b.bytes));
    await poll('all four listed', async () => (await all((p) => p.state())).every((s) => s.players.length === 4));
    const s = await a.state();
    check('people on both sides', new Set(s.players.map((x) => x.team)).size === 2, s.players.map((x) => `${x.name} ${x.team}`).join(', '));
    check('no bots where the host wants none', (await all(onlyHumans)).every(Boolean));
    await a.shot('03-deploy');
  });
}
