/** Did other vehicles change? Before: node tools/vehicle/others.mts > before.txt. After: node tools/vehicle/others.mts before.txt, which names every vehicle whose data, traits or model differ. */
import { createHash, type Hash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { BufferGeometry } from 'three';
import { getDef } from '../../src/content/index.ts';
import { AIR_TRAITS, GROUND_TRAITS } from '../../src/content/traits.ts';
import { getModel } from '../../src/view/vehicles/index.ts';

const hash = (fill: (c: Hash) => void): string => { const c = createHash('sha1'); fill(c); return c.digest('hex').slice(0, 12); };
const shape = (c: Hash, g: BufferGeometry): void => {
  for (const [k, a] of Object.entries(g.attributes)) { c.update(k); c.update(new Uint8Array(a.array.buffer, a.array.byteOffset, a.array.byteLength)); }
  if (g.index) c.update(new Uint8Array(g.index.array.buffer, g.index.array.byteOffset, g.index.array.byteLength));
};
const walk = (c: Hash, x: unknown): void => {
  if ((x as BufferGeometry | null)?.isBufferGeometry) shape(c, x as BufferGeometry);
  else if (x instanceof Map || x instanceof Set) for (const e of x) walk(c, e);
  else if (Array.isArray(x)) for (const e of x) walk(c, e);
  else if (ArrayBuffer.isView(x)) c.update(new Uint8Array(x.buffer, x.byteOffset, x.byteLength));
  else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { c.update(k); walk(c, v); }
  else if (typeof x !== 'function') c.update(String(x));
};
const now = new Map(Object.entries({ ...GROUND_TRAITS, ...AIR_TRAITS }).map(([id, t]) => [id, `data ${hash((c) => c.update(JSON.stringify(getDef(id as keyof typeof GROUND_TRAITS))))} traits ${hash((c) => c.update(JSON.stringify(t)))} model ${hash((c) => walk(c, getModel(id as keyof typeof GROUND_TRAITS)))}`]));
const file = process.argv[2];
if (!file) for (const [id, line] of now) console.log(id, line);
else {
  const raw = readFileSync(file), was = new Map((raw[0] === 0xff ? raw.toString('utf16le').slice(1) : raw.toString()).split(/\r?\n/).filter(Boolean).map((l) => [l.slice(0, l.indexOf(' ')), l.slice(l.indexOf(' ') + 1)]));
  let changed = 0;
  for (const [id, old] of was) {
    const cur = now.get(id)?.split(' ');
    if (cur?.join(' ') === old) continue;
    changed++;
    console.log(id, cur ? old.split(' ').flatMap((x, i, a) => (i % 2 && x !== cur[i] ? [a[i - 1]] : [])).join(', ') + ' changed' : 'is gone');
  }
  console.log(`${changed} of ${was.size} vehicles changed; new: ${[...now.keys()].filter((k) => !was.has(k)).join(', ') || 'none'}`);
}
