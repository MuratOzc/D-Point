import { PING, check, poll, sleep } from '../kit.mjs';

export async function talk(match) {
  const { step, all, people, shooter } = match;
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
}
