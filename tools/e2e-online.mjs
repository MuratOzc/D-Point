import { JITTER, OUT, PING, check, closeBrowser, failures, note } from './e2e/kit.mjs';
import { deliver } from './e2e/online/delivery.mjs';
import { deployAll, driveTogether, lookClose } from './e2e/online/driving.mjs';
import { closeTab, cutLine, hideTab, leaveAndReturn, reloadPage } from './e2e/online/dropping.mjs';
import { dieAndReplay, liveAgain, reloadGun, shoot } from './e2e/online/fighting.mjs';
import { fly } from './e2e/online/flying.mjs';
import { hostLobby, listLobbies } from './e2e/online/lobby.mjs';
import { castRoles, openMatch } from './e2e/online/match.mjs';
import { crashServer, restartServer } from './e2e/online/outages.mjs';
import { playOn, voteMap } from './e2e/online/rounds.mjs';
import { talk } from './e2e/online/talking.mjs';

const match = await openMatch(), { people, all } = match;

try {
  console.log(`${PING ? `ping ${PING} ms, jitter ${JITTER} ms` : 'no added latency'}; pictures in ${OUT}`);
  await all((p) => p.open());
  await listLobbies(match);
  await hostLobby(match);
  await castRoles(match);
  for (const part of [deployAll, driveTogether, shoot, reloadGun, dieAndReplay, liveAgain, talk, fly, lookClose, cutLine, hideTab, leaveAndReturn, reloadPage, closeTab, playOn, restartServer, voteMap, crashServer]) await part(match);

  const slow = await all((p) => p.eval(() => window.qa.slow.sort((x, y) => y.ms - x.ms).slice(0, 6)));
  people.forEach((p, i) => note(`longest frames while driving, ${p.name}`, slow[i].map((x) => `${x.ms} ms (${x.on}) after ${x.after || 'nothing'}`).join('; ')));
  check('no page errors', people.every((p) => p.errors.length === 0), people.map((p) => p.errors.length).join(', '));
  check('the deploy screen never covered a live vehicle', (await all((p) => p.eval(() => window.qa.stuckMax ?? 0))).every((n) => n < 6), (await all((p) => p.eval(() => window.qa.stuckMax ?? 0))).join(', '));
} finally {
  await all((p) => p.close());
  await closeBrowser();
  match.line.close();
}

await deliver(match);
await match.server.stop();
console.log(`\n${failures() ? `${failures()} checks failed` : 'all checks passed'}`);
process.exit(failures() ? 1 : 0);
