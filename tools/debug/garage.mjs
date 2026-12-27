import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { madeMaps, sourcesOf as mapSources } from '../made-maps.ts';
import { keyOf, listed, sourcesOf as vehicleSources } from '../made-vehicles.ts';
import { root } from './code.mjs';

const TOOL = fileURLToPath(new URL('../made-vehicles.ts', import.meta.url)), SRC = join(root, 'src'), WAIT_MS = 30, FEW = 4, SETS = 4, USUAL = ['tiger1', 'm26', 'p51d', 'panther_g', 'sherman76', 't34_85'];
const run = (args) => new Promise((ok, no) => {
  const kid = spawn(process.execPath, args, { cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '', err = '';
  kid.stdout.on('data', (d) => { out += d; });
  kid.stderr.on('data', (d) => { err += d; });
  kid.once('error', no);
  kid.once('close', (code) => (code ? no(new Error(/^\w*Error.*$/m.exec(err)?.[0] ?? err.trim().slice(-300))) : ok(out)));
});
/** Do two copies of src make the same files? */
export function same(sources, other) {
  const names = (src) => sources(src).map((f) => (relative(src, f).startsWith('..') ? f : relative(src, f))), a = names(SRC), at = (f) => join(other, f);
  if (a.some((f) => !existsSync(at(f)))) return a.every((f) => !existsSync(join(SRC, f)) || !existsSync(at(f)) || readFileSync(join(SRC, f)).equals(readFileSync(at(f))));
  return a.join() === names(other).join() && a.every((f) => !existsSync(join(SRC, f)) || readFileSync(join(SRC, f)).equals(readFileSync(join(other, f))));
}

/** The made vehicles of one copy of src. While the whole set is out of date only those are made that somebody asks for. */
export class Garage {
  constructor(src, to) { this.src = src; this.to = to; this.asked = new Map(); this.key = null; this.usual = new Set(USUAL); }
  renew() { this.key = null; }
  async file(id) {
    this.key ??= keyOf(this.src);
    const { key } = this, set = listed(this.to), few = join(`${this.to}-few`, key.slice(0, 12));
    if (set?.key === key && set.names[id] && existsSync(join(this.to, set.names[id]))) return join(this.to, set.names[id]);
    const kept = () => existsSync(few) && readdirSync(few).find((f) => f.startsWith(`${id}-`) && f.endsWith('.bin'));
    if (!kept()) await this.make(id, few);
    return kept() ? join(few, kept()) : join(this.to, listed(this.to).names[id]);
  }
  make(id, few) {
    let p = this.asked.get(id);
    if (!p) this.asked.set(id, p = (this.next ??= new Promise((r) => { setTimeout(r, WAIT_MS); }).then(() => {
      const ids = this.batch;
      this.next = null;
      this.batch = [];
      if (ids.length > FEW) return this.whole ??= run(['--input-type=module', '-e', `import { madeVehicles } from ${JSON.stringify(pathToFileURL(TOOL).href)}; madeVehicles(...${JSON.stringify([this.src, this.to])});`]).finally(() => { this.whole = null; });
      mkdirSync(few, { recursive: true });
      const parent = join(few, '..');
      for (const old of readdirSync(parent).map((f) => join(parent, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs).slice(SETS)) rmSync(old, { recursive: true, force: true });
      const all = [...new Set([...ids, ...this.usual])].filter((x) => !readdirSync(few).some((f) => f.startsWith(`${x}-`)));
      for (const x of all) this.usual.add(x);
      return Promise.all([0, 1].map((k) => all.filter((_, i) => i % 2 === k)).filter((l) => l.length).map((l) => run([TOOL, 'only', this.src, few, l.join()])));
    })).finally(() => { this.asked.delete(id); }));
    (this.batch ??= []).push(id);
    return p;
  }
}
export const mapFile = (id, src, to) => join(to, madeMaps([id], src, to)[id]);
export const madeOfMaps = (ids, src = SRC) => new Set(ids.flatMap((id) => mapSources(id, src)));
export const sameMap = (id, over) => same((src) => mapSources(id, src), over);
export const sameVehicles = (over) => same(vehicleSources, over);
