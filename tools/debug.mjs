// Pictures and measurements of the running game: node tools/debug.mjs --help
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { get, request } from 'node:http';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { root } from './debug/code.mjs';
import { helpOn } from './debug/help.mjs';
import { HOME, Memory, doorOf, keyOf, labelOf } from './debug/pages.mjs';
import { serve } from './debug/serve.mjs';
import { real } from './debug/stage.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i < 0 ? d : argv.splice(i, 2)[1]; }, flag = (k) => { const i = argv.indexOf(`--${k}`); if (i >= 0) argv.splice(i, 1); return i >= 0; };
const asks = argv.indexOf('--help');
if (!argv.length || asks >= 0) { try { console.log(helpOn(argv[asks + 1])); process.exit(0); } catch (e) { console.log(`FAILED ${e.message}`); process.exit(1); } }
const once = flag('once'), given = Number(opt('port', 0)), size = opt('size'), keep = Number(opt('keep', 600)), out = resolve(real(opt('out', '.'))), quiet = flag('quiet'), name = opt('name'), serving = flag('serve'), over = opt('against'), against = over === undefined ? null : existsSync(real(over)) ? resolve(real(over)) : over;
const key = keyOf(root, name), door = doorOf(key), who = labelOf(root, name), log = join(HOME, `${key}.log`), sleep = (ms) => new Promise((r) => { setTimeout(r, ms); }), here = fileURLToPath(new URL('debug', import.meta.url)), beside = (f) => join(here, '..', f);
const sum = createHash('sha1');
for (const f of [...readdirSync(here).sort().map((f) => join(here, f)), fileURLToPath(import.meta.url), ...['slots.mjs', 'pipes.mjs', 'map-files.ts', 'made.ts', 'made-maps.ts', 'made-vehicles.ts'].map(beside), join(root, 'package-lock.json')]) sum.update(readFileSync(f));
const tool = sum.digest('hex');
if (serving) await serve({ door, key, who, tool, size, keep, given, against });
else {
  const lines = argv.flatMap((a) => (/^[^\s"]+$/.test(a) && existsSync(a) && statSync(a).isFile() ? readFileSync(a, 'utf8').split(/\r?\n/) : [a])).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  const words = () => { try { const t = readFileSync(log, 'utf8').trim().slice(-800); return t ? `: ${t}` : ', without a word, probably killed or out of memory'; } catch { return ''; } };
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
  const present = () => new Promise((done) => {
    let got = '';
    get({ socketPath: door, path: '/' }, (r) => { r.on('data', (d) => { got += d; }); r.on('end', () => { try { done(JSON.parse(got)); } catch { done(null); } }); r.on('error', () => done(null)); }).on('error', () => done(null));
  });
  const ask = (more = {}) => new Promise((done, fail) => {
    let got = '';
    const gone = (e) => { if (!got.replace(/^waiting for .*$/gm, '').trim()) { done('lost'); return; } console.log(`FAILED your page went away in the middle (${e.code ?? e.message})${words()}`); done(false); };
    const q = request({ socketPath: door, method: 'POST', path: '/' }, (r) => { r.setEncoding('utf8'); r.on('data', (d) => { got += d; process.stdout.write(d.replace(/\0(ok|bad|lost)$/, '')); }); r.on('end', () => done(got.endsWith('\0lost') ? 'lost' : got.endsWith('\0ok'))); r.on('error', gone); });
    q.on('error', (e) => (e.code === 'ENOENT' || e.code === 'ECONNREFUSED' ? fail(e) : gone(e)));
    q.end(JSON.stringify({ list: once && lines.at(-1) !== 'close' ? [...lines, 'close'] : lines, out, size, against, quiet, first: !!process.env.DPOINT_FIRST, ...more }));
  });
  const leave = (ok) => process.exit(ok ? 0 : 1);
  mkdirSync(HOME, { recursive: true });
  for (let n = 1; ; n++) {
    let open = await present(), ok;
    const why = !open ? null : open.tool !== tool ? 'is of an older tool' : against && open.against !== against ? (open.against ? 'has another build beside it' : 'has no older build beside it') : given && open.given !== given ? 'has another port' : null;
    if (why) { console.log(`       your open page ${why}: starting anew`); await ask({ restart: true }).catch(() => {}); for (let i = 0; alive(open.pid); i++) { if (i > 1200) { console.log(`FAILED your old page, process ${open.pid}, does not end`); leave(false); } await sleep(50); } open = null; }
    if (!open) {
      if (lines.length === 1 && lines[0] === 'close') { new Memory(key).forget(); leave(true); }
      const to = openSync(log, 'w');
      spawn(process.execPath, [fileURLToPath(import.meta.url), 'serve', '--serve', ...(name === undefined ? [] : ['--name', name]), '--keep', String(keep), ...(size ? ['--size', size] : []), ...(given ? ['--port', String(given)] : []), ...(against ? ['--against', against] : [])], { cwd: root, detached: true, stdio: ['ignore', 'ignore', to], windowsHide: true }).unref();
      closeSync(to);
    }
    for (let i = 0; ok === undefined; i++) { try { ok = await ask(); } catch (e) { if (i > 400) { console.log(`FAILED the page does not start${words()}`); leave(false); } await sleep(50); } }
    if (ok !== 'lost') leave(ok);
    console.log(`${n < 3 ? 'note:' : 'FAILED'} your page ended while this call waited${words()}${n < 3 ? '. Starting it again' : ''}`);
    if (n === 3) leave(false);
    await sleep(1000);
  }
}
