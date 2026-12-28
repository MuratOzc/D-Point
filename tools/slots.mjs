import child from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { freemem, tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { alivePipe, alone, answers, pipe } from './pipes.mjs';

const { exec, execSync } = child;
child.execSync = (cmd, o) => execSync(cmd, { windowsHide: true, ...o });
child.exec = (cmd, o, done) => (typeof o === 'function' ? exec(cmd, { windowsHide: true }, o) : exec(cmd, { windowsHide: true, ...o }, done));
// Vite imports exec by name, and only this call changes named imports.
syncBuiltinESMExports();
const ROOT = join(tmpdir(), 'dpoint-slots'), MOST = 3, GRACE_MS = 20_000, TELL_MS = 30_000, MEMORY = 3e9;
const nap = (ms) => new Promise((r) => { setTimeout(r, ms); });
const list = (dir) => { try { return readdirSync(dir); } catch { return []; } }, read = (file) => { try { return readFileSync(file, 'utf8'); } catch { return ''; } };
const age = (file) => { try { return Date.now() - statSync(file).mtimeMs; } catch { return null; } };
const runs = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const lives = async (pid, life) => runs(pid) && (!life || answers(life));
const wipe = (dir) => { try { rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }); } catch { } };
export const folder = (dir) => dir.split(/[\\/]/).filter(Boolean).slice(-2).join('/');
let count = 0;
const takerOf = (dir) => { const f = list(dir).find((x) => x.startsWith('taken-')); return f ? f.slice(6).replaceAll('+', '/') : null; };

async function holders(root, name) {
  const out = [];
  for (let i = 0; i < MOST; i++) {
    const dir = join(root, `${name}-${i}`), old = age(dir), pid = Number(read(join(dir, 'pid')));
    if (old === null) continue;
    if (pid ? !(await lives(pid, read(join(dir, 'life')))) : old > 5000) { wipe(dir); continue; }
    out.push({ dir, who: read(join(dir, 'who')) || `process ${pid} of an older tool`, idle: age(join(dir, 'idle')), taken: takerOf(dir) });
  }
  return out;
}
async function ahead(line, mine) {
  let n = 0;
  for (const f of list(line).sort()) {
    if (f >= mine) break;
    if (await lives(Number(f.split('-')[1]), read(join(line, f)))) n++; else rmSync(join(line, f), { force: true });
  }
  return n;
}
const told = ({ who, idle, taken }) => `${who}, ${taken ? `makes room for ${taken}` : idle === null ? 'busy' : `idle ${Math.round(idle / 1000)} s`}`;

/** One of the few places for a browser. The answer gives it back; between idle() and busy() somebody who waits may take it, and then busy() says no. */
export async function slot(name, { who = `${basename(process.argv[1] ?? 'node')} in ${folder(process.cwd())}`, say = console.log, root = ROOT, first = !!process.env.DPOINT_FIRST, grace = GRACE_MS, left = () => false } = {}) {
  const line = join(root, `${name}-line`), mine = `${first ? 0 : Date.now()}-${process.pid}-${++count}`, leave = () => rmSync(join(line, mine), { force: true }), life = await alivePipe();
  mkdirSync(line, { recursive: true });
  writeFileSync(join(line, mine), life);
  process.once('exit', leave);
  const attempt = async () => {
    const held = await holders(root, name), before = await ahead(line, mine), shut = !first && existsSync(join(root, 'first')), player = existsSync(join(root, 'player'));
    const n = player ? 1 : MOST, room = n - held.length - before;
    if (!shut && room > 0) for (let i = 0; i < MOST; i++) {
      const dir = join(root, `${name}-${i}`);
      try { mkdirSync(dir); } catch { continue; }
      for (const [k, v] of Object.entries({ life, who, turn: mine, pid: String(process.pid) })) writeFileSync(join(dir, k), v);
      return { dir };
    }
    if (!shut && room + held.filter((h) => h.taken).length <= 0) {
      const [idle] = held.filter((h) => !h.taken && h.idle !== null && h.idle >= grace).sort((a, b) => b.idle - a.idle);
      if (idle) try { renameSync(join(idle.dir, 'idle'), join(idle.dir, `taken-${who.replaceAll('/', '+').replace(/[^\w .+()-]/g, '_').slice(0, 100)}`)); idle.taken = who; } catch { }
    }
    return { text: `waiting for a ${name} place: ${shut ? 'all are kept for somebody else (the file first)' : `${held.length} of ${n} taken${player ? ' (one while the file player is there)' : ''}`}${held.length ? `: ${held.map(told).join(' | ')}` : ''}${before ? `; ${before} before you` : ''}` };
  };
  let dir, last = -Infinity;
  try {
    while (!dir) {
      if (left()) return null;
      const got = await alone(pipe('slots', root), attempt);
      ({ dir } = got);
      if (dir) break;
      if (Date.now() - last > TELL_MS) { last = Date.now(); say(got.text); }
      await nap(300 + Math.random() * 300);
    }
  } finally { leave(); process.off('exit', leave); }
  const own = () => read(join(dir, 'turn')) === mine, free = () => { process.off('exit', free); if (own()) wipe(dir); };
  process.once('exit', free);
  for (let i = 0; freemem() < MEMORY && i < 600; i++) {
    if (left()) { free(); return null; }
    if (!i) say('waiting for memory: less than 3 GB are free');
    await nap(1000);
  }
  return Object.assign(free, {
    idle: () => writeFileSync(join(dir, 'idle'), ''),
    busy: () => {
      for (let n = 0; ; n++) try { renameSync(join(dir, 'idle'), join(dir, 'work')); return true; } catch (e) {
        if (e.code === 'ENOENT') return own() && !takerOf(dir);
        if (n > 40) return false;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
      }
    },
    taken: () => takerOf(dir),
  });
}

const CALM_FPS = 20;
function throttle(fps) {
  const real = window.requestAnimationFrame.bind(window), jobs = new Map();
  let id = 0, last = -1e9, on = false;
  const turn = (t) => {
    if (t - last < 1000 / fps - 3) { real(turn); return; }
    last = t; on = false;
    const now = [...jobs.values()];
    jobs.clear();
    for (const f of now) try { f(t); } catch (e) { reportError(e); }
  };
  window.requestAnimationFrame = (f) => { jobs.set(++id, f); if (!on) { on = true; real(turn); } return id; };
  window.cancelAnimationFrame = (n) => { jobs.delete(n); };
}
const launch = puppeteer.launch.bind(puppeteer);
puppeteer.launch = async (o) => {
  const b = await launch(o);
  if (process.env.DPOINT_FULL || !existsSync(join(ROOT, 'player'))) return b;
  const calm = (x) => { const make = x.newPage.bind(x); x.newPage = async (...a) => { const p = await make(...a); await p.evaluateOnNewDocument(throttle, CALM_FPS); return p; }; return x; };
  const context = b.createBrowserContext.bind(b);
  b.createBrowserContext = async (...a) => calm(await context(...a));
  return calm(b);
};
