import { check, note, poll, sleep, startServer } from '../kit.mjs';

export async function restartServer(match) {
  const { step, all, a, b, shooter } = match;
  await step('server restart', async () => {
    await match.server.stop();
    await all((p) => p.page.waitForSelector('main.lobbies', { timeout: 15_000 }));
    const text = await shooter.eval(() => document.body.innerText);
    check('players are told why', /restarting/i.test(text), text.match(/.*restarting.*/i)?.[0] ?? text.slice(0, 200));
    await sleep(300);
    await shooter.shot('16-restarting');
    match.server = await startServer('off');
    const t0 = Date.now();
    await all((p) => p.page.waitForSelector('.lobby-list li', { timeout: 30_000 }));
    check('the lobby list returns without a click', true, `${((Date.now() - t0) / 1000).toFixed(1)} s`);
    await Promise.all([a, b].map((p) => p.join('Second World War, 32 v 32')));
    check('playing on after the restart', (await a.state()).players.length === 2);
  });
}

export async function crashServer(match) {
  const { step, a } = match;
  await step('server crash', async () => {
    await a.deploy('Tiger', '2');
    await a.clear();
    await match.server.kill();
    await poll('the notice', async () => (await a.state())?.reconnecting, 15_000);
    await sleep(400);
    check('a lost line is announced in the battle', (await a.events('notice')).some((e) => /Reconnecting/.test(e.text)));
    await a.shot('17-reconnecting');
    match.server = await startServer('off');
    await poll('players back in a battle or the list', () => a.eval(() => (document.querySelector('.lobby-list li') ? 'list' : window.game.session && !window.game.session.reconnecting ? 'battle' : null)), 60_000);
    note('after the crash', await a.eval(() => `${document.querySelector('main')?.className ?? 'battle'}; ${document.querySelector('.toast p')?.textContent ?? ''}`));
    await a.shot('18-after-crash');
  });
}
