import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const HOME = join(tmpdir(), 'dpoint-kept'), SETS = 12;
/** The finished places of an older build. A picture hangs on the build, the tool, the browser with its card and the size, and on nothing else. */
export class Kept {
  constructor(...parts) { this.dir = join(HOME, createHash('sha1').update(JSON.stringify(parts)).digest('hex').slice(0, 16)); }
  get(name, orders) {
    try {
      const { orders: was, ...rest } = JSON.parse(readFileSync(join(this.dir, `${name}.json`), 'utf8'));
      if (JSON.stringify(was) !== JSON.stringify(orders)) return null;
      const at = new Date();
      utimesSync(this.dir, at, at);
      return { ...rest, bytes: readFileSync(join(this.dir, `${name}.png`)) };
    } catch { return null; }
  }
  put(name, orders, { bytes, ...rest }) {
    mkdirSync(this.dir, { recursive: true });
    writeFileSync(join(this.dir, `${name}.png`), bytes);
    writeFileSync(join(this.dir, `${name}.json`), JSON.stringify({ orders, at: new Date().toISOString(), ...rest }));
    for (const d of readdirSync(HOME).map((f) => join(HOME, f)).filter(existsSync).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs).slice(SETS)) rmSync(d, { recursive: true, force: true });
  }
}
