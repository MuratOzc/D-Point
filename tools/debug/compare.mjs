import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { git, root } from './code.mjs';
import { differ, sheet } from './images.mjs';
import { joined, ms, rank } from './numbers.mjs';
import { Stage, real } from './stage.mjs';
import { tally } from './tally.mjs';

const ground = (id) => (q) => [`map ${id} veh=tiger1 q=${q}`, 'cam me dist=30 dir=160 up=9'];
const SCENES = {
  city: ground('city'),
  xray: (q) => [`map city veh=tiger1 q=${q}`, 'foe panther_g as=T1 at=me dist=60 dir=0', 'hit T1 by=me kill=1', 'run 1', 'xray T1 t=2'],
  breaking: (q) => [`map city veh=tiger1 q=${q}`, 'cam kind:brick_cell dist=32 dir=180 up=8', 'blast kind:brick_cell kg=60', 'run 1.5'],
  valley: ground('valley'),
  tank: (q) => [`map valley veh=tiger1 q=${q}`, 'cam me dist=10 dir=35 up=3'],
  plane: (q) => [`map valley veh=p51d q=${q}`, 'cam me dist=14 dir=40 up=3'],
  desert: ground('desert'),
  helicopter: (q) => [`map desert veh=ah64d q=${q}`, 'cam me dist=20 dir=40 up=4'],
  snow: ground('snow'),
  coast: ground('coast'),
};
const PLACES = [...['low', 'high'].flatMap((q) => Object.entries(SCENES).map(([k, f]) => ({ name: `${k}-${q}`, group: q, hud: k === 'xray' ? 'on' : 'off', orders: f(q) }))), { name: 'hangar', group: 'high', hud: 'on', menu: true, orders: ['page vehicles'] }];

/** The game keeps files nobody uses for 30 s more; the memory of a place must not hold those of the place before. */
function tidy() { const later = window.setTimeout; window.setTimeout = (f, ms, ...a) => later(f, ms === 30000 ? 0 : ms, ...a); }

/** The game's files as they were at a commit, in a folder of their own; of public/ only what is different now. */
function checkout(commit) {
  const dir = mkdtempSync(join(tmpdir(), 'dpoint-old-')), env = { ...process.env, GIT_INDEX_FILE: join(dir, 'index') }, run = (args, input) => { const r = spawnSync('git', ['-C', root, ...args], { env, input, encoding: 'utf8', windowsHide: true, maxBuffer: 1e9 }); if (r.status) throw new Error(`git ${args[0]}: ${r.stderr.trim()}`); return r.stdout; };
  run(['read-tree', commit]);
  const list = [...run(['ls-files', 'src']).split('\n'), ...git('diff', '--name-only', '--diff-filter=MD', commit, '--', 'public').split('\n')].filter(Boolean);
  run(['checkout-index', `--prefix=${dir.replaceAll('\\', '/')}/`, '--stdin'], `${list.join('\n')}\n`);
  return dir;
}

export class Compare {
  constructor(owner) { this.owner = owner; }
  async open(than) {
    const folder = existsSync(than) && statSync(than).isDirectory(), commit = folder ? than : than ? git('rev-parse', '--verify', '--quiet', `${than}^{commit}`) : git('merge-base', 'HEAD', 'origin/master');
    if (!commit) throw new Error(`"${than}" is no commit and no folder`);
    if (this.stage && this.commit === commit) { this.stage.say = this.owner.say; return; }
    await this.close();
    this.commit = commit;
    this.dir = folder ? null : checkout(commit);
    const { owner } = this;
    this.stage = new Stage(owner.say, { port: owner.port + 2, against: folder ? than : this.dir, browser: owner.browser, early: [tally, tidy], quiet: true });
    await this.stage.open(owner.size);
  }
  async place(p) {
    const { stage } = this, [now, old] = stage.sides, out = { ...p };
    await stage.fresh(p.orders[0]);
    for (const l of p.orders) await stage.tell(l);
    if (!p.menu) {
      const seen = (await stage.rounds('cost', { n: 48 })).map(joined);
      out.gpu = seen.map((c) => rank(c.gpu, 0.5));
      out.cpu = seen.map((c) => rank(c.cpu, 0.5));
    }
    const made = [];
    for (const s of stage.sides) {
      const { bytes, blank } = await stage.take(s, p.hud);
      if (blank) throw new Error(`${p.name}, ${s.name}: ${blank}`);
      made.push(bytes);
    }
    [out.now, out.old] = made;
    Object.assign(out, await differ(now.page, made, false));
    out.mb = [];
    for (const s of [now, old]) {
      const cdp = s.cdp ??= await s.page.createCDPSession();
      await cdp.send('HeapProfiler.collectGarbage');
      const card = await s.page.evaluate(() => Object.values(window.held()).reduce((a, b) => a + b, 0)), { JSHeapUsedSize } = await s.page.metrics();
      out.mb.push([card / 1e6, JSHeapUsedSize / 1e6]);
    }
    return out;
  }
  async run(names, o) {
    const known = [...new Set(PLACES.flatMap((p) => [p.name, p.name.split('-')[0], p.group]))], odd = names.find((n) => !known.includes(n));
    if (odd) throw new Error(`no place "${odd}", only ${known.join(' ')}`);
    const list = PLACES.filter((p) => !names.length || names.some((n) => n === p.name || n === p.group || p.name.startsWith(`${n}-`)));
    await this.open(o.against ? real(o.against) : '');
    const pair = ([now, old], f = ms) => `${f(old)} > ${f(now)}`, whole = (x) => x.toFixed(0), done = [], lines = [`old > new; old is ${o.against ?? `origin/master where this branch left it, ${this.commit.slice(0, 7)}`}, new is code ${this.owner.code}`];
    for (const p of list) {
      const r = await this.place(p), told = `${r.name.padEnd(15)} ${(r.share * 100).toFixed(2).padStart(6)} % changed  light ${pair(r.light, (x) => x.toFixed(1))}${r.gpu ? `  graphics card ${pair(r.gpu)} ms  processor ${pair(r.cpu)} ms` : ''}  card ${pair(r.mb.map((x) => x[0]), whole)} MB  script ${pair(r.mb.map((x) => x[1]), whole)} MB`;
      lines.push(told);
      done.push({ ...r, label: `old left, new right   ${told}` });
    }
    for (const group of new Set(done.map((r) => r.group))) {
      const file = this.owner.file(`compare-${group}.jpg`);
      writeFileSync(file, await sheet(this.stage.sides[0].page, done.filter((r) => r.group === group)));
      lines.push(file);
    }
    return lines.join('\n         ');
  }
  async close() {
    await this.stage?.close();
    this.stage = null;
    if (this.dir) rmSync(this.dir, { recursive: true, force: true });
    this.dir = null;
  }
}
