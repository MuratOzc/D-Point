import child from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { freemem, tmpdir } from 'node:os';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';

const execSync = child.execSync;
child.execSync = (cmd, o) => execSync(cmd, { windowsHide: true, ...o });
const root = join(tmpdir(), 'dpoint-slots');
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
function stale(dir) {
  try { return !alive(Number(readFileSync(join(dir, 'pid'), 'utf8'))); } catch { try { return Date.now() - statSync(dir).mtimeMs > 5000; } catch { return false; } }
}
const places = (name) => (name === 'e2e' ? 1 : name === 'browser' && existsSync(join(root, 'e2e-0')) && !stale(join(root, 'e2e-0')) ? 2 : 3);
function rank(line, mine) {
  const ahead = readdirSync(line).sort();
  for (const f of ahead) if (f !== mine && !alive(Number(f.split('-')[1]))) rmSync(join(line, f), { force: true });
  return ahead.filter((f) => f < mine && existsSync(join(line, f))).length;
}
export async function slot(name) {
  const line = join(root, `${name}-line`), mine = `${process.env.DPOINT_FIRST ? 0 : Date.now()}-${process.pid}`, leave = () => rmSync(join(line, mine), { force: true });
  mkdirSync(line, { recursive: true });
  writeFileSync(join(line, mine), '');
  process.once('exit', leave);
  for (let told = false; ;) {
    const held = !process.env.DPOINT_FIRST && existsSync(join(root, 'first')), n = existsSync(join(root, 'player')) ? 1 : places(name);
    for (let i = 0; !held && rank(line, mine) < n && i < n; i++) {
      const dir = join(root, `${name}-${i}`);
      try { mkdirSync(dir); } catch { if (stale(dir)) rmSync(dir, { recursive: true, force: true }); continue; }
      writeFileSync(join(dir, 'pid'), String(process.pid));
      leave();
      const free = () => { try { if (readFileSync(join(dir, 'pid'), 'utf8') === String(process.pid)) rmSync(dir, { recursive: true, force: true }); } catch { } };
      process.once('exit', free);
      for (let i = 0; freemem() < 3e9 && i < 600; i++) await new Promise((r) => setTimeout(r, 1000));
      return free;
    }
    if (!told) { told = true; console.log(`waiting for a free ${name} place`); }
    await new Promise((r) => setTimeout(r, 400 + Math.random() * 400));
  }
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
  if (process.env.DPOINT_FULL || !existsSync(join(root, 'player'))) return b;
  const calm = (x) => { const make = x.newPage.bind(x); x.newPage = async (...a) => { const p = await make(...a); await p.evaluateOnNewDocument(throttle, CALM_FPS); return p; }; return x; };
  const context = b.createBrowserContext.bind(b);
  b.createBrowserContext = async (...a) => calm(await context(...a));
  return calm(b);
};
