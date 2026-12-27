// Pictures and measurements of the running game: node tools/debug.mjs --help
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, openSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { freemem, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { root } from './debug/code.mjs';
import { helpOn } from './debug/help.mjs';
import { Seats, caller } from './debug/seats.mjs';
import { Stage, real } from './debug/stage.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i < 0 ? d : argv.splice(i, 2)[1]; }, flag = (k) => { const i = argv.indexOf(`--${k}`); if (i >= 0) argv.splice(i, 1); return i >= 0; };
const asks = argv.indexOf('--help');
if (!argv.length || asks >= 0) { try { console.log(helpOn(argv[asks + 1])); process.exit(0); } catch (e) { console.log(`FAILED ${e.message}`); process.exit(1); } }
const sha = (list) => { const h = createHash('sha1'); for (const x of list) h.update(x); return h.digest('hex'); };
const own = 20000 + (parseInt(sha([root.toLowerCase()]).slice(0, 8), 16) % 2500) * 10;
const port = Number(opt('port', own)), size = opt('size'), once = flag('once'), keep = Number(opt('keep', once ? 0 : 600)), out = resolve(real(opt('out', '.'))), quiet = flag('quiet'), who = caller(opt('name')), serve = flag('serve'), over = opt('against'), against = over === undefined ? null : existsSync(real(over)) ? resolve(real(over)) : over;
const door = port + 7, OPEN_S = 120, LEND_S = 5, ROOM = 5e9, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), here = fileURLToPath(new URL('debug', import.meta.url));
const tool = sha([...readdirSync(here).sort().map((f) => join(here, f)), fileURLToPath(import.meta.url), join(here, '..', 'map-files.ts'), ...['made.ts', 'made-maps.ts', 'made-vehicles.ts'].map((f) => join(here, '..', f)), join(root, 'package-lock.json')].map((f) => readFileSync(f)));
const lines = argv.flatMap((a) => (/^[^\s"]+$/.test(a) && existsSync(a) && statSync(a).isFile() ? readFileSync(a, 'utf8').split(/\r?\n/) : [a])).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));

const WAITING = 'waiting for the page: a free browser place, then the start', AHEAD = /^waiting for the page: \d+ calls? before yours$/gm;
const ask = (list) => new Promise((done, fail) => {
  let got = '';
  const gone = (e) => { if (!got.replaceAll(WAITING, '').replace(AHEAD, '').trim()) { done('lost'); return; } console.log(`FAILED the open page went away in the middle (${e.code ?? e.message})${lastWords()}`); done(false); };
  const q = request({ host: '127.0.0.1', port: door, method: 'POST', path: '/' }, (r) => { r.setEncoding('utf8'); r.on('data', (d) => { got += d; process.stdout.write(d.replace(/\0(ok|bad|lost)$/, '')); }); r.on('end', () => done(got.endsWith('\0lost') ? 'lost' : got.endsWith('\0ok'))); r.on('error', gone); });
  q.on('error', (e) => (e.code === 'ECONNREFUSED' ? fail(e) : gone(e)));
  q.end(JSON.stringify({ list, out, size, against: list[0] === 'close' ? null : against, quiet, who }));
});
const log = join(tmpdir(), `dpoint-debug-${port}.log`), lastWords = () => { try { const t = readFileSync(log, 'utf8').trim().slice(-800); return t ? `: ${t}` : ', without a word, probably killed or out of memory'; } catch { return ''; } };
const STRANGE = Symbol('another older build');
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const present = () => fetch(`http://127.0.0.1:${door}`).then((r) => r.json(), () => null);

if (serve) {
  let say = () => {}, busy = false, last = Date.now(), ready = false, dead = false, callers = 0, turn = Promise.resolve(), gone = false;
  const st = new Stage((x) => say(x), { port, against, out }), seats = st.seats = new Seats(st, port), others = () => { try { return readdirSync(join(tmpdir(), 'dpoint-slots', 'browser-line')).length > 0; } catch { return false; } };
  const opened = st.open(size), end = async () => { await st.close(); process.exit(0); };
  for (const what of ['uncaughtException', 'unhandledRejection']) process.on(what, (e) => { console.error(e); say(`FAILED the debug tool itself: ${e?.stack ?? e}`); setTimeout(() => void end(), 200); });
  const http = createServer((q, r) => {
    if (q.method !== 'POST') { r.end(JSON.stringify({ root, tool, pid: process.pid, against, who: seats.who })); return; }
    let body = '';
    callers++;
    r.once('close', () => { callers--; last = Date.now(); });
    q.on('data', (d) => { body += d; });
    const serveIt = async () => {
      if (gone) { r.destroy(); return; }
      busy = true;
      say = (x) => r.write(`${x}\n`);
      let ok = false, strange = false;
      if (!st.free && (!ready || others())) say(WAITING);
      try {
        await opened;
        await st.regain();
        const { list, out, size, against: other, quiet, who } = JSON.parse(body);
        if (other && other !== against) { throw STRANGE; }
        Object.assign(st, { out, quiet });
        await seats.sit(who);
        if (size && size !== st.size) say(`       the open page changes to ${await st.resize(size)}`);
        ok = await st.all(list);
        seats.note();
      } catch (e) { if (e === STRANGE) strange = true; else say(`FAILED ${e.message ?? e}`); }
      const over = dead || st.done || !st.browser?.connected;
      if (over) { gone = true; http.close(); await st.close(); }
      r.end(`\0${strange ? 'lost' : ok ? 'ok' : 'bad'}`, () => { if (over) setTimeout(() => process.exit(0), 50); });
      if (!over) await st.rest().catch(() => {});
      busy = false;
      last = Date.now();
    };
    q.on('end', () => {
      if (callers > 1) r.write(`waiting for the page: ${callers - 1} call${callers > 2 ? 's' : ''} before yours\n`);
      turn = turn.then(serveIt).catch((e) => { console.error(e); busy = false; });
    });
  }).listen(door, '127.0.0.1');
  opened.then(() => { ready = true; last = Date.now(); }, () => { dead = true; last = Date.now(); });
  setInterval(() => {
    const idle = (Date.now() - last) / 1000;
    if (callers || (busy && ready)) return;
    if (ready && !dead && st.free && idle > LEND_S && others() && freemem() > ROOM) st.lend();
    if (idle > (dead ? 2 : !ready ? OPEN_S : (others() && st.free) || (!st.free && freemem() < ROOM) ? Math.min(keep, 15) : keep)) void end();
  }, 500);
} else {
  const meet = async () => {
    let open = await present();
    if (open && open.root !== root) { console.log(`FAILED port ${door} belongs to the page of ${open.root}: take another --port`); process.exit(1); }
    const why = !open ? null : open.tool !== tool ? 'is of an older tool' : open.against !== against && (against || open.who !== who) ? (open.against ? 'has an older build beside it' : 'has not the older build beside it') : null;
    if (why) { console.log(`       the open page ${why}: starting anew`); await ask(['close']); while (alive(open.pid)) await sleep(50); open = null; }
    if (open || (lines.length === 1 && lines[0] === 'close')) { const ok = open ? await ask(lines) : true; if (ok !== 'lost') process.exit(ok ? 0 : 1); }
  };
  await meet();
  if (keep) for (let n = 1; ; n++) {
    const words = openSync(log, 'w');
    spawn(process.execPath, [fileURLToPath(import.meta.url), '--serve', '--port', String(port), '--size', size ?? '1600x900', '--keep', String(keep), '--out', out, ...(against ? ['--against', against] : [])], { cwd: root, detached: true, stdio: ['ignore', 'ignore', words], windowsHide: true }).unref();
    closeSync(words);
    let ok;
    for (let i = 0; ok === undefined; i++) { try { ok = await ask(lines); } catch (e) { if (i > 400) throw e; await sleep(50); } }
    if (ok !== 'lost') process.exit(ok ? 0 : 1);
    console.log(`${n < 3 ? 'note:' : 'FAILED'} the page server ended while it waited, or another caller has it${lastWords()}${n < 3 ? '. Starting it again' : ''}`);
    if (n === 3) process.exit(1);
    await sleep(2000);
    await meet();
  }
  const st = new Stage((x) => console.log(x), { port, against, out, quiet }), t = Date.now();
  let ok = false;
  try {
    await st.open(size ?? '1600x900');
    if (!quiet) console.log(`${((Date.now() - t) / 1000).toFixed(1).padStart(5)} s  page open`);
    ok = await st.all(lines);
  } catch (e) { console.log(`FAILED ${e.message}`); }
  await st.close();
  process.exit(ok ? 0 : 1);
}
