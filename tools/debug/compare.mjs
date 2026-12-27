import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { git, root, snapshot, sumOf } from './code.mjs';
import { differ, sheet } from './images.mjs';
import { Kept } from './kept.mjs';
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
export function checkout(commit, home = tmpdir()) {
  const dir = mkdtempSync(join(home, 'dpoint-old-')), env = { ...process.env, GIT_INDEX_FILE: join(dir, 'index') }, run = (args, input) => { const r = spawnSync('git', ['-C', root, ...args], { env, input, encoding: 'utf8', windowsHide: true, maxBuffer: 1e9 }); if (r.status) throw new Error(`git ${args[0]}: ${r.stderr.trim()}`); return r.stdout; };
  run(['read-tree', commit]);
  const list = [...run(['ls-files', 'src']).split('\n'), ...git('diff', '--name-only', '--diff-filter=MD', commit, '--', 'public').split('\n')].filter(Boolean);
  run(['checkout-index', `--prefix=${dir.replaceAll('\\', '/')}/`, '--stdin'], `${list.join('\n')}\n`);
  return dir;
}

/** The tool's own code, on which kept pictures hang as well. */
function toolSum() {
  const h = createHash('sha1');
  for (const f of [...snapshot().keys()].filter((f) => f.includes('/src/dev/') || f.endsWith('package-lock.json')).sort()) h.update(readFileSync(f));
  for (const f of ['compare', 'stage', 'server', 'tally', 'images']) h.update(readFileSync(new URL(`${f}.mjs`, import.meta.url)));
  return h.digest('hex');
}
const chosen = (names) => {
  const known = [...new Set(PLACES.flatMap((p) => [p.name, p.name.split('-')[0], p.group]))], odd = names.find((n) => !known.includes(n));
  if (odd) throw new Error(`no place "${odd}", only ${known.join(' ')}`);
  return PLACES.filter((p) => !names.length || names.some((n) => n === p.name || n === p.group || p.name.startsWith(`${n}-`)));
};
const middle = (list, key) => list.map((c) => rank(c[key], 0.5));

export class Compare {
  constructor(owner) { this.owner = owner; }
  async kept(o) {
    const than = o.against ? real(o.against) : '', folder = existsSync(than) && statSync(than).isDirectory(), commit = folder ? than : than ? git('rev-parse', '--verify', '--quiet', `${than}^{commit}`) : git('merge-base', 'HEAD', 'origin/master');
    if (!commit) throw new Error(`"${than}" is no commit and no folder`);
    const { owner } = this, store = folder ? null : new Kept(git('rev-parse', `${commit}:src`), git('rev-parse', `${commit}:public`), toolSum(), owner.browser ? await owner.browser.version() : '', owner.card, owner.size, process.platform);
    return { commit, folder, store, find: (p) => (o.fresh || p.menu || !store ? null : store.get(p.name, p.orders)) };
  }
  async kinds(line) {
    const w = line.split(/\s+/).slice(1), o = Object.fromEntries(w.filter((x) => x.includes('=')).map((x) => x.split(/=(.*)/s))), { find } = await this.kept(o);
    return chosen(w.filter((x) => !x.includes('='))).map((p) => this.kind(p, !!find(p)));
  }
  kind(p, kept) { return { key: `compare ${p.group} ${kept ? 'kept' : 'both'}`, n: 1, guess: (p.group === 'high' ? 14 : 8) * (kept ? 1 : 2.5) }; }
  /** Pages for the present code alone, or with the older build beside it. */
  async open({ commit, folder }, both) {
    const { owner } = this;
    if (this.stage && this.commit === commit && (this.stage.against || !both)) { this.stage.say = owner.say; for (const s of this.stage.whole) s.lame = true; return; }
    await this.close();
    this.commit = commit;
    this.dir = folder || !both ? null : checkout(commit, owner.home);
    this.stage = new Stage(owner.say, { port: owner.port + 2, key: owner.key, home: owner.home, against: both ? (folder ? commit : this.dir) : null, browser: owner.browser, card: owner.card, early: [tally, tidy], quiet: true });
    await this.stage.open(owner.size);
  }
  async place(p, old) {
    const { stage } = this;
    stage.sides = old ? stage.whole.slice(0, 1) : stage.whole;
    await stage.fresh(p.orders[0]);
    for (const l of p.orders) await stage.tell(l);
    const seen = p.menu ? null : (await stage.rounds('cost', { n: 48 })).map(joined), got = [];
    for (const [i, s] of stage.sides.entries()) {
      const { bytes, blank } = await stage.take(s, p.hud);
      if (blank) throw new Error(`${p.name}, ${s.name}: ${blank}`);
      got.push({ bytes, ...(seen && { gpu: middle(seen, 'gpu')[i], cpu: middle(seen, 'cpu')[i] }) });
    }
    const [now, then = old] = got, seenLight = await differ(stage.sides[0].page, [now.bytes, then.bytes], false);
    for (const [i, s] of stage.sides.entries()) {
      const cdp = s.cdp ??= await s.page.createCDPSession();
      await cdp.send('HeapProfiler.collectGarbage');
      const card = await s.page.evaluate(() => Object.values(window.held()).reduce((a, b) => a + b, 0)), { JSHeapUsedSize } = await s.page.metrics();
      got[i].mb = [card / 1e6, JSHeapUsedSize / 1e6];
    }
    return { ...p, ...seenLight, now, then };
  }
  async run(names, o) {
    const list = chosen(names), from = await this.kept(o), olds = new Map(list.map((p) => [p, from.find(p)])), missing = list.some((p) => !olds.get(p)), { owner } = this;
    await this.open(from, missing);
    const pair = (r, f, show) => `${show(f(r.then))} > ${show(f(r.now))}`, whole = (x) => x.toFixed(0), done = [], old = [...olds.values()].find(Boolean);
    owner.say(`         old > new; old is ${o.against ?? `origin/master where this branch left it, ${from.commit.slice(0, 7)}`}, new is code ${sumOf(snapshot())}${old ? `; kept from ${old.at.slice(0, 16).replace('T', ' ')} are the old pictures and numbers marked *, fresh=1 measures both again` : ''}`);
    for (const p of list) {
      const t = Date.now(), was = olds.get(p), r = await this.place(p, was);
      if (!was) from.store?.put(p.name, p.orders, r.then);
      owner.forecast.learn(this.kind(p, !!was), (Date.now() - t) / 1000);
      const told = `${`${r.name}${was ? '*' : ''}`.padEnd(15)} ${(r.share * 100).toFixed(2).padStart(6)} % changed  light ${r.light[1].toFixed(1)} > ${r.light[0].toFixed(1)}${r.menu ? '' : `  graphics card ${pair(r, (x) => x.gpu, ms)} ms  processor ${pair(r, (x) => x.cpu, ms)} ms`}  card ${pair(r, (x) => x.mb[0], whole)} MB  script ${pair(r, (x) => x.mb[1], whole)} MB`;
      owner.say(`         ${told}`);
      done.push({ group: r.group, old: r.then.bytes, now: r.now.bytes, label: `old left, new right   ${told}` });
    }
    const files = [];
    for (const group of new Set(done.map((r) => r.group))) {
      files.push(owner.file(`compare-${group}.jpg`));
      writeFileSync(files.at(-1), await sheet(this.stage.sides[0].page, done.filter((r) => r.group === group)));
    }
    return files.join(' ');
  }
  async close() {
    await this.stage?.close();
    this.stage = null;
    if (this.dir) rmSync(this.dir, { recursive: true, force: true });
    this.dir = null;
  }
}
