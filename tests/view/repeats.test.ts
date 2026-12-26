import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { lookOf } from '../../src/view/env/maps/index.ts';
import { soilsOf } from '../../src/view/env/terrain/textures.ts';
import { LAYER_NAMES, LAYER_WAYS } from '../../src/view/env/houses/surfaces.ts';

const ASSETS = 'public/assets', HOW = 'run python tools/art/repeats.py', MOST = { broad: 5, mark: 45 }, FIXED = { broad: 5, mark: 28 };
const known = JSON.parse(readFileSync('tools/art/repeats.json', 'utf8')) as Record<string, { sha: string; broad: number; mark: number }>;
const SHEET = /^(houses\/(kit_\w|orn\w|posters|wallpaper)|buildings\/fittings)\./;
const pictures = ['terrain', 'houses', 'buildings'].flatMap((d) => readdirSync(`${ASSETS}/${d}`).map((f) => `${d}/${f}`)).filter((f) => /\.(jpg|webp)$/.test(f) && !/_[nh]\./.test(f) && !SHEET.test(f)).sort();

test('every repeated picture was measured as it is now', () => {
  assert.deepEqual(Object.keys(known).sort(), pictures, HOW);
  for (const f of pictures) {
    const sha = createHash('sha1').update(readFileSync(`${ASSETS}/${f}`)), height = `${ASSETS}/${f.replace('_c.', '_h.')}`;
    if (f.includes('_c.') && existsSync(height)) sha.update(readFileSync(height));
    assert.equal(sha.digest('hex').slice(0, 12), known[f]!.sha, `${f} changed: ${HOW}`);
  }
});

test('no repeated picture has broad patches or single marks that stand out', () => {
  const still = new Set(pictures.filter((f) => f.startsWith('buildings/') || LAYER_WAYS[LAYER_NAMES.findIndex((n) => f === `houses/${n}.webp`)] === 'keep'));
  const loud = pictures.filter((f) => { const most = still.has(f) ? FIXED : MOST; return known[f]!.broad > most.broad || known[f]!.mark > most.mark; });
  assert.deepEqual(loud, [], 'python tools/art/repeats.py even 0.8 <file> evens them out');
});

test('no ground lies in a plain grid on any map', () => {
  for (const id of ['valley', 'desert', 'snow', 'city', 'coast'] as const) {
    const { slots, specs } = soilsOf(lookOf(id));
    assert.deepEqual(slots.filter((_, i) => specs[i]!.way === 'keep'), [], id);
  }
});
