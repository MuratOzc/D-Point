import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PropKind } from '../../src/world/types.ts';
import { MODELS } from '../../src/world/props/models.ts';
import { solidsOf } from '../../src/world/props/solids.ts';
import { compare, sealed } from '../helpers/fit.ts';
import { boxOf, meshesOf } from '../helpers/meshes.ts';

const OPEN = new Set<string>(['avfence', 'bench', 'bicycle', 'bones', 'cafe', 'conveyor', 'derrick', 'fence', 'flare', 'gate', 'implement', 'ladder', 'lamp', 'lorry', 'mast', 'pole', 'pylon', 'quayside', 'radio', 'sign', 'signal', 'trestle', 'wire']);

test('what stops a hull, a round and an eye has the outline of the drawn model, for every look of every kind', async () => {
  const bad: string[] = [];
  let n = 0;
  for (const kind of Object.keys(MODELS) as PropKind[]) {
    const { whole } = await meshesOf(kind), solids = solidsOf(kind), done = new Set<unknown>();
    whole.forEach((t, v) => {
      const s = solids[v];
      if (!s) { bad.push(`${kind} v${v} has no shape`); return; }
      if (done.has(s)) return;
      done.add(s);
      n++;
      const { lo, hi } = boxOf(t), size = Math.max(hi[0] - lo[0], hi[2] - lo[2]), [y0, y1] = kind === 'piperack' ? [-4, -2.2] : [0.5, 2.2], x = compare(t, s, y0, y1, 3);
      const out = Math.max(...[0, 1, 2].flatMap((k) => [Math.abs(lo[k] - s.lo[k]), Math.abs(hi[k] - s.hi[k])]));
      const say = (what: string, value: number, most: number) => { if (value > most) bad.push(`${kind} v${v}: ${what} ${value.toFixed(2)}, at most ${most}`); };
      say('metres its box is off', out, 0.32);
      say('share of rounds that pass through the drawn model', x.missed, size < 1 ? 0.18 : 0.1);
      say('share of rounds stopped by air', x.ghost, OPEN.has(kind) ? 1 : 0.32);
      say('metres of an opening that is closed', sealed(t, s), size > 40 || OPEN.has(kind) ? 2.5 : 1.65);
      say('metres a round is off', x.mean, size < 9 ? (OPEN.has(kind) ? 0.7 : 0.45) : 1.8);
      say('metres a hull is off', x.front, kind === 'log' ? 0.75 : 0.42);
    });
  }
  assert.ok(n > 300, `${n} models`);
  assert.deepEqual(bad.slice(0, 15), []);
});
