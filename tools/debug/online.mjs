import { fork } from 'node:child_process';
import { connect, createServer } from 'node:net';
import { join } from 'node:path';
import { root } from './code.mjs';

const RESEND_MS = 200, LETTERS = 'ABCDEFGH';
/** When a piece leaves a slow line: a lost one is sent again and all behind it wait, as they do on a real one. */
export function leaves(now, last, { delay, jitter, loss }, dice = Math.random) {
  return Math.max(last, now + delay / 2 + ((dice() * 2 - 1) * jitter) / 2 + (dice() * 100 < loss ? RESEND_MS + delay : 0));
}
export function slowLine(from, to, line) {
  const pipe = (a, b) => {
    const queue = [];
    let due = 0;
    a.on('data', (d) => { queue.push(d); due = leaves(performance.now(), due, line); setTimeout(() => { const x = queue.shift(); if (b.writable) b.write(x); }, due - performance.now()); });
    a.on('close', () => setTimeout(() => b.destroy(), Math.max(0, due - performance.now()) + 5));
    a.on('error', () => b.destroy());
  };
  return new Promise((ok, no) => { const s = createServer((a) => { const b = connect(to, '127.0.0.1'); a.setNoDelay(true); b.setNoDelay(true); pipe(a, b); pipe(b, a); }).once('error', no).listen(from, '127.0.0.1', () => ok(s)); });
}

/** A real game server of this copy, a slow line before it and a page for every player. */
export class Online {
  constructor(stage) { this.stage = stage; this.line = { delay: 0, jitter: 0, loss: 0 }; this.players = []; this.server = stage.port + 5; this.gate = stage.port + 6; }
  async start(o) {
    const n = Number(o.players ?? 2), { stage } = this;
    if (!(n >= 1 && n <= 4)) throw new Error('players=1 to 4');
    this.set(o);
    let words = '';
    this.kid = fork(join(root, 'tools/e2e/server.mjs'), [], { cwd: root, windowsHide: true, env: { ...process.env, PORT: String(this.server), HOST: '127.0.0.1', HULLDOWN_TEST: '1', DIST: '', BOTS: '' }, stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
    this.kid.stderr.on('data', (d) => { words = `${words}${d}`.slice(-400); });
    process.once('exit', () => this.kid?.kill('SIGKILL'));
    this.pipe = await slowLine(this.gate, this.server, this.line);
    for (let i = 0; !(await fetch(`http://127.0.0.1:${this.server}/healthz`).then((r) => r.ok, () => false)); i++) { if (this.kid.exitCode !== null || i > 600) throw new Error(`the game server does not start: ${words.trim().split('\n')[0]}`); await new Promise((r) => { setTimeout(r, 100); }); }
    for (const name of LETTERS.slice(0, n)) {
      const s = { ...stage.whole[0], name, page: null, old: false, born: true, context: await stage.browser.createBrowserContext() };
      this.players.push(s);
      await stage.tab(s, s.context);
    }
    const seat = async (s, i) => stage.ask(s, (l) => window.debug.join(l), { name: `Player ${s.name}`, lobby: this.lobby ?? null, map: o.map ?? 'valley', era: o.era ?? 'ww2', bots: o.bots ?? 'off', veh: o.veh ?? null, side: i % 2 ? 'red' : 'blue' });
    const [first, ...rest] = this.players;
    await stage.enter(first);
    const joined = seat(first, 0);
    joined.catch(() => {});
    await Promise.race([joined, first.page.waitForFunction('window.debug.lobby', { polling: 50, timeout: 60_000 })]);
    this.lobby = await first.page.evaluate(() => window.debug.lobby);
    for (const s of rest) await stage.enter(s);
    await Promise.all([joined, ...rest.map((s, i) => seat(s, i + 1))]);
    this.as('A');
    return `${n} players in one battle, ${this.told()}; the clock runs as it does for players: run 2 waits 2 s. as B looks through the next one, offline ends it`;
  }
  told() { return `${this.line.delay} ms there and back${this.line.jitter ? `, up to ${this.line.jitter} ms more or less` : ''}, ${this.line.loss} % lost`; }
  set(o) { for (const k of ['delay', 'jitter', 'loss']) if (o[k] !== undefined) { const x = Number(o[k]); if (!(x >= 0)) throw new Error(`${k}=${o[k]} is no number`); this.line[k] = x; } return this.told(); }
  /** The server's own test orders: a place, points, the clock. */
  async rule(o) {
    const at = o.at?.split(/[,@]/).map(Number), n = (k) => (o[k] === undefined ? {} : { [k]: Number(o[k]) });
    if (at && (at.length < 2 || at.some(Number.isNaN))) throw new Error('rule player=B at=<x>,<z>@<degrees> sp= clock=<s> into=<vehicle>');
    const r = await fetch(`http://127.0.0.1:${this.server}/__test/${this.lobby}`, { method: 'POST', body: JSON.stringify({ player: `Player ${(o.player ?? 'A').toUpperCase()}`, ...(at && { at: [at[0], at[1], ((at[2] ?? 0) * Math.PI) / 180] }), ...n('sp'), ...n('clock'), ...n('kills'), ...(o.into && { into: o.into }) }) });
    if (!r.ok) throw new Error(`the server answers ${r.status}`);
    return 'the server does it';
  }
  as(name) {
    const s = this.players.find((p) => p.name === name?.toUpperCase());
    if (!s) throw new Error(`no player "${name}", only ${this.players.map((p) => p.name).join(' ')}`);
    this.stage.sides = [s];
    return `player ${s.name}`;
  }
  async close() {
    this.stage.sides = this.stage.whole;
    for (const s of this.players) await s.context?.close().catch(() => {});
    this.pipe?.close();
    const { kid } = this;
    this.kid = null;
    if (kid && kid.exitCode === null) { kid.send('stop'); await Promise.race([new Promise((r) => { kid.once('exit', r); }), new Promise((r) => { setTimeout(r, 2000); })]); kid.kill('SIGKILL'); }
  }
}
