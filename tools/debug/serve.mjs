import { createServer } from 'node:http';
import { listening } from '../pipes.mjs';
import { root } from './code.mjs';
import { Memory, claimPorts, homeOf } from './pages.mjs';
import { Stage } from './stage.mjs';

const OPEN_S = 120, TICK_MS = 250;

/** The page of one caller: a process with its own browser, page server and ports, found under the name of its door. */
export async function serve({ door, key, who, tool, size, keep, given, against }) {
  const memory = new Memory(key);
  let queued = 0, last = Date.now(), turn = Promise.resolve(), ending = false, st = null, say = () => {};
  const write = (why) => { const now = st.lost.was; memory.write({ past: st.past, inLab: st.inLab, online: !!st.net, ...now, look: st.screenAs, scale: st.scale, card: st.card, why }); };
  const end = async (why) => {
    if (ending) return;
    ending = true;
    if (st && why) write(st.lost.was?.why ?? why);
    await st?.close().catch(() => {});
    process.exit(0);
  };
  const open = async (first) => {
    const was = memory.read(), port = await claimPorts(key, who, given);
    st = new Stage((x) => say(x), { port, given: !!given, against, key, home: homeOf(key, root), who, card: was?.card ?? 'full' });
    if (was) st.lost.lose(was, was.why ?? 'its page ended without a word, probably killed or out of memory');
    st.scale = was?.scale;
    if (!(await st.open(size, first))) return false;
    if (was?.look && !size) await st.screen(...was.look);
    return true;
  };
  const answer = async (body, r) => {
    const { list, out, size, against: other, quiet, first, restart } = JSON.parse(body), left = () => r.gone;
    if (ending || left()) { r.destroy(); return; }
    say = (x) => { if (!r.gone) r.write(`${x}\n`); };
    if (restart) { await end('your own call needed a new page: another build beside it, another port or a newer tool'); return; }
    if (other && other !== against) { r.end('\0lost'); return; }
    if (list.length === 1 && list[0] === 'close') { ending = true; memory.forget(); await st?.close().catch(() => {}); r.end('\0ok', () => setTimeout(() => process.exit(0), 50)); return; }
    let ok = false, ready = false;
    try {
      ready = st ? await st.hold({ first, left }) : await open({ first, left });
      if (ready) {
        Object.assign(st, { out, quiet, left });
        if (size && size !== st.size) say(`       the open page changes to ${await st.resize(size)}`);
        ok = await st.all(list);
        if (list.at(-1) === 'close') st.done = true;
        if (st.done) memory.forget(); else write(st.lost.was?.why);
      }
    } catch (e) { say(`FAILED ${e.message ?? e}`); }
    if (!st?.browser || st.done) { ending = true; await st?.close().catch(() => {}); } else await st.rest().catch(() => {});
    r.end(`\0${ok ? 'ok' : 'bad'}`);
    if (ending) setTimeout(() => process.exit(0), 50);
  };
  for (const what of ['uncaughtException', 'unhandledRejection']) process.on(what, (e) => { console.error(e); say(`FAILED the debug tool itself: ${e?.stack ?? e}`); setTimeout(() => void end('the debug tool itself broke'), 200); });
  const http = createServer((q, r) => {
    if (q.method !== 'POST') { r.end(JSON.stringify({ tool, pid: process.pid, against, given })); return; }
    let body = '';
    r.once('close', () => { r.gone = true; });
    q.on('data', (d) => { body += d; });
    q.on('end', () => {
      if (queued) r.write(`waiting for your own page: ${queued} call${queued > 1 ? 's' : ''} before this one\n`);
      queued++;
      turn = turn.then(() => answer(body, r)).catch((e) => { console.error(e); r.destroy(); }).finally(() => { queued--; last = Date.now(); if (!queued && !ending) st?.free(); });
    });
  });
  if (!(await listening(http, door))) process.exit(0);
  setInterval(() => {
    if (queued || ending) return;
    const idle = (Date.now() - last) / 1000;
    if (st?.place?.taken()) {
      queued++;
      turn = turn.then(async () => { if (st.place?.taken()) { await st.yield(); write(st.lost.was?.why); } }).catch((e) => { console.error(e); void end('its browser could not be closed'); }).finally(() => { queued--; });
    } else if (idle > (st ? keep : OPEN_S)) void end(`it had no order for ${keep} s and closed`);
  }, TICK_MS);
}
